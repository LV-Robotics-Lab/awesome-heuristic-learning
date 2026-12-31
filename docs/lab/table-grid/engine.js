import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {assets,repo,sha,crops} from './manifest.js';
const bridgeHash='7d62b086e02c93b0da1add90ae8603d41d7e3b714701b7dbc42d52bac01f1a77';

export async function sources(signal){
  const get=async([path,digest])=>[path,new Uint8Array(await original({
    repo,sha,path,file:'table-grid/'+path,digest,signal
  }))];
  return Object.fromEntries(await Promise.all(Object.entries(assets).map(get)));
}
async function bridge(signal){
  const url=new URL('bridge.py?v='+bridgeHash.slice(0,12),import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Adapter HTTP '+response.status);
  return verified(await response.arrayBuffer(),bridgeHash);
}
function unpack(proxy){
  try{
    return proxy.toJs().map(item=>typeof item==='object'?item.slice():item);
  }finally{proxy.destroy()}
}
export async function init(signal){
  const [py,data,adapter]=await Promise.all([runtime(['numpy','pillow']),sources(signal),bridge(signal)]);
  signal.throwIfAborted();
  const text=new TextDecoder('utf-8',{fatal:true}),programs={},images={};
  py.FS.mkdir('/grid');
  for(const key of ['hl1k','hl16k']){
    const bytes=data['table_extract_hl/'+key+'.py'];
    py.FS.writeFile('/grid/'+key+'.py',bytes);
    programs[key]=text.decode(bytes);
  }
  py.runPython(text.decode(adapter));
  const versions=JSON.parse(py.runPython('setup()'));
  const [decode,begin,resume]=['decode','begin','resume'].map(name=>py.globals.get(name));
  function image(key,blob){
    const [width,height,pixels,digest]=unpack(decode(key,blob));
    if(pixels.length!==width*height)throw Error('Image dimensions disagree');
    return {width,height,pixels,digest};
  }
  for(const key of ['observations','ferry'])images[key]=image(key,data['examples/'+key+'.png']);
  async function* run({sample,model,blob}){
    if(!['hl1k','hl16k'].includes(model)||(!['observations','ferry','upload'].includes(sample)&&!Object.hasOwn(crops,sample)))
      throw Error('Unknown grid predictor or input');
    let input;
    if(sample==='upload'){
      if(!(blob instanceof Uint8Array)||!blob.length||blob.length>4194304)throw Error('4 MiB');
      input=image(sample,blob);
    }
    if(Object.hasOwn(crops,sample)){
      const path='demo/cases/'+sample+'/input.png';
      if(!images[sample]){
        const bytes=new Uint8Array(await original({repo,sha,path,file:'table-grid/'+path,digest:crops[sample],signal}));
        images[sample]=image(sample,bytes);
      }
      input=images[sample];
    }
    begin(model,sample);
    for(;;){
      const [row,pixels]=unpack(resume());
      const e=JSON.parse(row);
      e.calls=e.calls.map(([path,n])=>({path,n}));
      if(input){e.input=input;input=null}
      if(pixels.length)e.pixels=pixels;
      yield e;
      if(e.last)return;
    }
  }
  return {info:{programs,versions,images},run};
}
