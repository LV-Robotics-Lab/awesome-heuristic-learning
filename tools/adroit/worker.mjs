// Black-box test of the production worker, including the extra render data.
// Run after the case is wired into docs/lab/tables.js.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {start} from './chrome.mjs';
const site=process.argv[2]||'http://127.0.0.1:8000/docs/';
const raw=readFileSync(new URL('./results.csv',import.meta.url),'utf8').trim().split(/\r?\n/);
const names=raw.shift().split(',');
const trials=raw.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[names[i],v])));
assert.equal(trials.length,320);
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/adroit-blank.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('adroit-blank.html',site).href);
  for(const task of ['relocate','hammer']){
    const runs=trials.filter(r=>r.task===task);
    const count=await page.evaluate(async ({task,runs})=>{
      const w=new Worker(new URL('lab/worker.js?v=guides',location.href),{type:'module'});
      const ball=task==='relocate';
      const send=(action,options)=>new Promise((resolve,reject)=>{
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        w.postMessage({action,id:'kori-adroit',seed:options,options,zh:false});
      });
      const init=await send('start',{task,layout:1,revision:'feedback'});
      const visual=init.shapes.filter(s=>s.name.startsWith('V_')&&s.type===7&&init.meshes[s.mesh]?.f.length);
      if(visual.length!==23)throw Error('Expected 23 articulated meshes. Found '+visual.length);
      if(!init.raw.includes('def finger('))throw Error('Missing original finger helper');
      let n=0;
      for(const r of runs){
        const opt={task,layout:Number(r.seed)-(ball?20000:10000)+1,revision:r.mode};
        const initial=await send('reset',opt);
        const final=await send('finish',opt);
        const a=final.adroit;
        const first=final.readout[1][1];
        if(!final.done||a.clock!==200||final.time!=='2.000 s'||
          a.hits!==Number(r.author_success_steps)||Number(a.ok)!==Number(r.author_last)||
          Number(a.hits>25)!==Number(r.author_over25)||
          first!==(r.author_first==='-1'?'–':r.author_first)||
          final.values.some(v=>/Infinity|NaN/.test(v)))
          throw Error('Result mismatch '+JSON.stringify([r,a,first,final.values]));
        const positions=visual.map(({i})=>3*i);
        if(!positions.some(i=>Math.abs(final.pos[i+2]-initial.pos[i+2])>.001)||
          !Array.from(final.pos).every(Number.isFinite))throw Error('Hand geometry did not move');
        const paths=final.trace.ops.flatMap(o=>o.calls||[]);
        const calls=name=>paths.filter(c=>c.path.endsWith(' › '+name)).reduce((s,c)=>s+c.n,0);
        if(calls('mj_step')!==5||calls('finger')!==(ball?(r.mode==='steady'?3:2):1))
          throw Error('Incorrect final control flow');
        n++;
      }
      w.terminate();return n;
    },{task,runs});
    assert.equal(count,task==='relocate'?192:128);
    console.log(task,count,'worker trials and mesh poses passed');
  }
}finally{await browser.close()}
