// Runs in an opaque-origin worker. Only verified bytes are received.
// No calls to the browser's network fetch are made, even during Python boot.
const string=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const base='https://ocr.invalid/offline/';
const restrict=(name,value=undefined)=>Object.defineProperty(globalThis,name,
  {value,writable:false,configurable:false});
function memoryOnly(files){
  const map=new Map();
  for(const [name,bytes] of Object.entries(files))if(/\.(wasm|zip|whl)$/.test(name)){
    map.set(base+name,bytes);delete files[name];
  }
  restrict('fetch',async key=>{
    const url=String(key);
    if(!map.has(url))throw Error('Offline runtime');
    return new Response(map.get(url),{headers:{'Content-Type':url.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});
  });
  for(const k of ['XMLHttpRequest','WebSocket','EventSource','WebTransport','Worker',
      'SharedWorker','BroadcastChannel','importScripts','RTCPeerConnection'])restrict(k);
  return ()=>map.clear();
}

async function moduleFrom(bytes){
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));
  try{return await import(url)}
  finally{URL.revokeObjectURL(url)}
}

async function initialize(files,stop,portable){
  const suspending=!portable&&typeof WebAssembly.Suspending==="function"&&typeof WebAssembly.promising==="function";
  const emptied=memoryOnly(files);
  const {loadPyodide}=await moduleFrom(files['pyodide.mjs']);
  const {default:createPyodideModule}=await moduleFrom(files['pyodide.asm.mjs']);
  const mute=()=>{};
  const py=await loadPyodide({createPyodideModule,indexURL:base,packageBaseUrl:base,
    lockFileContents:JSON.parse(string(files['pyodide-lock.json'])),
    stdout:mute,stderr:mute,jsglobals:Object.freeze({stop,suspending})});
  await py.loadPackage(['numpy','pillow','opencv-python'],{
    checkIntegrity:true,messageCallback:mute,errorCallback:()=>{throw Error('Wheels')}
  });
  emptied();
  py.FS.mkdir('/reader');
  for(const [k,v] of Object.entries(files)){
    if(k.endsWith('.npz')||k.endsWith('.png')||(k.endsWith('.py')&&k!=='observe.py'))
      py.FS.writeFile('/reader/'+k,new Uint8Array(v));
  }
  const info=JSON.parse(py.runPython(string(files['observe.py'])));
  for(const name of Object.keys(files))delete files[name];
  const start=py.globals.get(suspending?'process_image':'process_async');
  const inspect=py.globals.get('inspect_weight');
  return {info,start,inspect,py};
}

self.onmessage=async function({data:{files,portable},ports:[port]}){
  self.onmessage=null;
  port.postMessage({type:"worker-start"});
  let engine,active=0,request=0,waiting=null,fast=false,queue=Promise.resolve(),batch=[];
  const send=data=>port.postMessage(data);
  const flush=()=>{
    if(batch.length&&active===request)send({type:'events',id:active,rows:batch});
    batch=[];
  };
  const stop=async text=>{
    if(active!==request)return false;
    batch.push(JSON.parse(text));
    if(batch.at(-1).tag==='done'||batch.at(-1).tag==='detected')return true;
    if(fast){
      if(batch.length>=20){flush();await new Promise(resolve=>setTimeout(resolve,0))}
      return active===request;
    }
    flush();
    return new Promise(resolve=>{waiting=resolve});
  };
  try{engine=await initialize(files,stop,portable)}
  catch(e){send({type:'bad-boot',message:String(e).slice(0,520)});return}
  const {py,start,info,inspect}=engine;
  function release(ok){
    if(waiting){const fn=waiting;waiting=null;fn(ok)}
  }
  async function execute({id,language,sample,mode,buffer}){
    if(id!==request)return;
    active=id;fast=false;batch=[];
    const user=buffer instanceof ArrayBuffer;
    if(user)py.FS.writeFile('/input',new Uint8Array(buffer));
    try{
      const args=[user?"local":sample||"demo.png",language,mode||"page"];
      const result=await (info.mode==='frames'?start.callPromising(...args):start(...args));
      flush();
      if(active===request)send({id,type:'done',data:JSON.parse(result)});
    }catch(e){
      if(active===request)send({id,type:'invalid',reason:user?'input':String(e).slice(-1350)});
    }finally{
      if(user)py.FS.unlink('/input');
      batch=[];waiting=null;
    }
  }
  port.onmessage=({data:m})=>{
    if(m.type==='close'){release(false);close();return}
    if(m.type==='run'){
      request=m.id;release(false);
      queue=queue.then(()=>execute(m));
    }else if(m.type==='inspect'){
      try{send({type:'weights',data:JSON.parse(inspect(m.bank,m.i,m.j,m.kind))})}
      catch{send({type:'weights',data:null})}
    }else if(m.id===request&&m.id===active){
      if(m.type==='finish')fast=true;
      if(m.type==='next'||m.type==='finish')release(true);
    }
  };
  send({type:'ready',info});
};
