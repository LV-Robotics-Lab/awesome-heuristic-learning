// Production worker test. The result table is read by this process only.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {start} from './chrome.mjs';
const site=process.argv[2]||'http://127.0.0.1:8000/docs/';
const local=process.argv.includes('--local');
const single=process.argv.includes('--single');
const path=single?'./single-results.csv':'./results.csv';
const raw=readFileSync(new URL(path,import.meta.url),'utf8').trim().split(/\r?\n/);
const names=raw.shift().split(',');
const trials=raw.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[names[i],v])));
assert.equal(trials.length,single?52:1664);
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/fetch-blank.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('fetch-blank.html',site).href);
  for(const task of single?['slide']:['slide','push','pick']){
    const runs=trials.filter(r=>r.task===task);
    const count=await page.evaluate(async ({task,runs,local,single})=>{
      const w=new Worker(new URL('lab/worker.js?v=guides',location.href),{type:'module'});
      const send=(action,options)=>new Promise((resolve,reject)=>{
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        w.postMessage({action,id:'kori-fetch',seed:options,options,zh:false});
      });
      const init=await send('start',{task,layout:single?15:1,revision:single?'single':'1',local});
      if(init.raw.includes('False # local')!==single)throw Error('Wrong active policy');
      const visual=init.shapes.filter(s=>s.body.startsWith('robot0:')&&s.type===7&&init.meshes[s.mesh]?.f.length);
      if(visual.length!==15)throw Error('Expected 15 articulated meshes. Found '+visual.length);
      if(!init.raw.includes('def axis_push(')||!init.raw.includes('def slide('))throw Error('Source unavailable');
      let n=0;
      for(const r of runs){
        const opt={task,layout:Number(r.seed)-(task==='slide'?60000:20000)+1,revision:r.version,local};
        const start=await send('reset',opt);
        const end=await send('finish',opt),a=end.fetch;
        const first=end.readout[1][1];
        if(!end.done||a.clock!==50||end.time!=='2.000 s'||a.trail.length!==51||
          a.hits!==Number(r.browser_hit_steps)||Number(a.ok)!==Number(r.browser_final)||
          first!==(r.browser_first==='-1'?'–':r.browser_first)||
          Math.abs(Math.hypot(...a.point.map((x,i)=>x-a.goal[i]))-Number(r.browser_distance_m))>1e-10||
          end.values.some(v=>/Infinity|NaN/.test(v)))throw Error('Result mismatch '+JSON.stringify([r,a.clock,a.hits,a.ok,first]));
        if(!visual.some(({i})=>[0,1,2].some(k=>Math.abs(end.pos[i*3+k]-start.pos[i*3+k])>.00001))||
          !Array.from(end.pos).every(Number.isFinite))throw Error('Robot geometry did not move');
        const paths=end.trace.ops.flatMap(o=>o.calls||[]);
        const calls=name=>paths.filter(c=>c.path.endsWith(' › '+name)).reduce((s,c)=>s+c.n,0);
        if(calls('mj_step')!==20||calls('mj_jacSite')!==2||calls(task)!==1||
           calls('Controller.__call__')!==1||calls('axis_push')!==Number(task==='push'&&r.version!=='0'))
          throw Error('Incorrect control flow '+JSON.stringify(paths));
        n++;
      }
      w.terminate();return n;
    },{task,runs,local,single});
    assert.equal(count,single?52:task==='slide'?1024:task==='push'?384:256);
    console.log(task,count,'worker trials and mesh poses passed');
  }
  await page.close();
}finally{await browser.close()}
