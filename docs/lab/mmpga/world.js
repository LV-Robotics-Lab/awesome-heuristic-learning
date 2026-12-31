
// MuJoCo 4.2.0. The apartment, object names and display meshes are fetched
// from york1to/mmpga on demand, checked before loading, and never packaged here.
import init from '../vendor/mj42/init.js';
import {original,verified} from '../upstream.js';
import {assets} from './assets.js';

export const repo='york1to/mmpga', sha='5ab57a37461845c04f8f3c87f26457f51fcfa64a';
export async function upstream(path,signal){
  const digest=assets[path];
  if(!digest)throw Error('Unknown upstream resource');
  return original({repo,sha,path,file:'mmpga/'+path,digest,signal,timeout:17000});
}
export async function local(filename,signal){
  const digest=assets[filename];
  if(!digest)throw Error('Unknown local resource');
  const r=await fetch(new URL('./'+filename+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing '+filename);
  return verified(await r.arrayBuffer(),digest);
}
export async function runtime(signal){
  const r=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('Missing MuJoCo 4.2');
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  return mj;
}
export async function prepare(signal=new AbortController().signal){
  const [mj,xmlBytes,sceneBytes,planBytes]=await Promise.all([
    runtime(signal),upstream('home/robot.xml',signal),upstream('home/scene.json',signal),local('plans.json',signal)]);
  const decode=x=>new TextDecoder().decode(x);
  const xml=decode(xmlBytes), scene=JSON.parse(decode(sceneBytes)), plan=JSON.parse(decode(planBytes));
  if(plan.sha!==sha||plan.repo!==repo)throw Error('Route source mismatch');
  // Only anonymous geometry categories for a few objects on the two work surfaces.
  const style=new Map(scene.items.filter(i=>['book','papers','flatbag','clearcase','laptop','tissuepack','tabletstand','opentray',
    'zipbag','drawbag','slips','carton','carrier','softcase','pouch'].includes(i.kind)).map(i=>[i.id,i.kind]));
  const softIds=new Set(scene.items.filter(i=>i.soft).map(i=>i.id));
  // Robot.__init__ strips only display elements. Keep all dynamics and constraints.
  const physics=xml.replace(/<asset>[\s\S]*?<\/asset>|\n *<geom class="seen"[^\n]*/g,'');
  function open(){
    const m=mj.MjModel.from_xml_string(physics), d=new mj.MjData(m);
    m.opt.noslip_iterations=3;
    if(m.nbody!==695||m.ngeom!==1946||m.nu!==31||m.nv!==2139||m.nq!==2487||m.ntree!==368||
        m.opt.noslip_iterations!==3||m.opt.timestep!==.002)throw Error('Unexpected apartment dimensions');
    const id=(t,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+t].value,i)||'';
    const names=Array.from({length:m.nbody},(_,i)=>id('BODY',i));
    const soft=Uint8Array.from(names,x=>softIds.has(x));
    const data={m,d,mj,plan,names,soft,style};
    const J=new mj.DoubleBuffer(3*m.nv), wrench=new mj.DoubleBuffer(6);
    const dispose=()=>{for(const x of [J,wrench,d,m])if(!x.isDeleted())x.delete()};
    return {...data,J,wrench,dispose};
  }
  return {open,xml,plan};
}
