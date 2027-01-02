import {verified} from '../upstream.js';

export const modelHash='2578fe1cebe671a2bfb23b1b63ef5eb7ced120b510a81082215a4916015190b4';
const wasmHash='7198dc44cd92e4b40534ba35a0105f0ce18bc2f49bfaa7512f2c1a7bc3b3e7a7';

// The pinned compiler reuses row and part storage for bins and z. A second
// instance saves those two arrays in unused memory before either is reused.
// Every other value, including the prediction, comes from the untouched build.
function observer(wasm){
  // i32.const 1024 + (local 4 * 448) <- 448 bytes at stack base + 48
  const row=[0x41,0x80,0x08,0x20,4,0x41,0xc0,3,0x6c,0x6a,
    0x20,2,0x41,48,0x6a,0x41,0xc0,3,0xfc,10,0,0];
  // i32.const 6400 <- 1792 bytes at stack base + 816
  const part=[0x41,0x80,0x32,0x20,2,0x41,0xb0,6,0x6a,0x41,0x80,14,0xfc,10,0,0];
  const out=new Uint8Array(wasm.length+row.length+part.length);
  out.set(wasm.subarray(0,0x21c));out.set(row,0x21c);
  out.set(wasm.subarray(0x21c,0x3d5),0x21c+row.length);out.set(part,0x3d5+row.length);
  out.set(wasm.subarray(0x3d5),0x3d5+row.length+part.length);
  for(const i of [0x64,0x7c]){
    const n=(wasm[i]&127)+(wasm[i+1]<<7)+row.length+part.length;
    out[i]=(n&127)|128;out[i+1]=n>>7;
  }
  return out;
}

export async function classifier(wasm){
  await verified(wasm,wasmHash);
  const create=async bytes=>(await WebAssembly.instantiate(bytes)).instance.exports;
  const main=await create(wasm),extra=await create(observer(wasm));
  const buf=main.memory.buffer,other=extra.memory.buffer;
  const packed=new Uint8Array(buf,65536,5576).slice();
  await verified(packed,modelHash);
  const entering=m=>new Uint8Array(m.memory.buffer,m.image.value,784);
  const base=entering(main),shadow=entering(extra);
  const scores=new Int32Array(buf,62928,10),bins=new Int32Array(buf,62976,192),z=new Int16Array(buf,63744,352);
  const row=new Int32Array(other,1024,12*14*8),part=new Int32Array(other,6400,14*4*8);
  function predict(image){
    if(image.length!==784)throw Error('Expected a 28 × 28 image');
    base.set(image);return main.shrink_160_int();
  }
  function inspect(image){
    const result=predict(image);
    shadow.set(image);
    if(extra.shrink_160_int()!==result)throw Error('Trace result mismatch');
    return {result,row:row.slice(),part:part.slice(),bins:bins.slice(),z:z.slice(),scores:scores.slice()};
  }
  return {predict,inspect,packed};
}

export function unpack(bytes){
  const data=bytes.buffer;
  return {bias:new Int32Array(data,0,10),weight:new Int8Array(data,40,3168),
    index:new Uint8Array(data,3208,320),root:new Uint8Array(data,3528,2048)};
}
