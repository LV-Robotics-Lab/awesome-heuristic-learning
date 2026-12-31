// Read only the selected original pair. Neither classifier nor the embedded
// parameter string ships with this page. Only the reviewed hashes are accepted.
export const revision='c6a3ec94f44e7300cf6e84458b38134c23f9b195';
export const tree='https://github.com/catethos/ftlc-mnist/blob/'+revision+'/outputs/TinyMNIST/';
export const raw='https://raw.githubusercontent.com/catethos/ftlc-mnist/'+revision+'/outputs/TinyMNIST/';
export const variants={
  stroke:{
    file:'classifier',size:992,packed:384,length:23315,
    c:'b7583284dda069aede9f3d5043571b18f16a162e7903d700817e11e3d2d7ed9c',
    wasm:'b4fbd6605643518789dab484c714865fbab4c04055dfe7ab06a013f251049c22'
  },
  jointspin:{
    file:'jointspin',size:975,packed:278,length:23394,
    c:'aaadbe957e9288829e6c62b150148ac78bb26e371d95f36bce25935e2655aa5f',
    wasm:'7a33bc7ac129fedb545ddbd4f4148e2537a96e39dfc6d776dbb1cc2d16ce2cd4'
  }
};
export async function exact(bytes,size,sha){
  if(bytes.byteLength!==size)throw Error('Unexpected length');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join('');
  if(hash!==sha)throw Error('Unverified artifact');
  return bytes;
}
async function artifact(path,size,digest,signal){
  const r=await fetch(raw+path,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('HTTP '+r.status);
  const reader=r.body.getReader(),bytes=new Uint8Array(size);
  let at=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(at+value.length>size)throw Error('Unexpected length');
      bytes.set(value,at);at+=value.length;
    }
  }finally{if(at!==size)await reader.cancel();reader.releaseLock()}
  if(at!==size)throw Error('Incomplete artifact');
  return exact(bytes,size,digest);
}
export async function obtain(id,signal){
  if(!Object.hasOwn(variants,id))throw Error('Unknown model');
  const m=variants[id];
  const ctrl=new AbortController(),cancel=()=>ctrl.abort(),timer=setTimeout(cancel,25000);
  signal?.throwIfAborted();
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    const [c,wasm]=await Promise.all([
      artifact(id+'/classifier.c',m.size,m.c,ctrl.signal),
      artifact('web/'+m.file+'.wasm',m.length,m.wasm,ctrl.signal)
    ]);
    return {id,text:new TextDecoder('utf-8',{fatal:true}).decode(c),wasm};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);ctrl.abort()}
}
