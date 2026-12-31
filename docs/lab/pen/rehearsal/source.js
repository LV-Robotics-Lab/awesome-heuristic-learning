import {runtime} from '../../jepa2265/source.js';
import {original,verified} from '../../upstream.js';
import {plant,drops,targetCodes} from '../inputs.js?v=dex';
import {challenge,origin,first,extra,valid} from './options.js';

const hashes={
  source:'3d5218dd506557da323759ff1b09b1c2a0077984a830248950c8796c185af24d',
  bridge:'16315a3547840d22956295afe7ee28e07e1f9ffea3645608070b3d4b469eb706',
  policy:'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
  drops:'430c201a849ce5945f7c226b3a3beceb714e237ac70ea487c8da0953e082704e',
};
const decoder=new TextDecoder('utf-8',{fatal:true});
async function local(filename,key,signal){
  const sha=hashes[key],res=await fetch(new URL(filename+'?v='+sha.slice(0,12),import.meta.url),{signal});
  if(!res.ok)throw Error('PenRehearsal HTTP '+res.status);
  return verified(await res.arrayBuffer(),sha);
}
export async function inputs(signal){
  // Seven qpos components and twelve camera-noise parameters. No targets.
  const b=await local('draws.bin','drops',signal);
  if(b.byteLength!==256*19*8)throw Error('Wrong number of extra releases');
  const view=new DataView(b);
  return seed=>{
    if(!valid(seed))throw new RangeError('PenRehearsal seed must be 845230–845357 or 179201–179456');
    if(seed>=first)return drops[seed-first];
    const at=(i,n)=>Array.from({length:n},(_,j)=>view.getFloat64(8*(19*(seed-extra)+i+j),true));
    return {q:at(0,7),offset:at(7,3),rotation:at(10,9)};
  };
}

// The optional local archive, upstream raw file, jsDelivr and the GitHub
// contents endpoint must all match the same 365-byte digest.
async function originalLoop(signal){
  try{
    return await original({repo:origin,sha:challenge,path:'unitree/365b.py',
      file:'365b.py.txt',digest:hashes.policy,signal,timeout:5000});
  }catch(err){
    signal.throwIfAborted();
    const ctrl=new AbortController(),cancel=()=>ctrl.abort(),timer=setTimeout(cancel,6500);
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const url='https://api.github.com/repos/'+origin+'/contents/unitree/365b.py?ref='+challenge;
      const res=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',
        headers:{Accept:'application/vnd.github.raw+json'}});
      if(!res.ok)throw err;
      return await verified(await res.arrayBuffer(),hashes.policy);
    }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
  }
}

export async function prepare(signal,planning,interpreter=runtime){
  const [py,source,bridge,base]=await Promise.all([
    interpreter(),planning?local('rehearse.py.txt','source',signal):null,local('bridge.py.txt','bridge',signal),
    originalLoop(signal)
  ]);
  signal.throwIfAborted();
  const raw=decoder.decode(source||base),loop=decoder.decode(base);
  if(loop.split("'")[1]!==String.fromCodePoint(...targetCodes))throw Error('Eight poses differ');
  // No reference to the scoring model is passed to either CPython or the trial model.
  function attach(trial,bytes){
    const f=trial?.model,d=trial?.data;
    const count=f?.nbody||0,initial=f?.dof_frictionloss.slice();
    let buffer,shared;
    function workspace(){
      if(!buffer?.data.byteLength){
        buffer?.release();
        buffer=shared.getBuffer('f64');
      }
      return buffer.data;
    }
    function read(){
      const a=workspace();
      a.set(d.qpos);a.set(d.qvel,29);
      return d.time;
    }
    function reset(){
      trial.mj_resetData(f,d);
      const a=workspace();
      a.set(d.ctrl,57);a.set(f.dof_frictionloss,101);
      return read();
    }
    function forward(){
      const a=workspace();
      d.qpos.set(a.subarray(0,29));f.dof_frictionloss.set(a.subarray(101,129));
      trial.mj_forward(f,d);
      a.set(d.xpos,129);a.set(d.xmat,129+3*count);
      return read();
    }
    function step(){
      const a=workspace();
      d.ctrl.set(a.subarray(57,101));f.dof_frictionloss.set(a.subarray(101,129));
      trial.mj_step(f,d);
      return read();
    }
    py.FS.mkdirTree('/pen/upstream');
    py.FS.writeFile('/pen/upstream/365b.py',new Uint8Array(base));
    if(planning){
      py.FS.writeFile('/pen/rehearse.py',new Uint8Array(source));
      py.FS.writeFile('/pen/hand.mjb',bytes);
    }
    py.globals.set('_bodies',count);
    py.globals.set('_planner',planning);
    py.globals.set('_restore_friction',()=>f.dof_frictionloss.set(initial));
    py.globals.set('_plant',JSON.stringify([plant.kinetic,Array.from(f?.dof_frictionloss.slice(0,22)||[]),plant.speed]));
    py.globals.set('_reset',reset);py.globals.set('_forward',forward);py.globals.set('_step',step);
    py.runPython(decoder.decode(bridge));
    shared=py.globals.get('workspace');
    const stream=py.globals.get('stream');
    const version=py.runPython('sys.version.split()[0]+" · NumPy "+np.__version__');
    return {
      raw,loop,version,
      *run(eye){
        const gen=stream(JSON.stringify(eye));
        try{
          for(const chunk of gen){
            const event=JSON.parse(chunk);
            if(event.key==='cmd'){
              // The Python assignment has happened, but the next integration has not.
              d.ctrl.set(workspace().subarray(57,101));
            }
            yield event;
          }
        }finally{gen.destroy()}
      },
      close(){buffer?.release();shared.destroy();stream.destroy()}
    };
  }
  return {attach};
}
