// Diagnose closed-loop drift by giving the original rider precisely the same
// native observations within a separate local Chrome test. The gallery never
// receives this data. Only the Python observer capture is supplied to control.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4295/',folder='captures',out='commands.json']=process.argv.slice(2);
const path=new URL('lab/g1bike/',base);
assert(['127.0.0.1','localhost'].includes(path.hostname));
const browser=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1','--renderer-process-limit=1']});
const summary=[];
try{
  const page=await browser.newPage();
  await page.route(new URL('engine.js',path).href,async route=>{
    const response=await route.fetch(),src=await response.text();
    // Only expose the interpreter to this local test. Keep the controller intact.
    const body=src.replace('return {meta,reset,tick,sources,mj,','return {py,meta,reset,tick,sources,mj,');
    assert.notEqual(body,src);
    await route.fulfill({response,body});
  });
  await page.goto(new URL('config.json',path).href);
  await page.evaluate(async()=>{globalThis.core=await (await import('./engine.js')).boot()});
  for(const file of readdirSync(folder).sort().filter(x=>x.endsWith('.jsonl'))){
    const [run,ride]=file.slice(0,-6).split('_');
    const pairs=readFileSync(resolve(folder,file),'utf8').trim().split('\n').map(x=>JSON.parse(x).slice(0,2));
    const inputs=pairs.map(r=>r[0]);
    const cmds=await page.evaluate(async ([run,ride,observations])=>{
      const core=globalThis.core;
      await core.reset(run,ride,false);
      core.py.globals.set('recorded_inputs',observations);
      return JSON.parse(core.py.runPython(`
def _command(obs):
    a = program.control(obs) or {}
    return dict(targets=a.get('targets') or {}, throttle=a.get('throttle'))
_wire([_command(s) for s in json.loads(recorded_inputs)])
`));
    },[run,ride,JSON.stringify(inputs)]);
    assert.equal(cmds.length,pairs.length);
    let count=0,peak=0,exact=0,exceeds=0,maxAt=null,tol=1e-9;
    for(const [i,cmd] of cmds.entries()){
      const expected=pairs[i][1];
      const keys=Object.keys(expected.targets).sort();
      assert.deepEqual(Object.keys(cmd.targets).sort(),keys);
      assert.equal(expected.throttle==null,cmd.throttle==null);
      function check(a,b,k){
        assert(Number.isFinite(a)&&Number.isFinite(b));
        const e=Math.abs(a-b);
        count++;exact+=e===0;exceeds+=e>tol;
        if(e>peak){peak=e;maxAt=[i+1,k]}
      }
      for(const key of keys)check(cmd.targets[key],expected.targets[key],key);
      if(expected.throttle!=null)check(cmd.throttle,expected.throttle,'throttle');
    }
    const item={run,ride,steps:pairs.length,count,exact,peak,exceeds,maxAt};
    console.log(run,ride,count,peak,exceeds);
    summary.push(item);
    writeFileSync(out,JSON.stringify(summary,null,2)+'\n');
  }
}finally{await browser.close()}
