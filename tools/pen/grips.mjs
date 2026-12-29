// Run the browser module in Node on the two thick-pen configurations.
import {loadLocal} from './load.mjs';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';

const [dir, traceFile] = process.argv.slice(2);
const inputs = JSON.parse(readFileSync(traceFile));
const results = {};
for (const grip of ['wide','adjusted']){
  const file = grip==='wide'?'365b.py':'365b-thick.py';
  // Omit upstream text during rollouts. Each byte table must work offline.
  const {mj,sim} = await loadLocal(null,{grip});
  const code = readFileSync(join(dir,file),'utf8');
  assert.equal(Buffer.byteLength(code),365);
  assert.equal(sim.packed,code.split("'")[1]);
  assert(sim.source.endsWith('/'+file));
  assert.equal(sim.lines[3],"packed = '"+sim.packed+"'");
  assert.equal(sim.packed.length,176);
  assert.equal(sim.weights.filter((x,i)=>sim.original[i]!==x).length,grip==='wide'?0:62);
  assert(Math.abs(sim.model.geom_size[144]-.0088)<1e-10);
  const step = mj.mj_step;
  // Separate command checks from floor termination, as in check.mjs.
  mj.mj_step=(_model,data)=>{data.time+=.005};
  const digest=createHash('sha256');
  for (const [index,eye] of inputs.eyes.entries()){
    sim.reset(845230+index);
    for (let i=0;i<48;i++){
      for(const _ of sim.tick()){}
      if(!i)sim.getObservation().forEach((v,k)=>assert(Math.abs(v-eye[k])<1e-12));
      const bytes=Buffer.alloc(22);
      for(let j=0;j<22;j++){
        const value=sim.data.ctrl[2*j];
        bytes[j]=Math.round(value/.014)+127;
        assert.equal(value,(bytes[j]-127)*.014);
        assert.equal(sim.data.ctrl[2*j+1],0);
      }
      digest.update(bytes);
    }
  }
  assert.equal(digest.digest('hex'),inputs[grip]);
  mj.mj_step=step;
  const rows=[];
  for(let seed=845230;seed<=845357;seed++){
    sim.reset(seed);
    let done=false;
    for(let tick=0;tick<3000&&!done;tick++){
      const it=sim.tick();
      let line;
      do{line=it.next()}while(!line.done);
      done=line.value;
    }
    assert.equal(done,true);
    const [[,turns],[,verdict]]=sim.readout();
    assert(['Pass','Fail','Dropped'].includes(verdict));
    rows.push([seed,sim.startTick(),sim.data.time.toFixed(3),turns,Number(verdict==='Pass')]);
    if(rows.length%32===0)console.error(grip,rows.length,'/ 128');
  }
  results[grip]=rows;
  sim.data.delete();
  sim.model.delete();
}
console.log(JSON.stringify(results));
