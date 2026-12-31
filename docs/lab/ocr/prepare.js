import {files,project,commit,space} from './pins.js';

const roots={runtime:'../pybot/python/',wheel:'../hlimage/wheels/',local:'./'};
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
function locations(name,group){
  if(group==='space')return ['https://huggingface.co/spaces/Yesianrohn/ocr-without-neural-nets/resolve/'+space+'/examples/'+name];
  if(group!=='remote')return [new URL(roots[group]+name,import.meta.url)];
  return ['https://raw.githubusercontent.com/'+project+'/'+commit+'/'+name,
    'https://huggingface.co/spaces/Yesianrohn/ocr-without-neural-nets/resolve/'+space+'/'+name,
    'https://cdn.jsdelivr.net/gh/'+project+'@'+commit+'/'+name];
}

// Size and hash are fixed in the gallery. Never execute a replacement supplied
// by a mirror or an error document. A bad digest stops the entire load.
async function resource(name,signal,progress){
  const [group,n,digest]=files[name];
  for(const url of locations(name,group)){
    signal.throwIfAborted();
    const ctrl=new AbortController(),cancel=()=>ctrl.abort();
    signal.addEventListener('abort',cancel,{once:true});
    let timeout;
    const restart=()=>{clearTimeout(timeout);timeout=setTimeout(cancel,24000)};
    restart();
    let bytes;
    try{
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!r.ok||!r.body)continue;
      const reader=r.body.getReader();
      bytes=new Uint8Array(n);
      let i=0;
      for(;;){
        const part=await reader.read();
        if(part.done)break;
        if(i+part.value.byteLength>n){ctrl.abort();break}
        bytes.set(part.value,i);i+=part.value.byteLength;restart();progress(i);
      }
      if(i!==n||ctrl.signal.aborted)throw new RangeError('size');
    }catch(e){
      signal.throwIfAborted();
      if(e instanceof RangeError)throw new Error('Size mismatch · '+name);
      progress(0);continue;
    }finally{
      clearTimeout(timeout);signal.removeEventListener('abort',cancel);
    }
    if(hex(await crypto.subtle.digest('SHA-256',bytes))!==digest)
      throw new Error('SHA-256 mismatch · '+name);
    return bytes.buffer;
  }
  if(group==='space')return null;
  throw new Error('Download failed · '+name);
}

async function assets(signal,progress){
  const order=Object.keys(files).sort((a,b)=>files[b][1]-files[a][1]);
  const total=order.reduce((n,key)=>n+files[key][1],0),sizes={};
  const pack=Object.create(null);
  async function collect(){
    while(order.length){
      const name=order.shift();
      const item=await resource(name,signal,n=>{
        sizes[name]=n;
        progress(Object.values(sizes).reduce((x,y)=>x+y,0),total);
      });
      if(item)pack[name]=item;
    }
  }
  await Promise.all([collect(),collect(),collect()]);
  return pack;
}

// The worker inherits a network-denying CSP from its opaque-origin creator.
// Only a private port crosses the boundary. Neither URLs nor user files are
// interpolated in the frame source. The initial transfer contains no user data.
function isolate(pack,signal,receive,portable){
  const {port1,port2}=new MessageChannel();
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.hidden=true;frame.setAttribute('aria-hidden','true');
  frame.referrerPolicy='no-referrer';
  const nonce=hex(crypto.getRandomValues(new Uint8Array(24)));
  const csp="default-src 'none'; connect-src 'none'; worker-src blob:; script-src 'nonce-"+nonce+
    "' blob: 'wasm-unsafe-eval'; frame-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
  frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
    '<script nonce="'+nonce+'">'+
    'addEventListener("message",e=>{'+
    'if(e.source!==parent||e.ports.length!==1)return;'+
    'const w=new Worker(URL.createObjectURL(new Blob([e.data.files["kernel.js"]],{type:"text/javascript"})),{name:"isolated-ocr"});'+
    'w.onerror=()=>parent.postMessage("ocr-error","*");'+
    'w.postMessage(e.data,[e.ports[0],...Object.values(e.data.files)]);'+
    '},{once:true});</script>';
  addEventListener('message',event=>{
    if(event.source===frame.contentWindow&&event.data==='ocr-error')receive({type:'bad-boot'});
  },{signal});
  frame.addEventListener('load',()=>{
    frame.contentWindow.postMessage({files:pack,portable},'*',[port2,...Object.values(pack)]);
  },{once:true,signal});
  port1.onmessage=event=>receive(event.data);
  signal.addEventListener('abort',()=>{
    port1.postMessage({type:'close'});port1.close();frame.remove();
  },{once:true});
  document.body.append(frame);
  return port1;
}

export async function prepare(signal,progress,receive,portable=false){
  if(!globalThis.crypto?.subtle)throw new Error('SHA-256 requires a secure context');
  const pack=await assets(signal,progress);
  signal.throwIfAborted();
  const source=Object.fromEntries(Object.entries(pack)
    .filter(([k])=>k.endsWith('.py')&&files[k][0]==='remote')
    .map(([k,v])=>[k,decode(v).replace(/\r\n/g,'\n')]));
  return {source,port:isolate(pack,signal,receive,portable)};
}
