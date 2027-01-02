import {imagePath,project,revision,rows} from './catalog.js';

const url=name=>new URL(name,import.meta.url).href;
async function request(path){
  const r=await fetch(url(path));
  if(!r.ok)throw Error(path+' · HTTP '+r.status);
  return r;
}
let py, hashes, recognize, queue=[];
async function asset(path){
  const data=await (await request('original/'+path)).arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',data);
  const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==hashes[path])throw Error('Asset mismatch · '+path);
  return new Uint8Array(data);
}
async function boot(){
  hashes=await (await request('hashes.json')).json();
  const names=['latex_ocr.py','segment.py','glyph.py','bank.py','parse.py','math.npz'];
  const [runtime,assets,observer]=await Promise.all([
    import('../pybot/python/pyodide.mjs').then(({loadPyodide})=>loadPyodide({
      indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}
    })).then(async runtime=>{
      await runtime.loadPackage(['numpy','pillow','opencv-python'],{checkIntegrity:true,
        messageCallback(){},errorCallback:m=>{throw Error(m)}});
      return runtime;
    }),
    Promise.all(names.map(asset)),request('observe.py').then(r=>r.text())
  ]);
  py=runtime;
  const files={};
  py.FS.mkdir('/formula');
  names.forEach((path,i)=>{
    py.FS.writeFile('/formula/'+path,assets[i]);
    if(path.endsWith('.py'))files[path]={text:new TextDecoder().decode(assets[i]),link:project+'/blob/'+revision+'/'+path};
  });
  py.runPython("import sys;sys.path.insert(0,'/formula')");
  recognize=py.runPython(observer+'\nrecognize');
  postMessage({type:'ready',info:{files}});
}
function checkpoint(e,i,all){
  const pos=rows.findIndex(([module,line])=>module+'.py'===e.source&&line===e.line)+1;
  if(!pos)throw Error('Unknown location '+e.source+' '+e.line);
  const last=i===all.length-1;
  return {...e,pos,cycle:1,cycleEnd:last,last,owner:e.stack[0],calls:[{path:e.stack.join(' › '),n:1}]};
}
let session=0;
self.onmessage=async({data:{type,payload,seq,count}})=>{
  try{
    if(type==='boot'){await boot();return}
    if(type==='start'){
      session=seq;
      const png=payload.png||await asset(imagePath(payload.key));
      if(session!==seq)return;
      py.FS.writeFile('/tmp/input.png',png);
      try{queue=JSON.parse(recognize('/tmp/input.png')).map(checkpoint)}
      finally{py.FS.unlink('/tmp/input.png')}
    }
    if(seq===session)postMessage({type:'batch',seq,batch:queue.splice(0,count)});
  }catch(error){
    if(type==='boot'||session===seq)postMessage({type:'error',seq,why:String(error)});
  }
};
