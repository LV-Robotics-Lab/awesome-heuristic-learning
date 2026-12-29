// The actual site worker gets a scene and a reset seed. Reference data and
// comparisons stay in Node. No evaluated action or score enters the page.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {configs,START} from '../../docs/lab/envpool/simulation.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [repo,base='http://127.0.0.1:4198/',references]=process.argv.slice(2);
const csv=readFileSync(resolve(repo,'results/mujoco-episodes.csv'));
assert.equal(createHash('sha256').update(csv).digest('hex'),'ed6767bd36ad9f7327c46ee596be247c338cb412312f8d1b9b8b3bb6fa3c0ed1');
const index=new Map(csv.toString().trim().split(/\r?\n/).slice(1).map(row=>{
  const [task,seed,score,steps,flag]=row.split(',');
  return [task+'/'+seed,[Number(score),Number(steps),flag]];
}));
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});
try{
  console.log('Chromium',browser.version());
  const page=await browser.newPage();
  // Same origin, with no other lab instance running.
  await page.goto(new URL('jiayi/',base).href);
  let steps=0;
  for(const [scene,{name}] of Object.entries(configs)){
    const rows=await page.evaluate(async ({base,scene,first})=>{
      const worker=new Worker(new URL('lab/worker.js',base),{type:'module'});
      const send=args=>new Promise((done,fail)=>{
        worker.onerror=e=>fail(Error(e.message));
        worker.onmessage=({data})=>data.error?fail(Error(data.error)):done(data);
        worker.postMessage(args);
      });
      const summaries=[];
      try{
        for(let i=0;i<256;i++){
          const seed=first+i;
          const state=await send(i===0?{action:'start',id:'envpool',zh:false,options:{scene},seed}:{action:'reset',seed});
          if(state.pool.moves!==0||state.done)throw Error('Bad reset '+seed);
          const r=await send({action:'finish'});
          if(!r.done||r.pool.perturbed)throw Error('Bad finish '+seed);
          summaries.push(r.pool);
        }
        return summaries;
      }finally{worker.terminate()}
    },{base,scene,first:START});
    const native=references&&scene==='stand'?JSON.parse(readFileSync(resolve(references,'stand-ref.json'))):null;
    let exact=0,max=0;
    for(const [i,r] of rows.entries()){
      const ref=index.get(name+'-v5/'+(START+i));
      assert.equal(r.moves,ref[1]);
      assert.equal(r.outcome,ref[2]);
      steps+=r.moves;
      const delta=Math.abs(r.score-ref[0]);
      if(native)assert.equal(r.score,native.scores[i]);
      if(scene==='stand'&&START+i===60040142){
        if(delta>0)console.log(name,'seed',START+i,'archive',ref[0],'Chrome',r.score);
        assert(delta===0 || delta===2**-15);
      }else assert.equal(delta,0,name+' seed '+(START+i)+' delta '+delta);
      if(delta===0)exact++;
      max=Math.max(max,delta);
    }
    if(native)console.log(name,'native reward totals checked',native.scores.length);
    console.log(name,rows.length,'exact',exact,'max absolute difference',max);
  }
  assert.equal(steps,[...index.entries()].filter(([k])=>Object.values(configs).some(c=>k.startsWith(c.name+'-v5/'))).reduce((n,[,v])=>n+v[1],0));
  console.log('Steps',steps);
}finally{await browser.close()}
