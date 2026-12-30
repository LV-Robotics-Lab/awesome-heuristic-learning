import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {read,program} from './bytes.js';

const url=path=>new URL(path,import.meta.url).href;
const emit=(type,fields={})=>postMessage({type,...fields});
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
let wake,paused=false,ready,ask,canPause=false,executing=false;
const focus=new Set([159,162,172,178,180,183,185,186,187,188,189,190,191,192,193,195,200]);
self.on_line=(value,prior)=>{
  const event=JSON.parse(value),line=event[0];
  emit('event',{event,paused,prior:JSON.parse(prior)});
  if(paused)return new Promise(done=>{wake=done});
  if(line>207)return sleep(840);
  if(focus.has(line))return sleep(190);
};
function release(){
  if(wake){const next=wake;wake=undefined;next()}
}
async function code(){
  const manifest=await (await read(url('./source.json'))).json();
  const paths=Object.keys(manifest.files),files=new Map(),total=paths.length;
  async function download(){
    while(paths.length){
      const path=paths.shift();
      files.set(path,await program(manifest,path));
      emit('source',{n:files.size,total});
    }
  }
  await Promise.all([download(),download(),download()]);
  return files;
}
// Let the host distinguish a slow first download from a stuck classifier.
// Resource timing observes the unmodified, integrity-checked Pyodide fetches.
function watchPackages(){
  if(!self.PerformanceObserver)return;
  const done=new Set(),prefix=url('./wheels/');
  const observer=new PerformanceObserver(list=>{
    for(const {name} of list.getEntries())if(name.startsWith(prefix))done.add(name);
    if(done.size)emit('progress',{n:done.size,total:13});
  });
  observer.observe({entryTypes:['resource']});
  return observer;
}
async function boot(){
  const pyRoot=url('../pybot/python/');
  const [python,source,monitor,hsv,pyramid]=await Promise.all([
    loadPyodide({indexURL:pyRoot,packageBaseUrl:url('./wheels/'),
      lockFileContents:read(pyRoot+'pyodide-lock.json').then(r=>r.json()).then(lock=>{
        // NetworkX drawing is optional. No graph plotting in this classifier.
        const nx=lock.packages.networkx;
        nx.depends=nx.depends.filter(pkg=>pkg!=='matplotlib');
        return lock;
      }),
      stdout:()=>{},stderr:()=>{}
    }).then(async py=>{
      emit('packages');
      const timer=watchPackages();
      try{
        await py.loadPackage(['scikit-image','opencv-python'],{checkIntegrity:true,messageCallback:()=>{},
          errorCallback:message=>{throw Error(message)}});
      }finally{timer?.disconnect()}
      emit('installed');
      return py;
    }),code(),read(url('./observe.py?v=paths')).then(r=>r.text()),read(url('./hsv.py')).then(r=>r.text()),
    read(url('./pyramid.py')).then(r=>r.text())
  ]);
  emit('importing');
  for(const [path,data] of source){
    const file='/home/pyodide/'+path;
    python.FS.mkdirTree(file.slice(0,file.lastIndexOf('/')));
    python.FS.writeFile(file,data);
  }
  python.FS.writeFile('/home/pyodide/hsv.py',hsv);
  python.FS.writeFile('/home/pyodide/pyramid.py',pyramid);
  const versions=JSON.parse(python.runPython(monitor));
  ask=python.globals.get('run');
  canPause=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&typeof ask.callPromising==='function';
  emit('ready',{versions,canPause});
}
// Decode each JPEG once. The Pyodide wheel's built-in JPEG decoder produced
// different pixels from the native OpenCV build used in the reference run.
async function decode(jpeg){
  const bitmap=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}),
    {colorSpaceConversion:'none',premultiplyAlpha:'none'});
  if(bitmap.width!==64||bitmap.height!==64){bitmap.close();throw Error('Expected 64 × 64')}
  const canvas=new OffscreenCanvas(64,64),ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0);bitmap.close();
  const rgba=ctx.getImageData(0,0,64,64).data;
  const rgb=new Uint8Array(64*64*3);
  for(let i=0;i<4096;i++)rgb.set(rgba.subarray(i*4,i*4+3),i*3);
  return rgb;
}
async function fingerprint(image){
  const digest=await crypto.subtle.digest('SHA-256',image);
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
self.onmessage=async ({data})=>{
  try{
    if(data.type==='pause'){paused=true;return}
    if(data.type==='step'||data.type==='resume'){paused=data.type==='step';release();return}
    if(data.type!=='predict'||executing)return;
    executing=true;paused=!!data.paused;
    await (ready??=boot());
    if(!canPause)paused=false;
    const image=data.raw?data.image:await decode(data.image);
    const rgb=await fingerprint(image);
    if(data.rgb&&rgb!==data.rgb)throw Error('RGB pixels differ');
    const result=canPause&&!data.fast
      ?await ask.callPromising(image,true)
      :ask(image,false);
    emit('result',{...JSON.parse(result),rgb});
  }catch(error){
    emit('error',{message:String(error?.message||error).slice(-740)});
  }finally{
    if(data.type==='predict')executing=false;
  }
};
