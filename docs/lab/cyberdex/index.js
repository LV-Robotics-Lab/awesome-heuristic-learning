import {verified} from '../upstream.js';
import meta from '../ball/manifest.js';
import {assets} from './assets.js';
import pin from './pin.js';
import {world} from './world.js';
import {program} from './program.js';
import {describe} from './notes.js';
import {normalize} from './options.js';

let math;
async function wave(signal){
  if(math)return math;
  // Existing arm64-compatible scalar sin/cos. The dot-product helper used
  // by Revo3 is intentionally unused. inhand.py uses separate NumPy ufuncs.
  const r=await fetch(new URL('../ball/wave.wasm?v='+meta.wave.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('CyberDex wave '+r.status);
  const bytes=await verified(await r.arrayBuffer(),meta.wave);
  const {instance}=await WebAssembly.instantiate(bytes);
  instance.exports._initialize();
  return math=instance.exports;
}

function camera(move){
  // Viewer framing only. Leave room for controls above and below the hand.
  const [target,distance,az,el]=move==='knob'?[[.08,0,.17],.39,237,-19]:
    move==='roll'?[[.043,0,.222],.358,123,-43]:[[.043,0,.222],.348,115,-38];
  const theta=Math.PI*az/180,phi=Math.PI*el/180;
  const axis=[Math.cos(theta)*Math.cos(phi),Math.sin(theta)*Math.cos(phi),Math.sin(phi)];
  return {target,eye:target.map((v,i)=>v-distance*axis[i]),fit:1.14,fov:42};
}
export async function load({mj,zh=false,signal,options={}}){
  const t=(a,b)=>zh?b:a;
  const args=normalize(options);
  const [pack,osc]=await Promise.all([assets(signal),wave(signal)]);
  signal?.throwIfAborted();
  const w=world(mj,pack,args.move,args.trial);
  try{
    const task=program(w,osc,args,t);
    return {...task,...describe(args.move,w,t),model:w.model,data:w.data,dt:w.dt,
      raw:pack.config.code['inhand.py'],language:'Python · inhand.py',
      source:'https://github.com/CyberOrigin2077/CyberStudio/blob/'+pin.ref+'/CyberAgent/tools/physics/inhand.py',
      camera:camera(args.move),close:w.close};
  }catch(e){w.close();throw e}
}
