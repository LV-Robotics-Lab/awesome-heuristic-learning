import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import init from '../../docs/lab/vendor/mujoco.js';
import {physics, START, configs} from '../../docs/lab/envpool/simulation.js';
const [dir,...requested]=process.argv.slice(2);
const root=new URL('../../docs/lab/envpool/',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
const mj=await init({wasmBinary:gunzipSync(readFileSync(new URL('../vendor/mujoco.bin',root)))});
assert.equal(mj.mj_versionString(),'3.15.0');
const summary={};
for(const key of requested.length?requested:Object.keys(configs)){
  const xml=read(key==='double'?'scene.xml.txt':key+'.xml.txt');
  const resets=JSON.parse(read(key+'.json'));
  assert.equal(resets.length,256);
  assert.deepEqual(resets,JSON.parse(readFileSync(join(dir,key+'.json'))));
  const env=physics(mj,key,xml,resets);
  const m=JSON.parse(readFileSync(join(dir,key+'-ref.json')));
  const file=readFileSync(join(dir,key+'.bin'));
  const ref=new Float64Array(file.buffer,file.byteOffset,file.length/8);
  assert.equal(m.scores.length,resets.length);
  if(key!=='stand')assert.equal(m.matched,resets.length);
  assert.equal(m.steps,configs[key].limit);
  assert.equal(ref.length,m.rows*m.archive.reduce((total,row)=>total+row[1],0));
  let k=0,actions=0,same=0,totals=0,states=0,maxAction=0,maxObs=0,maxScore=0,maxReward=0,n=0;
  for(let i=0;i<m.scores.length;i++){
    env.reset(START+i);
    const length=m.archive[i][1];
    for(let step=0;step<length;step++){
      const tick=env.tick();
      let op;do{op=tick.next()}while(!op.done);
      assert.equal(op.value,step+1===length);
      const action=env.data.ctrl,obs=env.observation();
      assert.equal(m.rows,action.length+obs.length+1);
      for(const a of action){maxAction=Math.max(maxAction,Math.abs(a-ref[k++]));actions++}
      const reward=env.metrics().reward;
      same+=Number(reward===ref[k]);
      maxReward=Math.max(maxReward,Math.abs(reward-ref[k++]));
      for(const v of obs){maxObs=Math.max(maxObs,Math.abs(v-ref[k++]));states++}
      n++;
    }
    assert.equal(env.metrics().outcome,m.flags[i]);
    assert.deepEqual([env.metrics().moves,env.metrics().outcome],m.archive[i].slice(1));
    if(key==='stand'){
      assert.equal(env.metrics().score,m.scores[i]);
      assert(Math.abs(m.scores[i]-m.archive[i][0])<=(START+i===60040142?2**-15:0));
    }else assert.equal(m.scores[i],m.archive[i][0]);
    const delta=Math.abs(env.metrics().score-m.archive[i][0]);
    maxScore=Math.max(maxScore,delta);totals+=Number(delta===0);
  }
  assert.equal(ref.length,k);
  summary[key]={steps:n,actions,states,same,totals,maxAction,maxObs,maxReward,maxScore};
  console.log(key,JSON.stringify(summary[key]));
  if(key==='stand'){
    // Use all 256,000 step rewards from the native wheel. Compare
    // the independent published episode returns separately from that run.
    assert(maxObs<1e-8 && maxAction<1e-9);
    assert.equal(same,n);assert.equal(maxReward,0);assert.equal(totals,m.matched);
  }else if(key==='humanoid'){
    // Contact forces magnify float64 rounding. Keep an independent check on
    // each input and motor. Every float32 reward must nevertheless be exact.
    assert(maxObs < 2e-11, 'Humanoid observation difference '+maxObs);
    assert(maxAction < 2e-12, 'Humanoid motor difference '+maxAction);
    assert.equal(same,n);assert.equal(totals,resets.length);
    assert.equal(maxReward,0);assert.equal(maxScore,0);
  }else for(const delta of [maxAction,maxObs,maxReward,maxScore]){
    assert(delta<1e-11,key+' differed by '+delta);
  }
  env.data.delete();
  env.model.delete();
}
