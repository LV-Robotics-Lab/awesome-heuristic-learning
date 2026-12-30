import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {exact,pinned,fixed} from './simulation.js';
import {entered} from '../calls.js';

const brian={
  repo:'brian-muen/2265',rev:'3887a7df8eb57c78dc201614e3feb0b73075d23f',
  path:'main.py',local:'2265-main.py',size:2265,
  sha:'1b7a4cec222f6214609ee88d492c8381392ce94ec736ce7fc99941807ad28b8e'
};
export const links={
  brian:'https://github.com/'+brian.repo+'/blob/'+brian.rev+'/main.py',
  release:'https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/compact.py'
};
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

// Never evaluate the upstream decompression wrapper. Treat the one pinned
// literal as inert data. A size bound and SHA check on both representations
// restrict execution to the manually reviewed, readable NumPy program.
export async function unpack(bytes){
  const text=decode(bytes),start=text.indexOf("'''"),end=text.lastIndexOf("'''");
  if(start<0||start+3>=end||text.length!==2067)throw Error('Unexpected literal');
  let n=3n;
  for(const c of text.slice(start+3,end)){
    const x=c.charCodeAt(0);
    if(!x||(x>127&&x<140)||x>1946)throw Error('Unexpected digit');
    n=x<128?139n*n+BigInt(x+13-Number(x>13)):19321n*n+BigInt(x);
  }
  const payload=new Uint8Array(1902);
  for(let i=payload.length-1;i>=0;i--){payload[i]=Number(n&255n);n>>=8n}
  if(n)throw Error('Oversize literal');
  const stream=new Blob([payload]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return decode(await exact(stream,4050,'6c548a9d82977cd0db75d7744a7082b9702e0a29871f1f303f99ea8c92a60cd5'));
}
async function plaintext(revision,signal){
  if(revision==='brian')return unpack(await pinned(brian,signal));
  if(revision==='release')return fixed(new URL('compact.py',import.meta.url),
    'dda25febf82a5268db50dfce63e8400ccc6c4543075b3d0483989eca0dba9c21',signal);
  throw Error('Unknown policy');
}
export async function runtime(packages=['numpy']){
  const silent=()=>{};
  const py=await loadPyodide({
    indexURL:new URL('../pybot/python/',import.meta.url).href,
    packageBaseUrl:new URL('../hlimage/wheels/',import.meta.url).href,
    stdout:silent,stderr:silent
  });
  await py.loadPackage(packages,{checkIntegrity:true,messageCallback:silent,
    errorCallback:m=>{throw Error(m)}});
  return py;
}
export async function controller(revision,signal){
  const [py,code,bridge]=await Promise.all([
    runtime(),plaintext(revision,signal),
    fixed(new URL('bridge.py',import.meta.url),
      '1de5887876320223354f7a6dad8b231ba08113e5ec83f249c5126fc78625f128',signal)
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/program.py',code);
  globalThis.jepa_enter=entered;
  py.runPython(bridge);
  const [reset,resume,expose,lighting,random]=['reset','resume','expose','lighting','random_shift']
    .map(name=>py.globals.get(name));
  return {
    code,source:links[revision],random,
    reset(meta){reset(meta.seed,meta.rng?JSON.stringify(meta.rng):'')},
    resume(){return JSON.parse(resume())},
    lighting(){return JSON.parse(lighting())},
    expose(raw){
      const frame=expose(raw),b=frame.getBuffer('u8');
      try{return b.data.slice()}finally{b.release();frame.destroy()}
    },
    dispose(){
      for(const fn of [reset,resume,expose,lighting,random])fn.destroy();
      delete globalThis.jepa_enter;
    }
  };
}
