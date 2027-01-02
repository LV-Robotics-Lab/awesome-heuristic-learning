import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {files,bundles,seeds} from './files.js';
import {world} from './world.js';

const locate=key=>new URL(key,import.meta.url);
async function read(key,digest=bundles[key]){
  const res=await fetch(locate(key));
  if(!res.ok)throw Error('Missing '+key+' ('+res.status+')');
  const raw=await res.arrayBuffer();
  return new Uint8Array(digest?await verified(raw,digest):raw);
}
async function inflate(key,hash){
  const stream=new Blob([await read(key)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=await new Response(stream).arrayBuffer();
  return new Uint8Array(hash?await verified(raw,hash):raw);
}
async function scripts(){
  const sources={},data={};
  const local={'race.py':['race.py.txt'],'mujoco.py':['mujoco.py.txt']};
  const keys={...files,...local};
  await Promise.all(Object.entries(keys).map(async([key,[path,hash]])=>data[key]=await read(path,hash)));
  for(const [key,[path,,url]] of Object.entries(keys)){
    sources[key]={text:new TextDecoder('utf8',{fatal:true}).decode(data[key]),
      title:key,link:url||locate(path).href,archive:!url};
  }
  return {sources,data};
}
export async function init(){
  const [py,{sources,data},wasm,xml,json,pack,shell]=await Promise.all([runtime(),scripts(),
    inflate('../vendor/mj41/mujoco.bin',bundles.engine),read('track.xml'),read('track.json'),inflate('athlete.bin'),inflate('shell.bin')]);
  const sim=await world(JSON.parse(new TextDecoder().decode(json)),wasm,xml,pack,shell);
  py.registerJsModule('olympic_dynamics',sim.api);
  py.FS.mkdir('/race');
  for(const [key,bytes] of Object.entries(data)){
    if(!key.endsWith('.py'))continue;
    const path='/race/'+key;
    py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    py.FS.writeFile(path,bytes);
  }
  py.runPython("import sys; sys.path.insert(0,'/race'); from race import Runner");
  const runner=py.globals.get('Runner');
  const lanes=[];
  function start(seed){
    if(!seeds.includes(seed))throw Error('Unknown sprint start');
    for(const r of lanes)r.destroy();
    lanes.length=0;
    return [0,1].map(i=>{
      const r=runner(i,seed);lanes.push(r);
      return {pose:sim.pose(i),status:JSON.parse(r.initial())};
    });
  }
  function step(i,audit=false){
    const row=JSON.parse(lanes[i].advance(audit));
    return {...row,pose:sim.pose(i)};
  }
  return {sources,scene:sim.scene,start,step};
}
