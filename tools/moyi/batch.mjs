// Serve docs/ on localhost. Run one copy of the gallery controller and reset
// at every layout. No native result, trajectory or reference enters the page.
import {createRequire} from 'node:module';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [out,count='300',site='http://127.0.0.1:4216/']=process.argv.slice(2);
const todo=[],done=new Set(),tasks=['pods','disturb','cube','jepa','marker'];
if(!out||+count<1||+count>300)throw Error('Supply output path and optional layout count (1 to 300)');
function key({task,layout,shifted}){return [task,layout,+shifted].join('/')}
if(existsSync(out))for(const s of readFileSync(out,'utf8').split('\n').filter(Boolean)){
  const k=key(JSON.parse(s));
  assert(!done.has(k));done.add(k);
}
for(let layout=1;layout<=Number(count);layout++)for(const shifted of [false,true])for(const task of tasks){
  const options={task,layout,shifted};
  if(!done.has(key(options)))todo.push(options);
}
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--renderer-process-limit=1','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
  const page=await browser.newPage();
  page.on('pageerror',console.error);
  const url=new URL('moyi-verify.html',site).href;
  await page.route(url,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>JEPA tests</title>'}));
  await page.goto(url);
  await page.evaluate(async()=>{
    const [{default:init},{verified},{workcell,controller,simulation},{Runner}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),
      import('./lab/moyi/index.js'),import('./lab/runner.js')
    ]);
    const r=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const [mj,policy]=await Promise.all([init({wasmBinary}),controller()]);
    window.trial=async options=>{
      const scene=await workcell(options),task=simulation(mj,en=>en,scene,policy,null);
      const calls=new Set(),lines=new Set();
      let ticks=0,ops=0;
      try{
        const driver=new Runner(task);
        while(!driver.done){
          while(driver.next()){
            ++ops;
            if(options.layout===1){
              const curr=driver.ops.at(-1);
              for(const c of curr.calls||[])calls.add(c.path);
              lines.add(task.lines[curr.line]);
            }
          }
          if(++ticks>21000)throw Error('runner failed to stop');
        }
        const d=task.detail();
        if(!d.score||!d.moyi.path.length)throw Error('No score or Python trace');
        return {...options,seed:scene.seed,ticks,ops,result:d.score,...(options.layout!==1?{}:
          {calls:[...calls],lines:[...lines]})};
      }finally{task.destroy()}
    };
  });
  const start=Date.now();
  for(const [i,settings]of todo.entries()){
    const row=await page.evaluate(a=>window.trial(a),settings);
    assert.equal(row.result.seed,row.seed);
    appendFileSync(out,JSON.stringify(row)+'\n');
    if(i<10||i%25===24||!row.result.passed)console.log(i+1,todo.length,key(settings),row.ticks,row.result.passed,
      (Date.now()-start)/1000);
  }
}finally{await browser.close()}
