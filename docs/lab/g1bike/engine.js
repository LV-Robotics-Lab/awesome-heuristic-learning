import {world,unpack} from './world.js';
import init from '../vendor/mj316/init.js';
import {runtime} from '../jepa2265/source.js';

const decoder=new TextDecoder('utf-8',{fatal:true});
const release='044e1a98dc1e71cd224d30da5cabd39057094c54719ea6b0ed37dd3f212ae161';
const engineHash='0a30c4a9407b394efe857f794f46cb29c2993290ea2d7bae748599801040af0f';
export async function sha(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
async function bytes(file,id,report){
  const r=await fetch(new URL(file,import.meta.url),{credentials:'omit'});
  if(!r.ok)throw new Error('G1 · '+file+' (HTTP '+r.status+')');
  let b;
  if(report&&r.body){
    const reader=r.body.getReader(),chunks=[];
    let n=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      chunks.push(value);n+=value.length;
      report(n,37264245);
    }
    b=new Uint8Array(await new Blob(chunks).arrayBuffer());
  }else b=new Uint8Array(await r.arrayBuffer());
  if(id&&await sha(b)!==id)throw new Error('G1 · SHA-256 · '+file);
  return b;
}
async function inflate(b){
  const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const vec=a=>Array.from(a);
export async function boot(progress){
  const meta=JSON.parse(decoder.decode(await bytes('config.json',release)));
  const [py,mj,base,bridge,trace]=await Promise.all([
    runtime(),bytes('../vendor/mj316/mujoco.bin',engineHash).then(inflate).then(wasmBinary=>init({wasmBinary})),
    bytes('bolted.bin',null,progress).then(inflate),bytes('bridge.py'),bytes('trace.py')
  ]);
  if(await sha(base)!==meta.models.bolted.digest)throw new Error('G1 · model digest');
  const fs=py.FS;
  fs.mkdirTree('/course/thinking_faster');
  fs.writeFile('/course/rider_trace.py',trace);
  fs.writeFile('/course/bridge.py',bridge);
  const code={},roots=['env.py.txt','rider.py.txt','bike.py.txt','whipple.py.txt'];
  async function loadFile(id){
    const raw=await bytes('source/'+id,meta.assets[id]);
    const name=id.replace(/\.(txt|bin)$/,'');
    const path=(id.includes('/')?'/riders/':'/course/thinking_faster/')+name;
    fs.writeFile(path,raw);
    if(name.endsWith('.py'))code[name]=decoder.decode(raw);
  }
  await Promise.all(roots.map(loadFile));
  let w,active='',spec,cycle=0;
  function snapshot(){
    const d=w.d;
    return JSON.stringify({time:d.time,cvel:vec(d.cvel),ctrl:vec(d.ctrl),xpos:vec(d.xpos),xmat:vec(d.xmat),
      qpos:vec(d.qpos),qvel:vec(d.qvel),eq_active:vec(d.eq_active),site_xpos:vec(d.site_xpos),
      pairs:w.contacts([]),touching:w.trace.touching||[]});
  }
  globalThis.ride_host={
    snapshot,
    near:(a,b)=>w.near(a,b),
    advance(ctl,speed){w.advance(JSON.parse(ctl),speed);return snapshot()}
  };
  py.runPython("exec(compile(open('/course/bridge.py').read(), '/course/bridge.py', 'exec'))");
  const initProgram=py.globals.get('start'),call=py.globals.get('tick');
  const silent=()=>{};
  async function reset(id,test='plain',trace=true){
    if(!Object.hasOwn(meta.riders,id)||!Object.hasOwn(meta.tests,test))throw new Error('Unknown rider or condition');
    if(w){w.dispose();w=null}
    const r=meta.riders[id],params=meta.tests[test].params;
    spec=meta.models[r.mount];
    if(!Object.hasOwn(code,id+'/controller.py')){
      fs.mkdirTree('/riders/'+id);
      await Promise.all(r.files.map(loadFile));
      if(code[id+'/controller.py'].includes('from scipy.')){
        await py.loadPackage('scipy',{checkIntegrity:true,messageCallback:silent,errorCallback:m=>{throw Error(m)}});
      }
    }
    const delta=spec.ops.length?await inflate(await bytes(r.mount+'.bin')):null;
    if(delta&&await sha(delta)!==spec.file)throw new Error('G1 · delta digest');
    const raw=unpack(spec,base,delta);
    if(delta&&await sha(raw)!==spec.digest)throw new Error('G1 · reconstructed model digest');
    w=world(mj,spec,raw,params);
    active=id;cycle=0;
    const obs=JSON.parse(initProgram(id,JSON.stringify(spec),JSON.stringify(params),trace));
    return obs;
  }
  function sources(){
    const out={};
    for(const [file,body] of Object.entries(code))if(!file.includes('/')||file.startsWith(active+'/'))out[file.split('/').pop()]=body;
    return out;
  }
  function tick(debug=false){
    const info=JSON.parse(call(debug));
    return {...info,cycle:++cycle,physics:{...w.trace}};
  }
  return {meta,reset,tick,sources,mj,get world(){return w},get spec(){return spec}};
}
