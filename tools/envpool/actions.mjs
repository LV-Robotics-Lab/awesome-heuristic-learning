// Test-only collector. The simulation receives the name of a scene and an
// integer seed. This module never reads reference actions or a path of poses.
import {readFileSync,openSync,writeSync,closeSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {engine} from '../../docs/lab/vendor/mj311/index.js';
import {hashes} from '../../docs/lab/vendor/mj311/build.js';
import {nativeFMA} from '../../docs/lab/vendor/fma.js';
import {models} from '../../docs/lab/envpool/models.js';
import {physics,configs,START} from '../../docs/lab/envpool/simulation.js';
import {create} from '../../docs/lab/envpool/variants.js';

const [scene,out]=process.argv.slice(2);
assert(Object.hasOwn(models,scene));
const root=new URL('../../docs/lab/',import.meta.url);
function get(path,digest){
  const raw=gunzipSync(readFileSync(new URL(path+'.bin',root)));
  assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
  return raw;
}
const moduleFor=name=>WebAssembly.compile(get('vendor/mj311/'+name,hashes[name]));
const [core,math]=await Promise.all([moduleFor('engine'),moduleFor(nativeFMA()?'fused':'scalar')]);
const mj=engine(core,math,get('envpool/'+scene,models[scene].model));
const sim=Object.hasOwn(configs,scene)?physics(mj,scene):create(scene,mj);
const obs=sim.observation().length,actions=sim.data.ctrl.length;
const results=[],size=obs+actions;
const file=openSync(out,'wx');
try{
  for(let seed=START;seed<START+256;seed++){
    sim.reset(seed);
    const buffer=new Float64Array(size*1000);
    for(let step=0;step<1000;step++){
      // Record the observation *before* the command it produces.
      buffer.set(sim.observation(),size*step);
      const stream=sim.tick();
      let event;
      do{event=stream.next()}while(!event.done);
      buffer.set(sim.data.ctrl,size*step+obs);
      if(!event.value)continue;
      const {score,moves,outcome}=sim.metrics();
      assert.equal(moves,step+1);
      results.push([seed,score,moves,outcome]);
      const bytes=moves*size*8;
      assert.equal(writeSync(file,Buffer.from(buffer.buffer,0,bytes)),bytes);
      break;
    }
    assert.equal(results.length,seed-START+1);
  }
}finally{closeSync(file);mj.model.delete()}
console.log(JSON.stringify({obs,actions,results}));
