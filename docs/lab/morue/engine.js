// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
// Morue runs in the local worker. Each request receives a clean transposition
// table. Only pre-set positions and moves returned by the engine reach here.
const sha='b5f4413b5eec962b7811ddbf5c533589c4aa580c951259b9bfafce2d9d4af920';
export async function start(bytes){
  if(!bytes){
    const r=await fetch(new URL('./engine.wasm?v='+sha.slice(0,10),import.meta.url));
    if(!r.ok)throw Error('Morue · '+r.status);
    bytes=await r.arrayBuffer();
  }
  if(globalThis.crypto?.subtle){
    const check=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if([...check].map(x=>x.toString(16).padStart(2,'0')).join('')!==sha)throw Error('Morue · checksum');
  }
  const {instance:{exports:x}}=await WebAssembly.instantiate(bytes);
  const enc=new TextEncoder(),dec=new TextDecoder();
  return (fen,model,depth,detail=true)=>{
    const b=enc.encode(fen);
    if(b.length>156||!Number.isInteger(model)||model<0||model>2||
      !Number.isInteger(depth)||depth<0||depth>5)throw Error('Morue · input');
    new Uint8Array(x.memory.buffer,x.request(),b.length).set(b);
    const n=x.search(b.length,model,depth,detail?1:0);
    const result=JSON.parse(dec.decode(new Uint8Array(x.memory.buffer,x.response(),n)));
    if(!result)throw Error('Morue · position');
    return result;
  };
}
