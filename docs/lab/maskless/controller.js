import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {upstream,local,repository,revision} from './manifest.js';

const decode=a=>new TextDecoder('utf-8',{fatal:true}).decode(a);
async function checked(name,digest,signal){
  const url=new URL(name+'?v='+digest.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return new Uint8Array(await verified(await r.arrayBuffer(),digest));
}
async function resources(signal){
  const code=async([path,digest])=>[path,new Uint8Array(await original({
    repo:repository,sha:revision,path,file:'maskless/'+path,digest,signal
  }))];
  return Object.fromEntries(await Promise.all([
    ...Object.entries(local).map(async([name,digest])=>[name,await checked(name,digest,signal)]),
    ...Object.entries(upstream).map(code)
  ]));
}
function convert(proxy){
  try{return proxy.toJs().map(x=>typeof x==='string'?x:x.slice())}
  finally{proxy.destroy()}
}

// The JPEG decoder in Pyodide uses IJG, while native Pillow uses libjpeg-turbo.
// Decode the unmodified file with the browser. photo() checks the SHA-256 of
// every RGB pixel against native Pillow before exposing it to track().
function reader(info,archive,stage){
  if(info.encoding!=='jpeg')return async()=>{};
  const {width,height}=info,canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  return async i=>{
    const [p,n]=info.frames[i];
    const bitmap=await createImageBitmap(new Blob([archive.subarray(p,p+n)],{type:'image/jpeg'}),{
      colorSpaceConversion:'none',imageOrientation:'none'
    });
    try{ctx.drawImage(bitmap,0,0)}finally{bitmap.close()}
    const src=ctx.getImageData(0,0,width,height).data,rgb=new Uint8Array(width*height*3);
    for(let a=0,b=0;a<src.length;a+=4){rgb[b++]=src[a];rgb[b++]=src[a+1];rgb[b++]=src[a+2]}
    stage(i,rgb);
  };
}

export async function controller(signal,validation=false){
  const [py,files]=await Promise.all([
    runtime(['numpy','pillow','scipy']),resources(signal)
  ]);
  signal.throwIfAborted();
  const inputs=JSON.parse(decode(files['inputs.json'])),cache=new Map(),sources={};
  py.FS.mkdir('/mask');
  for(const name of Object.keys(upstream)){
    py.FS.writeFile('/mask/'+name,files[name]);sources[name]=decode(files[name]);
  }
  py.FS.writeFile('/mask/inputs.json',files['inputs.json']);
  py.runPython(decode(files['bridge.py']));
  const versions=JSON.parse(py.runPython('setup()'));
  const begin=py.globals.get('begin'),resume=py.globals.get('resume');
  const stage=py.globals.get('stage');
  let read,pending;
  return {sources,versions,
    async start(clip,variant,labels){
      if(!Object.hasOwn(inputs,clip)||!['kernel','refine'].includes(variant))throw Error('Invalid run');
      const {sha256,width,height,objects,frames}=inputs[clip];
      if(!cache.has(clip))cache.set(clip,await checked(clip+'.bin',sha256,signal));
      signal.throwIfAborted();
      read=reader(inputs[clip],cache.get(clip),stage);pending=-1;
      await read(0);
      const [rgb,seed]=convert(begin(clip,variant,cache.get(clip),labels));
      return {clip,variant,rgb,seed,width,height,objects,count:frames.length};
    },
    async next(){
      if(pending>=0){await read(pending);pending=-1}
      const [meta,view,rgb,mask,full]=convert(resume(validation));
      const e=JSON.parse(meta);
      if(e.kind==='previous'&&!e.last)pending=e.frame+1;
      e.calls=e.calls.map(([path,n])=>({path:path.join(' › '),n}));
      if(rgb.length)e.rgb=rgb;
      if(view.length)e.view=view;
      if(mask.length)e.mask=mask;
      if(full.length)e.full=full;
      return e;
    },
    close(){begin.destroy();resume.destroy();stage.destroy();cache.clear()}
  };
}
