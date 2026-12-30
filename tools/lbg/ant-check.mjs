// Compare every MPC decision against Python on matched states. Independently
// step the actual website worker to termination using only an episode number.
import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,base='http://127.0.0.1:4198/']=process.argv.slice(2);
const episodes=(process.env.EPISODES||'1').split(',').map(Number);
const gait=process.env.STRATEGY==='gait';
const trial=Number(process.env.TRIAL||10);
const maxError=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});

async function matched(page,ref,episode){
  const reset=await page.evaluate(async i=>{
    const {starts}=await import('./starts.js');
    const {default:init}=await import('../vendor/mujoco.js');
    const response=await fetch('../vendor/mujoco.bin');
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    const mj=await init({wasmBinary:new Uint8Array(await new Response(stream).arrayBuffer())});
    const model=mj.MjModel.from_xml_string(await (await fetch('scene.xml.txt')).text());
    const {makePlanner}=await import('./mpc.js');
    const {engine}=await import('../vendor/mj36/index.js?v=joint');
    const policy=makePlanner(mj,model,(await engine('ant')).math);
    window.match=obs=>{
      policy.begin(obs);
      const winner=policy.search(),u=Array.from(policy.commit());
      return {winner,u,objectives:Array.from(policy.score)};
    };
    return starts[i-1];
  },episode);
  assert.deepEqual(reset,ref[0].start);
  let winners=0,actions=0,maxAction=0,maxObjective=0;
  for(let i=0;i<ref.length;i+=50){
    const batch=ref.slice(i,i+50).map(r=>r.obs);
    const rows=await page.evaluate(inputs=>inputs.map(window.match),batch);
    for(const [j,row] of rows.entries()){
      const r=ref[i+j];
      assert.equal(row.objectives.length,96);
      maxAction=Math.max(maxAction,maxError(row.u,r.u));
      actions+=r.u.filter((u,k)=>Math.abs(u-row.u[k])<1e-12).length;
      if(row.winner===r.winner)winners++;
      maxObjective=Math.max(maxObjective,maxError(row.objectives,r.obj));
    }
  }
  console.log(JSON.stringify({episode,mode:'matched',winners,actions,maxAction,maxObjective}));
  if(winners!==1000||actions!==8000||!Number.isFinite(maxObjective))process.exitCode=1;
}

async function closed(page,ref,episode){
  // No reference observation, choice, control, reward or trajectory reaches the worker.
  const rows=await page.evaluate(({i,gait,trial})=>new Promise((resolve,reject)=>{
    const worker=new Worker('../worker.js?v=joint',{type:'module'});
    const rows=[];
    const lines=gait?9:10;
    const visits=gait?[0,1,2,3,4,5,6,7,8]:
      [0,1,2,...Array.from({length:95},()=>[3,4,5,6]).flat(),7,8,9];
    let obs;
    function finish(error){worker.terminate();if(error)reject(Error(error));else resolve(rows);}
    worker.onerror=e=>finish(e.message);
    worker.onmessage=({data:s})=>{
      if(s.error)return finish(s.error);
      if(s.start){
        if(s.lines.length!==lines||s.ant.episode!==i||s.ant.count!==0)return finish('Wrong reset');
      }else if(s.line===0&&!obs){
        // Capture the observation before planning. A single 50 ms advance
        // then returns all visited lines, including each of the 95 trials.
        if(s.trace.ops.length!==1||s.trace.complete||s.ant.count!==rows.length)return finish('Bad observation');
        obs=Array.from(s.ant.obs);
        worker.postMessage({action:'advance',mode:'1',seconds:.05});
        return;
      }else{
        const ops=s.trace.ops;
        if(!obs||s.line!==lines-1||!s.trace.complete||ops.length!==visits.length||
          visits.some((line,i)=>line!==ops[i].line))return finish('Unexpected visits at '+rows.length);
        if(!gait){
          const sims=ops.filter(o=>o.line===2||o.line===5);
          if(sims.length!==96||sims.some(o=>!o.calls?.some(c=>c.path.endsWith('rollout › mj.mj_step')&&c.n===50)))
            return finish('Wrong planning budget');
        }
        if(s.ant.count!==rows.length+1||!Number.isFinite(s.ant.total))return finish('Invalid step');
        rows.push({...s.ant,obs,u:Array.from(s.ant.u)});obs=null;
        if(s.done)return finish();
        if(rows.length>=1000)return finish('Did not stop after 1000 steps');
      }
      worker.postMessage({action:'step'});
    };
    worker.postMessage({action:'start',id:'ant',seed:i,zh:false,options:{scene:gait?'gait':'ant',trial}});
  }),{i:episode,gait,trial});
  const first=(test)=>{const i=rows.findIndex((r,n)=>!test(r,ref[n]));return i<0?null:i+1};
  const check={episode,mode:'closed',...(gait?{trial}:{}),steps:rows.length,
    firstObservationDifference:first((r,b)=>maxError(r.obs,b.obs)===0),
    firstActionDifference:first((r,b)=>maxError(r.u,b.u)===0),
    firstPositionDifference:first((r,b)=>r.x===b.x&&r.y===b.y),
    firstScoreDifference:first((r,b)=>r.total===b.score),
    firstWinnerDifference:first((r,b)=>r.winner===b.winner),
    native:ref.at(-1).score,browser:rows.at(-1).total,x:rows.at(-1).x};
  console.log(JSON.stringify(check));
  if(Object.keys(check).some(k=>k.startsWith('first')&&check[k]!==null))process.exitCode=1;
  assert.equal(rows.length,1000);
}
try {
  console.log(await browser.version());
  const norms=resolve(dir,'norms.bin');
  if(existsSync(norms)){
    const {noise}=await import('../../docs/lab/ant/normal.js');
    const bytes=readFileSync(norms),data=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.length/8);
    assert.equal(data.length,7600000);
    const draw=noise();
    let max=0;
    for(const x of data)max=Math.max(max,Math.abs(draw()-x));
    console.log(JSON.stringify({draws:data.length,max}));
    assert(max<1e-14);
  }
  for(const episode of episodes){
    const file=(gait?'gait':'mpc')+(episode===1?'':'-'+episode)+'.jsonl';
    const ref=readFileSync(resolve(dir,file),'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(ref.length,1000);
    for(const run of gait?[closed]:[matched,closed]){
      if(process.env.MODE&&process.env.MODE!==run.name)continue;
      const page=await browser.newPage();
      try{
        await page.goto(new URL('lab/ant/scene.xml.txt',base).href);
        await run(page,ref,episode);
      }finally{await page.close();}
    }
  }
}finally{await browser.close();}
