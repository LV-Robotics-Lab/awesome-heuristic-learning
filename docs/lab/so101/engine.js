import {install,read} from './runtime.js';

function valid({mode,seed,param}){
  if(!['swap','stack'].includes(mode)||!Number.isSafeInteger(seed)||seed<0||seed>999999||
    !(mode==='swap'?[-1,.15,.25,.4]:[0,2,3,5]).includes(param))throw Error('Invalid SO-101 trial');
}

function observe(host,text,mesh){
  const e=JSON.parse(text),d=host.state;
  if(['step','setup','layout'].includes(e.kind)){
    // Use the transforms supplied by the last actual MuJoCo step, identical
    // to the ones used by the arm's two cameras. No extra forward call.
    e.pose={pos:d.xpos.slice(),rot:d.xmat.slice(),q:d.qpos.slice(),ctrl:d.ctrl.slice()};
    e.contacts=d.ncon;
    if(e.kind==='setup'&&mesh)e.scene=host.scene();
  }
  if(e.kind==='camera'){
    e.image=host.shot;
    if(!e.image?.length)throw Error('Missing camera frame');
    host.shot=null;
  }
  e.time=d.time;
  e.yieldFrame=!['command','sense','step'].includes(e.kind);
  return e;
}

function driver(fn,host,mesh){
  let queue=Promise.resolve();
  return c=>{
    valid(c);
    let active=true,started=false,ok,fail,gate;
    return {
      next(){
        return new Promise((resolve,reject)=>{
          ok=resolve;fail=reject;
          if(started){
            if(!gate)return reject(Error('SO-101 missing Python gate'));
            const resume=gate;gate=null;resume(true);return;
          }
          started=true;
          queue=queue.then(async()=>{
            if(!active)return;
            globalThis.so101Gate=text=>new Promise(release=>{
              gate=release;
              ok({done:false,value:observe(host,text,mesh)});
            });
            try{
              const last=await fn.callPromising(c.mode,c.seed,c.param,true);
              if(active)ok({done:false,value:observe(host,last,mesh)});
            }catch(err){if(active)fail(err)}
            finally{gate=null;host.clear();delete globalThis.so101Gate}
          });
        });
      },
      return(){active=false;gate?.(false);return {done:true}}
    };
  };
}

function batch(fn,host,mesh){
  return function* (c){
    valid(c);
    const events=[];
    globalThis.so101Collect=text=>events.push(observe(host,text,mesh));
    try{events.push(observe(host,fn(c.mode,c.seed,c.param,false),mesh))}
    finally{delete globalThis.so101Collect;host.clear()}
    yield*events;
  };
}

export async function init(signal,{mesh=true,review=false}={}){
  const [{py,glue,files},code]=await Promise.all([install(signal),read('stops.py',signal)]);
  py.runPython(new TextDecoder().decode(code));
  const fn=py.globals.get('browser');
  const live=!review&&typeof WebAssembly.Suspending==='function'&&
    typeof WebAssembly.promising==='function'&&typeof fn.callPromising==='function';
  const versions=JSON.parse(py.runPython('packet([sys.version.split()[0],np.__version__,cv2.__version__,scipy.__version__,mujoco.__version__])'));
  return {
    info:{live,versions,files},
    run:live?driver(fn,glue,mesh):batch(fn,glue,mesh),
    review:batch(fn,glue,mesh)
  };
}
