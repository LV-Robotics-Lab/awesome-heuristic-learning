// Optional diagnosis. The gallery never opens any of the files below.
// First compare a completely free launch. Then isolate propagation across
// mechanics and the electrical plant on common transducer inputs.
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {local} from './local.mjs';
import {scenes} from '../../docs/lab/zllm-gait/scenes.js';

const env=process.env;
async function probe({name,plant}){
  const {openTrial}=await import('./lab/zllm-gait/engine.js');
  const fetchData=async file=>(await fetch('./private/'+file+'.bin')).arrayBuffer();
  const rx=new Uint32Array(await fetchData('rx')),tx=new Uint32Array(await fetchData('tx'));
  const poses=new Float64Array(await fetchData('pose'));
  const count=rx.length/160,n=poses.length/79;
  if(n!==count*8||tx.length!==count*144)throw Error('Diagnostic size');
  function blanks(){return {first:null,exceed:0,peak:0,where:null,changed:0}}
  function diff(state,j,current,expected,limit){
    let peak=0,axis;
    for(let i=0;i<current.length;i++){
      const v=Math.abs(current[i]-expected[i]);
      if(!Number.isFinite(v))throw Error('Nonfinite comparison');
      if(v>peak){peak=v;axis=i}
    }
    if(peak){
      state.first??=[j+1,axis,peak];
      state.changed++;
      if(peak>state.peak){state.peak=peak;state.where=[j+1,axis]}
      state.exceed+=+(peak>limit);
    }
    return peak;
  }
  const row=(a,k,w,d=0)=>a.subarray(k*w+d,k*w+d+w);
  const result={name,plant,count};
  for(const lock of [false,true]){
    const run=await openTrial({name,plant,camera:'off'});
    const {e,q}=run,buffer=e.memory.buffer;
    const v=new Float64Array(buffer,e.qvel(),28),tau=new Float64Array(buffer,e.ctrl(),22);
    const inWords=new Uint32Array(buffer,e.rx(),160),outWords=new Uint32Array(buffer,e.tx(),144);
    const d={qpos:blanks(),qvel:blanks(),torque:blanks(),report:blanks(),sent:blanks(),launch:[]};
    const end=lock?count:Math.min(count,12);
    for(let i=0;i<end;i++){
      if(e.measure())throw Error('Observation');
      const input=row(rx,i,160);
      diff(d.report,i,inWords,input,0);
      if(lock)inWords.set(input);
      if(e.decode())throw Error('Decode');
      e.control();e.encode();
      diff(d.sent,i,outWords,row(tx,i,144),0);
      if(e.dispatch())throw Error('CAN queue');
      for(let k=0;k<8;k++){
        const j=i*8+k,expected=row(poses,j,79);
        if(e.motor())throw Error('Drive');
        const reference=expected.subarray(57);
        const torque=diff(d.torque,j,tau,reference,1e-7);
        if(lock)tau.set(reference);
        e.integrate();
        const position=diff(d.qpos,j,q,expected.subarray(0,29),1e-8);
        const velocity=diff(d.qvel,j,v,expected.subarray(29,57),1e-7);
        if(j<8)d.launch.push({step:j+1,position,velocity,torque});
        // Restore just the physical coordinates presented to the transducers.
        // The firmware, filter, PWM, queues and solver warm start remain live.
        if(lock){q.set(expected.subarray(0,29));v.set(expected.subarray(29,57))}
      }
      if(e.sample()!==i+1||e.warning())throw Error('Physics');
    }
    d.steps=end*8;
    result[lock?'sameState':'free']=d;run.dispose();
  }
  return result;
}
const reports=[];
for(const [caseId,plant] of [[1,'electric'],[1,'ideal'],[3,'electric']]){
  const dir=mkdtempSync(resolve(tmpdir(),'gait-substeps-'));
  try{
    const name=scenes[caseId].slice(0,3).join('-');
    console.log('Native',name,plant);
    const script=fileURLToPath(new URL('./substeps.py',import.meta.url));
    execFileSync(env.PYTHON||'python3.12',[script,env.ZLLM,env.WALK_WORK,dir,String(caseId),plant],
      {stdio:'inherit'});
    const {page,errors,close,version}=await local([dir]);
    try{
      const r=await page.evaluate(probe,{name,plant});
      assert.deepEqual(errors,[]);assert.equal(r.sameState.sent.changed,0);
      r.chrome=version;
      reports.push(r);
      const s=r.sameState;
      console.log('same state',r.count,'cycles',s.qpos.peak,s.qvel.peak,s.torque.peak,s.report.changed);
      console.log('free',r.free.torque.first,r.free.qpos.first);
    }finally{await close()}
    if(plant==='electric'&&process.argv.includes('--math')){
      const test=await import('./math.mjs');
      const study=reports.at(-1).math=test.compareMath(dir);
      console.log('64 steps on identical motor inputs, max Nm',
        ...['portable','exp','trig','tanh','all','paired','pairedExp','pairedExpTanh','pairedAll'].map(k=>[k,study[k].peak]));
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(reports,null,2)+'\n');
