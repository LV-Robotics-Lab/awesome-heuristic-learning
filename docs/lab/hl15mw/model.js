import init from '../vendor/mj311full/init.js';
import {verified} from '../upstream.js';
import {spec,worldHash} from './settings.js';

export async function get(path,signal){
  const r=await fetch(new URL(path,import.meta.url),{signal});
  if(!r.ok)throw Error(path+' HTTP '+r.status);
  return r.arrayBuffer();
}
async function inflate(bytes,digest){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return verified(await new Response(stream).arrayBuffer(),digest);
}

export async function engine(signal,read=get){
  const [wasmBinary,files]=await Promise.all([
    read('../vendor/mj311full/mujoco.bin',signal).then(b=>inflate(b,'1e3ba4ae1f4dfb4f918314dc472b253d5a00ed61abd59a5a91f6994c882ad560')),
    read('world.bin',signal).then(b=>inflate(b,worldHash))
  ]);
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='3.11.0')throw Error('MuJoCo 3.11.0 required');
  const size=new DataView(files).getUint32(0,true);
  const list=JSON.parse(new TextDecoder().decode(new Uint8Array(files,4,size)));
  let off=size+4;
  for(const [name,n] of list){
    const path='/mw/'+name;
    mj.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    mj.FS.writeFile(path,new Uint8Array(files,off,n));off+=n;
  }
  if(off!==files.byteLength)throw Error('Meta-World archive size');
  return mj;
}
export function compile(mj,task){
  const vfs=new mj.MjVFS();
  let m;
  try{m=mj.MjModel.from_xml_path('/mw/'+spec[task].xml,vfs)}
  finally{vfs.delete()}
  if(!m||m.nmocap!==1||m.nu!==2)throw Error('Invalid Sawyer model');
  return m;
}
