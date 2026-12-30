import {entered,invoke} from '../calls.js';
import {fixed,pinned} from '../jepa2265/simulation.js';
import {runtime} from '../jepa2265/source.js';
import {view} from '../jepa4948/controller.js';

const rev='40d7a94ca043237208373d194be26032eb807c36';
const policy={
  v2:['solution.py','d81d177ff7cefd8b7aa3451efdd8059f61709e8ed7ea9ae96a7f0a162ca0423e'],
  v1:['v1.py','64bd958607f42331fd3ad4c36df907c072716500bf3d595a5451af16fc3d570d']
};
const camera={
  repo:'ziangit/5kb-robot',rev:'399c40902f9535fe8506730e3f0efdbcb32bf3bb',
  path:'targets/eye.py',local:'4948-eye.py',size:722,
  sha:'200dcbb8570934de62e11dcb86b2bda81929154f175dfb9166455f87189ad408'
};
// Fixed initial qpos and ctrl from solve_jepa/eval.py, in left/right order.
const home=[1.555056565796904,-.5483589961409749,.9602420644019425,0,
  1.158913258533929,.01573976099799257,-.037,-.037];
export const initial=[...home,...home];

export async function controller(revision,signal,validation=false){
  const [file,digest]=policy[revision];
  const [py,text,bytes,bridge]=await Promise.all([
    runtime(),fixed(new URL(file,import.meta.url),digest,signal),pinned(camera,signal),
    fixed(new URL('bridge.py',import.meta.url),
      'e96cf88e06cd116ee3cc4ffdda9af009748bbb65b607e5f0117bfd59bd4dcbc7',signal)
  ]);
  signal.throwIfAborted();
  const eye=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  py.FS.writeFile('/'+file,text);py.FS.writeFile('/eye.py',eye);
  let sensor,last;
  globalThis.evo_enter=entered;
  globalThis.evo_camera=(path,x,y,z,d,a,e,fov,r,g,b,key)=>{
    const {pos,rotation}=view(x,y,z,d,a,e);
    const pixels=invoke(path+' › sensor.observe',()=>sensor.observe(pos,rotation,Math.fround(fov),[r,g,b,key]));
    // The WebGL readback buffer is reused. Keep this exposure immutable
    // even if another render occurs before the worker posts a UI frame.
    last={pixels:pixels.slice(),azimuth:a,elevation:e,distance:d};
    return pixels;
  };
  py.runPython(bridge);
  const [setup,reset,need,see,resume]=['setup','reset','need','see','resume'].map(k=>py.globals.get(k));
  const versions=JSON.parse(setup(file,validation));
  return {
    raw:text+'\n\n# eye.py\n'+eye,versions,
    source:'https://github.com/zirui/evocode/blob/'+rev+'/solve_jepa/'+file,
    reset(seed,renderer){sensor=renderer;last=null;reset(seed,JSON.stringify(initial))},
    need(){return JSON.parse(need())},
    see(t){const [n,lines]=JSON.parse(see(t));return {...last,n,lines}},
    next(){
      const proxy=resume();
      try{
        const [text,data]=proxy.toJs(),event=JSON.parse(text);
        if(data.length)event.layer=data.slice();
        return event;
      }finally{proxy.destroy()}
    },
    dispose(){
      for(const fn of [setup,reset,need,see,resume])fn.destroy();
      delete globalThis.evo_enter;delete globalThis.evo_camera;
    }
  };
}
