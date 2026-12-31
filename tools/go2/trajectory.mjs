// Compare 2,501 native states and 2,500 issued commands per demonstration.
// The browser only receives configuration keys. Native arrays stay in Node.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {context} from './context.mjs';

const [site,repo,folder,destination]=process.argv.slice(2);
const {browser,page,origin,errors}=await context(site,repo);
const rows=JSON.parse(readFileSync(join(folder,'rows.json')));
const info=JSON.parse(readFileSync(join(folder,'native.json')));
const seen=new Set(),examples=[];
const hash=b=>createHash('sha256').update(b).digest('hex');
const states=2501*37,commands=2500*12;
try{
  await page.goto(origin+'/go2-test');
  const versions=await page.evaluate(async()=>{
    const {init}=await import('/lab/go2/engine.js');
    const {runtime}=await import('/lab/jepa2265/source.js');
    const py=await runtime();
    const d=await init(new AbortController().signal,async()=>py);
    py.runPython('import base64\n'+
      'def compare_trace_bytes():\n'+
      '    pair = last_result[1] if len(last_result)==2 else last_result[1:]\n'+
      '    return base64.b64encode(b"".join(v.astype("<f8").tobytes() for v in pair)).decode()\n');
    globalThis.compareTrace=cfg=>{
      const it=d.run(cfg);
      for(let i=0;i<120;i++){
        it.requestStops(512);
        for(let j=0;j<512;j++){
          const e=it.next().value;
          if(e.last)return {hash:e.digest,timeSteps:e.steps,bytes:py.runPython('compare_trace_bytes()')};
        }
      }
      throw Error('Unfinished Go2 evaluation');
    };
    return {python:d.info.python,numpy:d.info.numpy};
  });
  for(const [id,row] of Object.entries(rows)){
    const [test,v,sensor,seed]=id.split('/');
    if(!['main','stress','offset'].includes(test))continue;
    const key=[test,v,sensor].join('-');
    if(seen.has(key))continue;
    seen.add(key);
    const cfg={test,version:Number(v.slice(1)),sensor,seed:Number(seed)};
    const native=readFileSync(join(folder,key+'.bin'));
    assert.equal(hash(native),row.trace_sha256);
    const result=await page.evaluate(c=>globalThis.compareTrace(c),cfg);
    const web=Buffer.from(result.bytes,'base64');
    assert.equal(result.timeSteps,5000);
    assert.equal(hash(web),result.hash);
    assert.equal(native.length,8*(states+commands));
    assert.equal(web.length,native.length);
    const maxima={baseM:0,quat:0,jointRad:0,linearMps:0,angularRadps:0,jointRadps:0,torqueNm:0};
    let exact=0;
    for(let i=0;i<states+commands;i++){
      const j=i%37;
      const channel=i>=states?'torqueNm':j<3?'baseM':j<7?'quat':j<19?'jointRad':j<22?'linearMps':j<25?'angularRadps':'jointRadps';
      const diff=Math.abs(web.readDoubleLE(i*8)-native.readDoubleLE(i*8));
      assert(Number.isFinite(diff));
      exact+=Number(diff===0);
      maxima[channel]=Math.max(maxima[channel],diff);
    }
    examples.push({id,exact,maxima,native:row.trace_sha256,chrome:result.hash});
    console.log(id,exact,maxima.baseM,maxima.torqueNm);
  }
  assert.deepEqual(errors,[]);
  assert.equal(examples.length,14);
  const report={revision:info.revision,native:info.environment,browser:browser.version(),...versions,
    stateValues:examples.length*states,torqueValues:examples.length*commands,examples};
  writeFileSync(destination,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
