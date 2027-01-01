// Usage: node compare.mjs path/to/native path/to/plain [last_seed]
// Native states are exposed only to this local test page, never to the site.
import {local} from './local.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const [folder,plain,last='119']=process.argv.slice(2);
const app=await local([resolve(folder),resolve(plain)]);
try{
  await app.page.evaluate(async()=>{
    const {default:init}=await import('/lab/vendor/mj42/init.js');
    const z=await fetch('/lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(z.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const {program}=await import('/lab/dyno/program.js');
    const {arena,scene,unpack}=await import('/lab/dyno/arena.js');
    const meta=await (await fetch('/lab/dyno/manifest.json')).json();
    const model=await scene(mj,meta);
    const lab=arena(mj,model,meta);
    const data=lab.data,cache=new Map();
    async function programs(name){
      if(!cache.has(name)){
        const desc=meta.players[name],a=await WebAssembly.compile(await unpack(desc));
        const b=await WebAssembly.compile(await (await fetch('/private/'+name+'.wasm')).arrayBuffer());
        cache.set(name,{a,b,desc});
      }
      return cache.get(name);
    }
    async function capture(name,seed){
      const data=await (await fetch('/private/'+name+'-'+seed+'.npy')).arrayBuffer();
      const view=new DataView(data),offset=10+view.getUint16(8,true);
      const ar=new Float64Array(data,offset);
      if(view.getUint8(6)!==1||ar.length%127||ar[103]!==0)throw Error('Native capture format');
      return ar;
    }
    const finite=x=>{if(!Number.isFinite(x))throw Error('Nonfinite');return x};
    const delta=(arr,ref,ix,current)=>{
      for(let j=0;j<arr.length;j++)current=Math.max(current,Math.abs(arr[j]-ref[ix+j]));
      return finite(current);
    };
    window.run=async([name,seed])=>{
      const {a,b,desc}=await programs(name),ref=await capture(name,seed);
      const n=ref.length/127-1;
      // First isolate the policies. Use the original machine's state before
      // each Dyno invocation, including its previous drive targets and gyro.
      lab.reset(seed);
      const move=program(a,lab,desc);
      let i=0,sharedSpeed=0,sharedAim=0,elapsed=0;
      while(i<n){
        let op;
        do op=move();while(op.line);
        elapsed=lab.wait(op.a);
        while(i<n&&ref[127*i+103]<elapsed-1e-6){
          sharedSpeed=delta(lab.speed,ref,127*i+104,sharedSpeed);
          lab.target();
          sharedAim=delta(lab.aim,ref,127*i+71,sharedAim);
          lab.aim.set(ref.subarray(127*i+71,127*i+100));
          const p=127*(++i);
          data.qpos.set(ref.subarray(p,p+36));
          data.sensordata.set(ref.subarray(p+100,p+103),lab.gyro);
        }
      }
      // Closed loop. Two independent C builds receive the same fresh
      // observations. The plain one has no line or frame probes.
      lab.reset(seed);
      const step=program(a,lab,desc),plainSpeed=new Float64Array(23);
      const cross=program(b,{read:lab.read,motor(slot,value){plainSpeed[slot-54]=value}},desc);
      let waits=0,probes=0,peakRoot=0,peakJoint=0,peakVel=0,peakCtrl=0,peakSpeed=0,firstMM=null;
      const marks=new Set();
      i=0;
      outer:while(i<10004){
        let op;
        do{
          op=step();
          if(op.line){probes++;marks.add(op.line);finite(op.a);finite(op.b);finite(op.c)}
        }while(op.line);
        const raw=cross();
        if(raw.line||op.a!==raw.a||delta(lab.speed,plainSpeed,0,0))throw Error('Probe changed the controller');
        waits++;
        lab.wait(op.a);
        while(lab.pending()){
          const p=127*i;
          lab.target();
          if(i<n){
            peakCtrl=delta(lab.aim,ref,p+71,peakCtrl);
            peakSpeed=delta(lab.speed,ref,p+104,peakSpeed);
          }
          lab.advance();i++;
          if(i<=n){
            peakRoot=delta(data.qpos.subarray(0,3),ref,p+127,peakRoot);
            if(firstMM===null&&peakRoot>.001)firstMM=i;
            peakJoint=delta(data.qpos.subarray(7),ref,p+127+7,peakJoint);
            peakVel=delta(data.qvel,ref,p+127+36,peakVel);
          }
          if(lab.check())break outer;
        }
      }
      return {player:name,...lab.result(),nativeSteps:n,nativeX:ref[127*n],nativeY:ref[127*n+1],
        sharedSpeed,sharedAim,peakRoot,peakJoint,peakVel,peakCtrl,peakSpeed,firstMM,waits,probes,distinct:marks.size};
    };
  });
  for(let seed=100;seed<=+last;seed++){
    for(const name of ['sonnet','opus','fable','haiku']){
      const out=await app.page.evaluate(pair=>window.run(pair),[name,seed]);
      assert.ok(out.end);
      console.log(JSON.stringify({...out,chrome:app.version}));
    }
  }
  assert.deepEqual(app.errors,[]);
}finally{await app.close()}
