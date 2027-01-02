import {original} from '../upstream.js';
import {repo,sha,files} from './pins.js';
import {instrument} from './instrument.js';

export async function sources(signal,progress){
  const list=Object.keys(files),queue=[...list],texts={};
  async function next(){
    while(queue.length){
      const path=queue.shift();
      const bytes=await original({repo,sha,path,file:'fisheye/'+path,digest:files[path],signal,timeout:12000});
      texts[path]=new TextDecoder().decode(bytes);
      progress(Object.keys(texts).length,list.length);
    }
  }
  await Promise.all(Array.from({length:4},next));
  return Object.fromEntries(list.map(path=>[path,texts[path]]));
}

// Restrict the dynamic module graph to digest-checked files from this one revision.
export async function compile(texts,probes=true){
  const urls=new Map(),alpha=JSON.parse(texts['tracks/alpha.json']);
  const sprint=JSON.parse(texts['experiments/race1/sprint.json']);
  function resolve(path){
    if(urls.has(path))return urls.get(path);
    if(!Object.hasOwn(files,path)||!path.endsWith('.js'))throw Error('Unexpected import '+path);
    let body=texts[path];
    if(path==='learning/layout.js')body=body.replace(/^import alpha .*$/m,'const alpha='+JSON.stringify(alpha));
    if(probes)body=instrument(path,body);
    body=body.replace(/from '([^']+)'/g,(_,name)=>{
      const child=name==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:
        resolve(new URL(name,'https://example.invalid/'+path).pathname.substring(1));
      return "from '"+child+"'";
    });
    const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
    urls.set(path,url);
    return url;
  }
  try{
    const [{simulate},{layout},{pack},{geometry,motors,rotorRadius},{colors,beacon}]=await Promise.all(
      ['src/sim.js','learning/layout.js','src/vision/record.js','src/geometry.js','src/vision/camera.js'].map(x=>import(resolve(x))));
    return {simulate,layout,alpha,sprint,pack,geometry,motors,rotorRadius,colors,beacon};
  }finally{for(const url of urls.values())URL.revokeObjectURL(url)}
}

export function scenario(api,{family='alpha',number=101,speed=10,mode='vision'}){
  const standard=family==='alpha',track=standard?api.alpha:api.layout(number,family);
  const seed=standard?314159:339017*number+743;
  const rule=speed==='sprint'?api.sprint:undefined;
  const target=rule||speed==='matched'?api.sprint.speed:Number(speed);
  return {track,options:{seed,rule,speed:target,vision:mode==='blind'?'route-only':true,
    mask:mode==='mask',record:true,savePixels:true}};
}
