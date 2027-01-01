import {original,verified} from '../upstream.js';
import {files} from './files.js';
import {fixtures} from '../rs-golf/fixtures.js';
import {sha,size} from '../dishes/mj331/build.js';

const repos={policy:'User7680251/libero-67kb',libero:'Lifelong-Robot-Learning/LIBERO'};
export const home='https://github.com/'+repos.policy+'/tree/'+files.revision.policy;
export const source=(kind,path)=>'https://github.com/'+repos[kind]+'/blob/'+files.revision[kind]+'/'+path;
export const names=demo=>Object.entries(files.remote).filter(([key])=>demo?key==='bank'||key==='demo':key!=='demo');

const here=p=>new URL(p,import.meta.url);
async function local(name,signal,gzip=false){
  const response=await fetch(here(name),{signal});
  if(!response.ok)throw Error(name+' · HTTP '+response.status);
  if(!gzip)return new Uint8Array(await response.arrayBuffer());
  return new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const text=b=>new TextDecoder().decode(b);
export async function sources(signal){
  const all={};
  await Promise.all([...Object.entries(files.src),['cell.py.txt'],['experiment.py.txt']].map(async ([name,digest])=>{
    const path=(digest?'src/':'')+name;
    const bytes=await local(path,signal);
    if(digest)await verified(bytes,digest);
    const key=name.replace(/\.py\.txt$/,'.py');
    let link=source('policy',key);
    if(!digest)link=here(path).href;
    if(key.startsWith('libero/'))link=source('libero',key.endsWith('.py')?'libero/libero/envs/objects/site_object.py':'LICENSE');
    if(key.startsWith('robosuite/'))link='https://github.com/ARISE-Initiative/robosuite/blob/v1.4.1/'+(key.endsWith('LICENSE')?'LICENSE':key);
    all[key]={text:text(bytes),link,title:key,archive:!digest,bytes};
  }));
  return all;
}
export async function receive(demo,signal,progress=()=>{},cancel=null){
  const pending=names(demo),count=pending.length,data={};
  const need=()=>names(demo).filter(([key])=>!Object.hasOwn(data,key));
  function report(){progress(count-need().length,count)}
  async function fetchNext(){
    while(pending.length){
      if(cancel?.aborted)return;
      const [key,x]=pending.shift(),kind=x.upstream;
      signal.throwIfAborted();
      try{
        const raw=await original({repo:repos[kind],sha:files.revision[kind],path:x.path,
          file:'libero67/'+kind+'/'+x.path,digest:x.digest,signal:cancel||signal,timeout:45000});
        if(raw.byteLength!==x.bytes)throw Error('Input length');
        data[key]=new Uint8Array(raw);
        report();
      }catch{signal.throwIfAborted()}
    }
  }
  await Promise.all([fetchNext(),fetchNext(),fetchNext()]);
  return {data,need,async add(list){
    for(const f of list){
      const candidates=need().filter(([,x])=>x.bytes===f.size);
      if(!candidates.length)continue;
      const b=new Uint8Array(await f.arrayBuffer());
      for(const [key,x] of candidates){
        try{data[key]=await verified(b,x.digest);report();break}catch{}
      }
    }
    return need().length===0;
  }};
}

export async function validate(data,demo){
  for(const [key,x] of names(demo)){
    if(!(data[key] instanceof Uint8Array)||data[key].byteLength!==x.bytes)throw Error('Missing '+x.path);
    await verified(data[key],x.digest);
  }
}

async function bundled(path,meta,signal){
  const raw=await local(path+'?v='+meta.sha,signal,true);
  if(raw.length!==meta.size)throw Error('File length · '+path);
  return verified(raw,meta.sha);
}
async function block(name,meta,signal){
  const raw=await bundled('../rs-golf/'+name+'.bin',meta,signal);
  const len=new DataView(raw.buffer).getUint32(0,true);
  return [JSON.parse(text(raw.subarray(4,4+len))),raw.subarray(4+((len+3)&~3))];
}
export async function dynamics(signal,data){
  const [{default:make},{world},{optics},wasmBinary,b,[index,contents],arm]=await Promise.all([
    import('../dishes/mj331/scene.js'),import('./world.js'),import('./optics.js'),
    bundled('../dishes/mj331/engine.bin',{size,sha},signal),
    bundled('./scene.bin',files.scene,signal),
    block('meshes',fixtures.physics,signal),block('arm',fixtures.visual,signal)
  ]);
  const {spec,visual}=JSON.parse(text(b)),parts={};
  for(const [name,[i,n]] of Object.entries(index))parts[name]=contents.subarray(i,i+n);
  const sim=world(await make({wasmBinary}),spec,parts);
  const normals=await bundled('./normal.bin',visual.normal,signal);
  const camera=await optics(visual,data,[...arm,normals]);
  return {sim,camera,spec,visual};
}
