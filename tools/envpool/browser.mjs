// The actual site worker gets a scene and a reset seed. Reference data and
// comparisons stay in Node. No evaluated action or score enters the page.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {configs,START} from '../../docs/lab/envpool/simulation.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [repo,base='http://127.0.0.1:4198/',references]=process.argv.slice(2).filter(x=>!x.startsWith('--'));
const scalar=process.argv.includes('--scalar');
const scenes={...configs,hopper:{name:'Hopper'},walker:{name:'Walker2d'},pusher:{name:'Pusher'},stride:{name:'HalfCheetah'},trot:{name:'Ant'}};
const report={scalar,scenes:{}};
const csv=readFileSync(resolve(repo,'results/mujoco-episodes.csv'));
report.archive=createHash('sha256').update(csv).digest('hex');
assert.equal(report.archive,'ed6767bd36ad9f7327c46ee596be247c338cb412312f8d1b9b8b3bb6fa3c0ed1');
const index=new Map(csv.toString().trim().split(/\r?\n/).slice(1).map(row=>{
  const [task,seed,score,steps,flag]=row.split(',');
  return [task+'/'+seed,[Number(score),Number(steps),flag]];
}));
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});
try{
  report.browser=browser.version();console.log('Chromium',report.browser,scalar?'scalar':'automatic');
  const page=await browser.newPage();
  // Same origin, with no other lab instance running.
  await page.goto(new URL('jiayi/',base).href);
  let steps=0;
  for(const [scene,{name}] of Object.entries(scenes)){
    const rows=await page.evaluate(async ({base,scene,first,scalar})=>{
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
          const state=await send(i===0?{action:'start',id:scene==='trot'?'ant':'envpool',zh:false,options:{scene,scalar},seed}:{action:'reset',seed});
          if(state.pool.moves!==0||state.done)throw Error('Bad reset '+seed);
          const r=await send({action:'finish'});
          if(!r.done||r.pool.perturbed)throw Error('Bad finish '+seed);
          summaries.push(r.pool);
        }
        return summaries;
      }finally{worker.terminate()}
    },{base,scene,first:START,scalar});
    const native=references&&scene==='stand'?JSON.parse(readFileSync(resolve(references,'stand-ref.json'))):null;
    let exact=0,max=0,decisions=0;
    const differences=[];
    for(const [i,r] of rows.entries()){
      assert.equal(r.seed,START+i);
      const ref=index.get(name+'-v5/'+r.seed);
      assert.equal(r.moves,ref[1]);
      assert.equal(r.outcome,ref[2]);
      steps+=r.moves;decisions+=r.moves;
      const delta=Math.abs(r.score-ref[0]);
      if(native && r.score!==native.scores[i])console.log(name,'seed',START+i,'other reference',native.scores[i],'Chrome',r.score);
      assert(Number.isFinite(delta));
      if(delta>0)differences.push({seed:START+i,archive:ref[0],browser:r.score});
      if(delta===0)exact++;
      max=Math.max(max,delta);
    }
    report.scenes[name]={episodes:rows.length,decisions,exact,max,differences};
    if(differences.length)console.log(name,differences.length,'differences',differences.slice(0,2));
    if(native)console.log(name,'additional native totals compared',native.scores.length);
    console.log(name,rows.length,'exact',exact,'max absolute difference',max);
  }
  assert.equal(steps,[...index.entries()].filter(([k])=>Object.values(scenes).some(c=>k.startsWith(c.name+'-v5/'))).reduce((n,[,v])=>n+v[1],0));
  report.steps=steps;console.log('Steps',steps);
  assert.equal(index.size,11*256);
  for(const [name,r] of Object.entries(report.scenes)){
    assert.equal(r.exact,256,name);
  }
  if(process.argv.includes('--write'))writeFileSync(new URL(scalar?'scalar.json':'browser.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
