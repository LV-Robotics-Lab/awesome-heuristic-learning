import {API} from './shared.js';
import {bins} from './bins.js';
import {verified} from '../../upstream.js';

export async function compiler(signal) {
  const assets={};
  await Promise.all(Object.entries(bins).map(async ([key,[size,sha]])=>{
    const r=await fetch(new URL(key+'.gz',import.meta.url),{signal});
    if(!r.ok)throw Error('Compiler unavailable: '+key);
    const gz=await r.arrayBuffer();
    const stream=new Response(gz).body.pipeThrough(new DecompressionStream('gzip'));
    const buf=gz.byteLength===size?gz:await new Response(stream).arrayBuffer();
    if(buf.byteLength!==size)throw Error('Bad compiler size');
    assets[key]=await verified(buf,sha);
  }));
  return assets;
}

// Compile the pinned G1 model in the user's browser. No controller binary is hosted.
export async function compile(assets,code,show=()=>{}){
  let log='';
  const api=new API({
    readBuffer:async k=>assets[k],
    compileStreaming:k=>WebAssembly.compile(assets[k]),
    hostWrite:s=>{log+=s}
  });
  await api.ready;
  const cc=await api.getModule('clang');
  api.memfs.addFile('body.c',code);
  await api.run(cc,'clang','-cc1','-emit-obj',...api.clangCommonArgs,'-D__thread=','-O3','-x','c','-std=gnu11','-o','body.o','body.c');
  if(log.includes('error:'))throw Error(log.substring(0,1800));
  show('ld');
  const ld=await api.getModule('lld');
  await api.run(ld,'wasm-ld','--no-threads','--no-entry','--export-dynamic','--export=malloc','--export=free','-z','stack-size=4194304','-Llib/wasm32-wasi','body.o','-lc','-o','body.wasm');
  if(log.includes('error:'))throw Error(log.substring(0,1700));
  const wasm=api.memfs.getFileContents('body.wasm').slice();
  show('done');
  return wasm;
}
