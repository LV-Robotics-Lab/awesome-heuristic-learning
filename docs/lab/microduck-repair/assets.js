import {verified} from '../upstream.js';
import {pin} from './pin.js';

export const project='https://github.com/joeldushouyu/microduck-heuristic-repair-test';
export const tree=project+'/blob/ad958ba62356bf3d98886f8129f7e361fb1317e3/';
export const release=project+'/releases/tag/v0.1';
export const revision='29fe1f1a50ba2f05f196c3979da8b42622413d21';
const folder='src/mjlab_microduck/robot/microduck/assets/';
export const model='https://github.com/pollen-robotics/microduck_rl/tree/'+revision+'/'+folder;
export const terms='https://github.com/pollen-robotics/microduck_rl/blob/'+revision+'/LICENSE-MODELS.md';
export const files=Object.keys(pin.meshes);
export const bytes=Object.values(pin.meshes).reduce((sum,[n])=>sum+n,0);
export const validMesh=(name,data)=>{
  const item=pin.meshes[name];
  if(!item||data.byteLength!==item[0])throw Error('Size mismatch for '+name);
  return verified(data,item[1]);
};
export async function source(signal){
  const r=await fetch(new URL('source.bin?v='+pin.sha.slice(0,16),import.meta.url),{signal});
  if(!r.ok)throw Error('Repair scripts · HTTP '+r.status);
  const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(data.byteLength!==pin.size)throw Error('Unexpected program size');
  await verified(data,pin.sha);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
export async function hardware(meshes,signal,report){
  const todo=files.filter(name=>!meshes.has(name));
  const mirrors=[
    'https://raw.githubusercontent.com/pollen-robotics/microduck_rl/'+revision+'/'+folder,
    'https://cdn.jsdelivr.net/gh/pollen-robotics/microduck_rl@'+revision+'/'+folder
  ];
  async function load(){
    while(todo.length){
      signal.throwIfAborted();
      const name=todo.shift();
      for(const host of mirrors){
        try{
          const timeout=AbortSignal.timeout(35000);
          const r=await fetch(host+name,{signal:AbortSignal.any([timeout,signal]),credentials:'omit',referrerPolicy:'no-referrer'});
          if(!r.ok)continue;
          meshes.set(name,await validMesh(name,await r.arrayBuffer()));
          report(meshes.size);break;
        }catch{signal.throwIfAborted()}
      }
    }
  }
  await Promise.all(Array.from({length:5},load));
  if(meshes.size!==files.length)throw Error('STL · '+meshes.size+'/'+files.length);
}
