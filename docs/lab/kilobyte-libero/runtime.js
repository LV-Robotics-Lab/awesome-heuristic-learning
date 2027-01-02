import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {files,data} from './files.js';
import {physics,array} from './physics.js';

const text=bytes=>new TextDecoder().decode(bytes);
const here=name=>new URL(name,import.meta.url);
async function load(name,hash){
  const response=await fetch(here(name));
  if(!response.ok)throw Error('Missing '+name);
  const raw=await response.arrayBuffer();
  return new Uint8Array(hash?await verified(raw,hash):raw);
}
export async function unpack(name){
  const input=await load(name,data[name]);
  const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function init(measure=false){
  const sources={};
  const [py,model,scene,paired,matched,fresh]=await Promise.all([runtime(),
    ...['physics','scene','paired','matched','fresh'].map(key=>unpack(key+'.bin'))]);
  const spec=JSON.parse(text(scene));
  const sim=await physics(spec,model);
  py.registerJsModule('dynamics',sim);
  py.FS.mkdir('/book');py.FS.chdir('/book');
  function put(key,buf){
    const path=key.split('/').slice(0,-1).join('/');
    if(path)py.FS.mkdirTree('/book/'+path);
    py.FS.writeFile('/book/'+key,buf);
  }
  put('model.json',scene);put('published.bin',paired);
  const local={'recorder.py':['trace.py.txt'],'sim.py':['sim.py.txt'],'run.py':['run.py.txt']};
  const all={...files,...local};
  await Promise.all(Object.entries(all).map(async ([name,[path,digest,link]])=>{
    const bytes=await load(path,digest);
    const latin=name==='bookfix.py'||name==='shift.py';
    const raw=latin?String.fromCharCode(...bytes):text(bytes);
    // Display control characters in the packed literal with unambiguous
    // escapes. CPython receives the unaltered ISO-8859-1 source bytes.
    const readable=latin?raw.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,
      c=>'\\x'+c.charCodeAt().toString(16).padStart(2,'0')):raw;
    sources[name]={text:readable,title:name,link:link||here(path).href,archive:!link};
    put(name,bytes);
  }));
  for(const pkg of ['robosuite','robosuite/controllers','robosuite/utils','libero'])put(pkg+'/__init__.py','');
  py.runPython("import sys; sys.path.insert(0,'/book'); from run import Session");
  const Session=py.globals.get('Session');
  let simCase,firstFrame;
  function start({layout,version,set,original=true}){
    if(!Number.isInteger(layout)||layout<10||layout>49||![990,994].includes(version)||!['fresh','matched'].includes(set))throw Error('Unknown book case');
    const order=layout-10,index=order+(set==='fresh'?40:0);
    const collection=set==='matched'?matched:fresh;
    const n=256*256*3;
    const image=collection.slice(order*n,(order+1)*n);
    if(order)for(let k=0;k<n;k++)image[k]+=collection[k];
    put('first.bin',image);
    simCase?.destroy();
    const author=original&&layout===15&&set==='matched';
    simCase=Session(index,version,author);
    firstFrame=copy(simCase.frame,'u8');
    const D=simCase.D;
    const table=D.toJs();D.destroy();
    return {image:firstFrame,pose:pose(),table,author,meta:spec.configs[index]};
  }
  function copy(proxy,type){try{return array(proxy,b=>b.slice(),type)}finally{proxy.destroy()}}
  function pose(){return copy(simCase.current(),'f32')}
  function step(){return {row:JSON.parse(simCase.advance(measure)),pose:pose()}}
  const versions=py.runPython("sys.version.split()[0]+' · NumPy '+__import__('numpy').__version__");return {versions,spec,start,step,sources,readback:()=>JSON.parse(simCase.readback())};
}
