import {entered,invoke} from '../calls.js';
import {fixed,pinned} from '../jepa2265/simulation.js';
import {runtime} from '../jepa2265/source.js';

const repo='ziangit/5kb-robot',rev='399c40902f9535fe8506730e3f0efdbcb32bf3bb';
export const source='https://github.com/'+repo+'/tree/'+rev+'/targets';
function upstream(name,size,sha,signal){
  const path='targets/'+name+'.py';
  return pinned({repo,rev,path,local:'4948-'+name+'.py',size,sha},signal)
    .then(bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

// MuJoCo free-camera azimuth and elevation, in degrees. The mono renderer
// averages the two eyes at ±34 mm. Keep their individual float rounding.
export function view(x,y,z,distance,azimuth,elevation){
  const a=azimuth*Math.PI/180,e=elevation*Math.PI/180;
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const forward=[ca*ce,sa*ce,se],up=[-ca*se,-sa*se,ce],right=[sa,-ca,0];
  const pos=[x,y,z].map((n,i)=>{
    const mid=n-forward[i]*distance,ipd=right[i]*.034;
    return Math.fround(.5*(Math.fround(mid-ipd)+Math.fround(mid+ipd)));
  });
  const rotation=right.flatMap((r,i)=>[r,up[i],-forward[i]]).map(Math.fround);
  return {pos,rotation};
}
export async function controller(signal){
  const [py,brain,eye,bridge]=await Promise.all([
    runtime(['numpy','opencv-python']),
    upstream('brain',4226,'b1471c48495ec8e7713f3069a40b27ac40f43f73e9f735045ea621f54e7d51fc',signal),
    upstream('eye',722,'200dcbb8570934de62e11dcb86b2bda81929154f175dfb9166455f87189ad408',signal),
    fixed(new URL('bridge.py',import.meta.url),
      'e07ae9987e6fec0b2cf9430260761d400cca8cda4dc74773f9e304a0ae7d0a6e',signal)
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/brain.py',brain);py.FS.writeFile('/eye.py',eye);
  globalThis.jepa_enter=entered;
  let sensor,last;
  globalThis.jepa_camera=(path,x,y,z,d,a,e,fov,r,g,b,key,fill)=>{
    if(fill!==.55)throw Error('Unexpected light');
    const {pos,rotation}=view(x,y,z,d,a,e);
    const pixels=invoke(path+' › sensor.observe',()=>sensor.observe(pos,rotation,Math.fround(fov),[r,g,b,key]));
    last={pixels,pos,rotation,azimuth:a,elevation:e,distance:d};
    return pixels;
  };
  py.runPython(bridge);
  const [reset,need,see,command]=['reset','need','see','command'].map(k=>py.globals.get(k));
  return {
    brain,eye,source,
    reset(seed,renderer){sensor=renderer;last=null;return JSON.parse(reset(seed))},
    need(){return JSON.parse(need())},
    see(t){const [n,lines]=JSON.parse(see(t));return {...last,n,lines}},
    command(){return JSON.parse(command())},
    dispose(){
      for(const fn of [reset,need,see,command])fn.destroy();
      delete globalThis.jepa_enter;delete globalThis.jepa_camera;
    }
  };
}
