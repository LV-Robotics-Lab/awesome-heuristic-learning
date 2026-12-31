import {assets} from './assets.js';
import {bundle,reactor} from './world.js';
import {runtime} from '../../jepa2265/source.js';
import {fixed} from '../../jepa2265/simulation.js';

export async function session(signal,robot,level=1,verify=false){
  if(!Object.hasOwn(assets.programs,robot)||![0,1].includes(level))throw Error('Unexpected cross-robot configuration');
  const spec=assets.programs[robot];
  const [nq,nv,nu,,,nb,,,ng]=spec.shape;
  const torques=nq+2*nv+nu+7*nb+3*ng;
  const get=name=>fixed(new URL(name,import.meta.url),assets.wrappers[name],signal);
  const [pack,py,bridge,trace]=await Promise.all([bundle(signal,robot,!verify),runtime(),get('bridge.py'),get('trace.py')]);
  signal.throwIfAborted();
  const core=reactor(pack,py);
  for(const [name,data] of Object.entries(pack.files)){
    const path='/x2/'+name;
    py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    py.FS.writeFile(path,data);
  }
  py.FS.writeFile('/x2/mujoco.py',bridge);
  py.registerJsModule('x2_abi',core.python);
  py.runPython(`import os,sys
os.environ['CBWBT_ROBOT']='${robot}'
sys.path[:0]=['/x2','/x2/controller']
${trace}
prepare(${level})`);
  const restart=py.globals.get('restart'),advance=py.globals.get('advance');
  const data={time:0,qpos:new Float64Array(2*nq)};
  let state,ref,nframes,length,pushAt;
  function decode(raw){
    const [file,n,owner,calls,args,k,init]=JSON.parse(raw);
    if(init)[state,ref,nframes,length,pushAt]=init;
    const c=file==='controller.py';
    const entries=c&&(n===256||n===311)?core.paths():[];
    for(const {path,n} of entries)calls.push([owner+' › '+path,n]);
    if(init||!c&&n===190){
      const b=py._module.HEAPU8.buffer;
      const d=new Float64Array(b,state,length);
      data.time=d[length-2];
      data.qpos.set(d.subarray(0,nq));
      // The reference is a 50 Hz sequence, held for each group of four
      // integrator steps. The new sample is visible at the scoring boundary.
      const index=Math.floor(Math.round(data.time/.005)/4);
      data.qpos.set(new Float64Array(b,ref+index*nq*8,nq),nq);
    }
    return {file,n,key:(c?'C':'E')+n,owner,calls,args,k,pushAt,nframes};
  }
  function snapshot(){
    const buf=new Float64Array(py._module.HEAPU8.buffer,state,length);
    // MuJoCo post-forward observation, in the same order as evaluate.episode(trace=True).
    return {q:buf.slice(0,nq),v:buf.slice(nq,nq+nv),ctrl:buf.slice(nq+nv,nq+nv+nu),
      torque:buf.slice(torques,torques+nu),time:buf[length-2],ncon:buf[length-1]};
  }
  return {
    spec,files:pack.files,art:pack.art,mj:core.mj,data,snapshot,used:core.used,
    versions:py.runPython('sys.version.split()[0]+" / NumPy "+np.__version__'),
    restart(clip,seed,mode,wall){
      core.begin(wall);
      const raw=restart(clip,seed,mode,wall);
      core.suspend();return decode(raw);
    },
    next(){
      core.resume();
      const raw=advance();
      core.suspend();return decode(raw);
    },
    dispose(){advance.destroy();restart.destroy()}
  };
}
