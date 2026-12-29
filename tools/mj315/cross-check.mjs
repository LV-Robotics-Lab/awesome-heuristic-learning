// Usage: node tools/mj315/cross-check.mjs /tmp/dex-traces
// Run two distinct checks. Never replace the live friction law with trace data
// outside the isolated solver test. Score only fully independent runs.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {loadLocal} from '../pen/load.mjs';

const folder=process.argv[2];
const cases=JSON.parse(readFileSync(join(folder,'cases.json'),'utf8'));
assert.equal(cases.length,6);
const hash=x=>createHash('sha256').update(x).digest('hex');
const records=[];
for(const {grip,seed,file,sha,passed,turns} of cases){
  const bytes=readFileSync(join(folder,file));
  assert.equal(hash(bytes),sha);
  const trace=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.length/8);
  assert.equal(trace.length,12000*129);
  let expected;
  for(const scalar of [true,false]){
    process.env.PEN_SCALAR=scalar?'1':'0';
    const {mj,sim}=await loadLocal(null,{grip});
    const {data,model}=sim;
    if(scalar)assert(!mj.accelerated);
    const step=mj.mj_step;
    for(const aligned of [false,true]){
      const h=createHash('sha256');
      let count=0,firstFriction=null,firstState=null;
      mj.mj_step=()=>{
        const index=count*129;
        for(let j=0;j<22;j++){
          assert.equal(data.ctrl[j*2],trace[index+22+j]);
          assert.equal(data.ctrl[j*2+1],0);
          if(model.dof_frictionloss[j]!==trace[index+j])firstFriction??=count;
        }
        if(aligned)model.dof_frictionloss.set(trace.subarray(index,index+22));
        step(model,data);
        let offset=index+44;
        for(const output of [data.qpos,data.qvel,data.qacc]){
          h.update(output);
          for(let j=0;j<output.length;j++)if(output[j]!==trace[offset+j])firstState??=count;
          offset+=output.length;
        }
        count++;
      };
      sim.reset(seed);
      let done=false;
      while(!done){
        const iter=sim.tick();
        let s;
        do{s=iter.next()}while(!s.done);
        done=s.value;
      }
      const [[,actual],[,outcome]]=sim.readout();
      const digest=h.digest('hex');
      if(aligned){
        assert.equal(firstState,null,grip+' '+seed+' aligned dynamics');
      }else{
        assert.equal(outcome==='Pass',passed);
        assert.equal(actual,turns);
        if(scalar)expected=digest;
        else assert.equal(digest,expected,'Scalar and accelerated solver paths diverged');
      }
      records.push({grip,seed,engine:mj.accelerated?'fused':'scalar',
        friction:aligned?'native input':'independent',count,firstFriction,firstState,digest,actual,outcome});
    }
    model.delete();
  }
}
console.log(JSON.stringify(records,null,2));
