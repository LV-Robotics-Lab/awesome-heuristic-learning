// One web worker owns a native (WASI) simulator and CPython. They have
// distinct heaps. Transfer only fields accessed by the two upstream referees.
import {runtime} from '../jepa2265/source.js';
import {nativeFMA} from '../vendor/fma.js';
import {verified} from '../upstream.js';
import {pins} from './pins.js';
import {cores} from './solver.js';
export const decoder = new TextDecoder();
export const url = key=>new URL(key, import.meta.url);
export async function read(name,signal){
  const tag=name.split('.')[0], kernel=cores[tag], isBinary=name.endsWith('.bin');
  const [encoded,size,hash]=kernel?[0,kernel.size,kernel.sha]:pins.files[name]||[];
  const r=await fetch(url(name+(hash?'?v='+hash.slice(0,10):'')),{signal});
  if(!r.ok)throw Error(name+' · '+r.status);
  const compressed=new Uint8Array(await r.arrayBuffer());
  if(encoded&&encoded!==compressed.length)throw Error('Short response '+name);
  const data=isBinary?new Uint8Array(await new Response(
     new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):compressed;
  if(size&&size!==data.length)throw Error('Bad length '+name);
  if(hash)await verified(data,hash);
  return isBinary?data:decoder.decode(data);
}
export async function simulator(scalar=false){
  const kernel=!scalar&&nativeFMA()?'simd':'solver';
  const mod=await WebAssembly.compile(await read(kernel+'.bin')),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  return {kernel,create(bin,metadata){
    new Uint8Array(e.memory.buffer,e.buffer(),bin.length).set(bin);
    const version=e.start(bin.length);
    if(version!==3006000)throw Error('MuJoCo start '+version);
    const keys=['body_mass','body_ipos','dof_armature','dof_frictionloss','pair_friction','pair_solref',
      'qpos','qvel','ctrl','xfrc_applied','mocap_pos','xpos','xquat','xmat','snap'];
    const layout={};let bytes=0;
    const fields=keys.map((name,i)=>{
      const ptr=e.view(i),shape=name==='snap'?[394]:metadata.shapes[name];
      const n=shape.reduce((a,b)=>a*b,1);
      layout[name]=[bytes,shape];bytes+=n*8;
      return new Float64Array(e.memory.buffer,ptr,n);
    });
    // Read the native arrays on reset and mirror changing fields in place.
    function attach(arena,refresh){
      const bind=arena=>keys.map((name,i)=>new Float64Array(arena.buffer,arena.byteOffset+layout[name][0],fields[i].length));
      let views=bind(arena);
      const pull=(i,j)=>{for(;i<j;i++)views[i].set(fields[i])};
      const push=(i,j)=>{for(;i<j;i++)fields[i].set(views[i])};
      pull(0,15);
      return op=>{
        // CPython may resize its own heap on any allocation, invalidating the JS views.
        if(!views[0].byteLength)views=bind(refresh());
        if(op===3)push(0,6);
        if(op!==2)push(6,11);
        if(e.integrate(op)<0)throw Error('MuJoCo rejected step '+op);
        pull(6,15);
      };
    }
    return {layout,bytes,attach,fields,version};
  }};
}
const orig=['tennis_env.py','selfplay_arena.py',...Object.values(pins.policies)];
export async function prepare(scalar=false){
  const [py,core,script,...sources]=await Promise.all([runtime(['numpy']),simulator(scalar),read('bridge.py.txt'),
    ...orig.map(n=>read('source/'+n+'.txt'))]);
  py.FS.mkdirTree('/tennis/env');
  py.FS.mkdirTree('/tennis/policies');
  py.FS.writeFile('/tennis/env/__init__.py','');
  for(const [k,name] of orig.entries()){
    py.FS.writeFile('/tennis/'+(k<2?'env/':'policies/')+name,sources[k]);
  }
  const scenes={};
  let arena=null,advance,buffer,handle;
  py.globals.set('integrate',n=>advance(n));
  py.runPython(script,{filename:'bridge.py'});
  function dispose(){
    if(handle){handle.destroy();handle=null}
    if(buffer){buffer.release();buffer=null}
  }
  return {core:core.kernel,dispose,py,
    pose(){
      // Use the same body transforms the referee just read. Do not run
      // another mj_forward: that could change solver state between ticks.
      const [,x,q]=arena.fields.slice(10,13),a=new Float32Array(x.length+q.length);
      a.set(x);a.set(q,x.length);
      return a;
    },
    async reset(options){
    const kind=options.mode==='dual'?'dual':'single';
    if(!scenes[kind]){
      const [bin,raw]=await Promise.all([read(kind+'.bin'),read(kind+'.json')]);
      scenes[kind]={bin,info:JSON.parse(raw)};
    }
    const {bin,info}=scenes[kind],policy=pins.policies[options.variant];
    if(!policy)throw Error('Unknown policy');
    dispose();
    arena=core.create(bin,info);
    handle=py.runPython('np.zeros('+arena.bytes/8+', dtype=np.float64)');
    buffer=handle.getBuffer('f64');
    advance=arena.attach(buffer.data,()=>{
      buffer.release();
      buffer=handle.getBuffer('f64');
      return buffer.data;
    });
    const boot=py.globals.get('boot');
    try{return JSON.parse(boot(handle,JSON.stringify({...options,policy}),JSON.stringify({...info,geoms:null,layout:arena.layout})))}
    finally{boot.destroy()}
  }};
}
