// Only static models, source and binaries are fetched. No motion data.
import {nativeFMA} from '../vendor/mj315/index.js';
import {verified} from '../upstream.js';
import {art} from './art.js';
import {pin} from './pin.js';
import {scenes} from './scenes.js';

export const names=scenes.map(([course,gait,seed])=>[course,gait,seed].join('-'));
export const cameras=['off','monitor','assist'];
export const sourceURL='https://github.com/missionhub-oss/zllm/tree/'+pin.pins.zllm+'/demos/gait';
export const tickMS=4,substeps=8;

const cached=new Map();
function get(key,make){
  if(!cached.has(key))cached.set(key,make().catch(e=>{cached.delete(key);throw e}));
  return cached.get(key);
}
async function bytes(path,hash,gzip=true){
  const res=await fetch(new URL(path+'.bin?v='+hash.slice(0,12),import.meta.url));
  if(!res.ok)throw Error(path+' HTTP '+res.status);
  const buf=gzip?await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
                :await res.arrayBuffer();
  return new Uint8Array(await verified(buf,hash));
}
export function originals(){return bytes('source',pin.sourcesHash,false)}

export async function compile(accelerate=true){
  const key=accelerate&&nativeFMA()?'fused':'scalar';
  const mod=await get(key,async()=>WebAssembly.compile(await bytes(key,pin.wasm[key])));
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:
      ()=>{throw Error('Unexpected import '+module+'.'+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(key==='fused'&&e.probe(1+2**-27,1-2**-27,-1)!==-(2**-54))return compile(false);
  e._initialize();
  e.arm64_dot();
  return {e,key};
}
const model=name=>get(name,()=>bytes('models/'+name,art.files[name]));
export async function visuals(name){
  const [world,...ids]=art.sets[name];
  const [bank,scene,...textures]=await Promise.all([
    model('berkeley'),model(world),
    ...Object.entries(art.textures).filter(([,v])=>ids.includes(v[0])).map(
      async([file,[id,width]])=>({id,width,bytes:await model(file)})),
  ]);
  const layout=new Float32Array(scene.buffer,scene.byteOffset,scene.byteLength/4);
  return {bank,scene,layout,textures,count:(layout.length-11)/28};
}
export async function readScene(options={}){
  const index=names.indexOf(options.name??names[0]);
  if(index<0)throw Error('Unknown trial');
  const [course,gait,seed,hash]=scenes[index],name=names[index];
  const input=await bytes('models/'+name,hash),n=new DataView(input.buffer).getUint32(0,true);
  const cfg=JSON.parse(new TextDecoder().decode(input.subarray(4,n+4)));
  if(cfg.name!==name||cfg.family!==course||cfg.gait!==gait||cfg.seed!==seed)throw Error('Model mixup');
  const camera=cameras.includes(options.camera)?options.camera:cfg.camera;
  const fps=camera==='off'?25:([25,50].includes(+options.fps)?+options.fps:cfg.fps);
  const phase=[0,250].includes(+options.slot)?+options.slot*1000:cfg.phase;
  const plant=options.plant==='ideal'?'ideal':'electric';
  Object.assign(cfg,{camera,fps,plant,phase,cameraSeed:camera==='off'?null:cfg.cameraSeed});
  cfg.params.tx_phase_us=phase/1000;
  return {cfg,model:input.subarray(n+4,n+4+cfg.modelBytes),lookup:input.subarray(n+4+cfg.modelBytes)};
}
export function setupWorld(e,world,artwork){
  function put(a,at=e.buffer(a.byteLength)){
    if(!at)throw Error('Failed to reserve '+a.byteLength+' bytes');
    new Uint8Array(e.memory.buffer,at,a.byteLength).set(
      new Uint8Array(a.buffer,a.byteOffset,a.byteLength));
    return at;
  }
  const {cfg,model,lookup}=world;
  if(e.open(put(model),model.length)!==3017000||e.dt()!==.0005||
      e.nq()!==cfg.qpos||e.nbody()!==cfg.bodies||e.ngeom()!==cfg.geoms||
      e.row_words()!==139||e.telemetry_bytes()!==2936)throw Error('Wrong MuJoCo or sensor ABI');
  const lut=put(lookup);
  let camera;
  if(artwork){
    const {bank,scene,count,textures}=artwork,ptr=put(scene);
    e.eye_library(put(bank));
    for(const {id,width,bytes} of textures)e.eye_texture(id,width,put(bytes));
    camera=()=>e.eye_render(ptr,count,e.body_pos(),e.body_mat(),
      e.actual_camera_position(),e.actual_camera_matrix(),e.pixels());
  }
  return {put,lut,camera};
}
