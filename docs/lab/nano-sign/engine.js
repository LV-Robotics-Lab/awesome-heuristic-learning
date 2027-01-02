import {verified} from '../upstream.js';

const repo='saikhamhein/saikhamhein.github.io';
const commit='cca1e815a575ca38c9c008d794211ac0f78570f6';
const file='posts/experiment-07-traffic-signs/index.html';
export const link='https://github.com/'+repo+'/blob/'+commit+'/'+file;
export const pageHash='fbf4bb2e7576347eb32599374aa78e177b43f786fba5e08604fa6a0e19b7c27b';
export const wasmHash='f946106fb265dd217c5b48bfbd82f751efb195e46e8933765cc7da7d5c2991ba';
export async function download(){
  for(const url of ['https://saikhamhein.github.io/posts/experiment-07-traffic-signs/',
    'https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+file,
    'https://api.github.com/repos/'+repo+'/git/blobs/11c9e2e1bd4edbff948229a9e54932539f656367',
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+commit+'/'+file]){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12500);
    try{
      const headers=url.includes('api.github')?{Accept:'application/vnd.github.raw+json'}:{};
      const res=await fetch(url,{headers,signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(res.ok)return await verified(new Uint8Array(await res.arrayBuffer()),pageHash);
    }catch{}finally{clearTimeout(timer)}
  }
  throw Error('Nano Sign Reader · SHA-256');
}

function decode(s){
  return Uint8Array.fromBase64?.(s)??Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
export async function embedded(page){
  const text=new TextDecoder().decode(await verified(page,pageHash));
  const meta=JSON.parse(text.match(/const meta=(\[.*\]);/)[1]);
  const labels=Array.from(text.match(/const labels=\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g),m=>m[1]);
  const wasm=await verified(decode(text.match(/wasm:decode\('([^']+)'/)[1]),wasmHash);
  const packed=Array.from(text.matchAll(/<script type="application\/octet-stream">([^<]+)</g),m=>m[1]);
  const source=text.split('\n').slice(0,328).join('\n');
  const unpack=Function('"use strict";'+source.match(/function unpack\([\s\S]+?\n\}/)[0]+'; return unpack')();
  const [,,w,h,start]=meta.at(-1),pixels=new Uint8Array(start+3*w*h);
  let count=0;
  for(const part of packed){
    const stream=new Blob([decode(part)]).stream().pipeThrough(new DecompressionStream('gzip'));
    const data=new Uint8Array(await new Response(stream).arrayBuffer());
    for(let k=0;k<data.length;){
      const [,,width,height,ptr]=meta[count++],end=k+3*width*height;
      if(end>data.length)throw Error('Photo block');
      unpack(data.subarray(k,end),width,height,pixels,ptr);k=end;
    }
  }
  if(count!==1000||labels.length!==43)throw Error('GTSRB');
  return {source,meta,labels,wasm,photo(i){
    const [name,label,w,h,ptr]=meta[i];
    return {name,label,w,h,rgb:pixels.slice(ptr,ptr+w*h*3)};
  }};
}

// The immutable digest pins every instruction offset. These are additional
// stores in a second instance. No control flow, input or arithmetic is replaced.
const scratch=4*1024*1024;
function number(x,signed=false){
  const out=[];
  while(x>=(signed?64:128)){out.push((x&127)|128);x>>>=7}
  return [...out,x];
}
function probes(wasm){
  const constant=x=>[0x41,...number(x,true)];
  const copy=(dest,src,len)=>[...constant(scratch+dest),...constant(src),...constant(len),0xfc,0x0a,0,0];
  const edits=[
    [0x5dd,[...copy(0,144896,1024),...copy(1024,149696,1024)]],
    [0x223c,copy(2048,144896,640)],
    [0x225a,copy(2688,146560,864)],
    [0x2272,copy(3552,144896,192)],
    // After local.tee 28, save the address of the final biases.
    [0x2274,[...constant(scratch+3744),0x20,28,0x36,2,0]],
    // After local.tee 21, score[class] = accumulator.
    [0x2387,[...constant(scratch+3748),0x20,30,0x41,2,0x74,0x6a,0x20,21,0x36,2,0]]
  ];
  const extra=edits.reduce((n,x)=>n+x[1].length,0);
  const raw=Array.from(wasm);
  for(const [at,bytes] of edits.reverse())raw.splice(at,0,...bytes);
  // Adjust the code section length and the length of function 0.
  raw.splice(0x68,2,...number(0x235c+extra));
  raw.splice(0x64,3,...number(0xb768+extra));
  return Uint8Array.from(raw);
}
function build(bytes){
  const {memory,__heap_base,predict}=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  const ptr=Number(__heap_base);
  memory.grow(65);
  const pixels=new Uint8Array(memory.buffer);
  return {pixels,run({w,h,rgb}){
    if(w<2||h<2||w>1024||h>1024||rgb.length!==3*w*h)throw Error('RGB dimensions');
    pixels.set(rgb,ptr);return predict(ptr,w,h);
  }};
}
export function engine(wasm){
  const plain=build(wasm),trace=build(probes(wasm)),{pixels}=trace;
  const take=(k,n)=>pixels.slice(scratch+k,scratch+k+n);
  return image=>{
    const label=plain.run(image);
    if(trace.run(image)!==label)throw Error('Trace mismatch');
    const values=new Int32Array(pixels.buffer,scratch+3744,44);
    const scores=Array.from(values.slice(1)),head=values[0];
    const biases=Array.from(new Int32Array(pixels.buffer,head,43));
    const weights=pixels.slice(head+172,head+172+43*96),last=take(3552,192);
    for(let c=0;c<43;c++){
      let reconstructed=biases[c];
      for(let j=0;j<192;j++){
        const byte=weights[c*96+(j>>1)];
        reconstructed+=(((byte>>((j&1)*4))&15)-8)*last[j];
      }
      if(scores[c]!==reconstructed)throw Error('Class score '+c);
    }
    if(scores.indexOf(Math.max(...scores))!==label)throw Error('Top class');
    return {label,scores,biases,weights,planes:[take(0,1024),take(1024,1024),take(2048,640),take(2688,864),last]};
  };
}
