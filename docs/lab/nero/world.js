// Calibrated arm and full initial scene use MuJoCo 4.2.0. No rollout data.
import {fixtures} from './fixtures.js';
import {verified} from '../upstream.js';
import {exact} from '../jepa2265/simulation.js';
import {camera} from './camera.js';

async function bundle(key,[size,sha],signal){
  const r=await fetch(new URL(key+'.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('NERO model HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
}
function restore(base,delta,n){
  const bytes=new Uint8Array(n),v=new DataView(delta.buffer,delta.byteOffset,delta.length);
  let i=0,j=0;
  while(i<delta.length){
    const at=v.getInt32(i,true),size=v.getUint32(i+4,true);i+=8;
    const fragment=at<0?delta.subarray(i,i+size):base.subarray(at,at+size);
    if(fragment.length!==size)throw Error('Incomplete NERO model');
    bytes.set(fragment,j);j+=size;
    if(at<0)i+=size;
  }
  if(j!==n)throw Error('Model size mismatch');
  return bytes;
}
function fromBytes(mj,bytes){
  const path='/nero.mjb',fs=new mj.MjVFS();
  mj.FS.writeFile(path,bytes);
  try{
    const m=mj.MjModel.from_binary_path(path,fs);
    if(!m||m.nu!==9||m.opt.timestep!==.001)throw Error('NERO actuator mismatch');
    return m;
  }finally{mj.FS.unlink(path);fs.delete()}
}
export async function world(mj,key,signal){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const spec=fixtures.scenes[key];
  const [base,delta]=await Promise.all([bundle('arm',fixtures.arm,signal),bundle(key,spec.delta,signal)]);
  const arm=fromBytes(mj,base);
  const m=fromBytes(mj,await verified(restore(base,delta,spec.binary[0]),spec.binary[1]));
  const d=new mj.MjData(m);
  const eye=camera(m,d,spec);
  const c=spec.camera;
  let steps,scans,record,debug;
  function reset(){
    mj.mj_resetData(m,d);
    d.qpos.set(spec.initial);d.ctrl.set(spec.initial);
    mj.mj_forward(m,d);
    steps=0;scans=0;record=null;
  }
  function tick(ctrl,n){
    const forces=d.xfrc_applied;
    if(ctrl)d.ctrl.set(ctrl);
    for(let i=0;i<n;i++){
      for(const f of spec.flights){
        const k=6*f.body;
        if(steps<f.start)forces[k+2]=f.weight;
        else if(steps===f.start)forces.set(f.force,k);
        else if(steps===f.start+f.ticks)forces.fill(0,k,k+6);
      }
      mj.mj_step(m,d);
      steps++;
      if(debug)debug(d,steps);
    }
    if(!Number.isFinite(d.qpos[0])||Math.abs(d.time-.001*steps)>.00001)throw Error('NERO solver stopped');
    return d.qpos.slice(0,9);
  }
  function sense(){
    // MuJoCo's camera buffers, like the native port, still hold the last
    // forward pass. The interactive orbit camera uses independent MjData.
    const pos=d.cam_xpos.slice(3*c,3*c+3),rot=d.cam_xmat.slice(9*c,9*c+9);
    const depth=eye.render(pos,rot);
    record={step:steps,index:++scans,pos,rot};
    return [depth,pos,rot];
  }
  function destroy(){eye.destroy();d.delete();m.delete();arm.delete()}
  reset();
  return {arm,model:m,data:d,spec,eye,reset,tick,sense,destroy,
    inspect:fn=>debug=fn,get step(){return steps},get record(){return record}};
}
