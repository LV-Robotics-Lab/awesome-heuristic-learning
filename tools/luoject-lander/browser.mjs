// Native traces and final_evaluation.json remain outside the page and Worker.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {local} from '../dyno/local.mjs';

const [source,input,csv]=process.argv.slice(2);
if(!csv)throw Error('usage: node browser.mjs SOURCE NATIVE_JSON RESULTS_CSV');
const native=JSON.parse(await readFile(input,'utf8'));
const lab=await local();
const {page,errors}=lab;
try{
  // The production helper accepts immutable local fixtures only on loopback.
  const allowed=new Set(['hl_env.py','hl_eval.py','heuristic_lunar_lander.py',
    'HS_checkpoints/heuristic_lunar_lander_best.json']);
  await page.context().route('**/media/sources/luoject/**',async route=>{
    const path=new URL(route.request().url()).pathname.split('luoject/')[1];
    if(!allowed.has(path))return route.abort();
    await route.fulfill({path:join(source,path)});
  });
  await page.context().setOffline(false);
  await page.evaluate(async()=>{
    const w=new Worker('/lab/classic/luoject/worker.js',{type:'module'});
    let id=0;
    window.ask=(kind,seed,initial)=>new Promise((resolve,reject)=>{
      w.onerror=e=>reject(Error(e.message));
      w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.result);
      w.postMessage({kind,seed,initial,id:++id});
    });
    const opened=await ask('open');
    window.versions=opened.versions;
  });
  console.log('Chrome',lab.version,'Python / NumPy',await page.evaluate(()=>window.versions));
  const rows=['version,seed,steps,landed,native_return,browser_return,upstream_return,max_state_delta,max_score_delta,max_param_delta,max_reward_delta'];
  let count=0;
  for(const ref of native.runs){
    const result=await page.evaluate(async({seed,initial})=>{
      const go=mode=>ask(mode,seed,initial);
      let snap=await go('reset');
      const states=[{state:snap.state}],params=snap.params;
      while(!snap.done){
        snap=await go('step');
        const {action,state,scores,events,tilt,thrust}=snap;
        const reward=events.find(([file,n])=>file==='hl_eval.py'&&n===37)[3];
        const stack=events.find(([file,n])=>file==='hl_env.py'&&n===48)[2];
        if(stack.join('/')!=='rollout/step/_shaping')throw Error('Missing shaping return');
        if(snap.step!==states.length||snap.step>300)throw Error('Unexpected step');
        states.push({action,state,scores,reward,tilt,thrust});
      }
      const {score,success}=snap;
      await go('reset');
      const end=await go('finish');
      if(end.score!==score||end.success!==success)throw Error('Finish shortcut disagrees');
      return {states,params,score,success};
    },{seed:ref.seed,initial:ref.initial});
    if(result.states.length!==ref.frames.length||result.success!==ref.ok)throw Error('Terminal mismatch at '+ref.seed);
    const diff=(x,y)=>Math.max(...x.map((v,i)=>Math.abs(y[i]-v)));
    let state=0,scores=0,reward=0;
    const params=diff(Object.values(result.params),Object.values(ref.params));
    for(const [i,item] of result.states.entries()){
      const n=ref.frames[i];
      state=Math.max(state,diff(n.state,item.state));
      if(!i)continue;
      count++;
      if(item.action!==n.action)throw Error('Action mismatch '+ref.seed+' / '+i);
      scores=Math.max(scores,diff(n.scores,item.scores),Math.abs(item.tilt-n.tilt),Math.abs(item.thrust-n.thrust));
      reward=Math.max(reward,Math.abs(item.reward-n.reward));
    }
    const error=Math.max(state,scores,params,reward,Math.abs(result.score-ref.score));
    if(!(error<1e-9))throw Error('Unexpected error at '+ref.seed+' / '+error);
    rows.push([ref.initial?'initial':'released',ref.seed,ref.frames.length-1,+ref.ok,
      ref.score,result.score,ref.reported,state,scores,params,reward].join(','));
  }
  if(errors.length)throw Error(errors.join('\n'));
  console.log(rows.length-1,'episodes,',count,'actions');
  await writeFile(csv,rows.join('\n')+'\n');
}finally{await lab.close()}
