import load from './mujoco.js';
import {makeObserver} from './observe.js';
import {makePlanner} from './planner.mjs';
import {policy} from './search.js';

export async function read(name){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error('DexCuber · '+name+' · '+r.status);
  if(!name.endsWith('.bin'))return r;
  const b=await r.arrayBuffer();
  return new Uint8Array(b,0,1)[0]===31?new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))):new Response(b);
}
async function verify(bytes,hash){
  if(!globalThis.crypto?.subtle)return;
  const value=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(value,v=>v.toString(16).padStart(2,'0')).join('')!==hash)
    throw Error('Gesture checksum mismatch');
}
export async function world(){
  const bin=name=>read(name+'.bin').then(r=>r.arrayBuffer());
  const [m,{tables,homes,scene},meta,xml,bytes,fingers,cache,raw,mesh]=await Promise.all([
    bin('mujoco').then(wasmBinary=>load({wasmBinary})),
    read('planner.bin').then(r=>r.json()), read('manifest.json').then(r=>r.json()),
    read('hand.bin').then(r=>r.text()), bin('actions'),bin('fingers'),
    read('policy.bin').then(r=>r.json()), read('worker.txt').then(r=>r.text()),bin('mesh')
  ]);
  const rows=new Float32Array(bytes),coeff=new Float32Array(fingers);
  if(homes.length!==20||meta.width!==160||meta.hz!==1000||
     Object.values(meta.actions).some(a=>160*(a.start+a.ticks)>rows.length))throw Error('Inconsistent gesture table');
  await Promise.all([verify(bytes,meta.sha256),verify(fingers,meta.fingers_sha256)]);
  const observer=makeObserver(tables,homes);
  const planner=policy(makePlanner(tables),tables,cache,meta);
  const model=m.MjModel.from_xml_string(xml);
  if(model.nq!==147||model.nu!==52||model.nv!==124||m.mj_versionString()!=='3.17.0')
    throw Error('Unexpected physics model');
  for(let i=0;i<52;i++){
    if(model.jnt_dofadr[model.actuator_trnid[2*i]]<72)throw Error('Unexpected actuator');
  }
  // Assert the renderer and solver agree on every body index.
  for(const [i,visual] of scene.bodies.entries()){
    const body=model.body(visual.name);
    try{if(body.id!==i+1)throw Error('Wuji body order · '+visual.name)}
    finally{body.delete()}
  }
  return {m,model,rows,coeff,observer,planner,tables,meta,raw,visual:{scene,mesh}};
}
