// Build the reusable support bank and a local-only cache of query descriptors.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {verify} from '../../docs/lab/four-cv/assets.js';
const root=process.argv[2], here=new URL('../../docs/lab/omni/',import.meta.url);
const read=name=>readFile(join(root,name));
const {instance:{exports:w}}=await WebAssembly.instantiate(await readFile(new URL('omni.wasm',here)));
w._initialize();
const bytes=new Uint8Array(w.memory.buffer),D=163840;
const dictionary=await verify(await read('dictionary.npz'),'24d694146f4ee1cc6ce40b5a84f4b59245b3c81e01ece23f9838f415e13e5dc0');
bytes.set(dictionary,w.buffer(0));w.init();
function encode(i){
  w.view(i);
  for(let branch=0;branch<2;branch++){
    for(let mirror=0;mirror<2;mirror++){
      w.begin(branch);
      for(let k=0;k<13;k++){w.gradient(k,mirror);w.describe();w.assign()}
      w.fisher(mirror);
    }
    w.pair();
  }
}
function round(x){
  const f=Math.floor(x);
  return x-f===.5?f+(f&1):Math.round(x);
}
const scale=Math.fround(5.5*Math.sqrt(D)),q6=x=>Math.min(31,Math.max(-31,round(Math.fround(x*scale))));
async function build(){
  const data=await read('support.bin'),out=new Int8Array(D*20);
  const current=new Float32Array(w.memory.buffer,w.supportVector(),D),first=new Float32Array(D);
  const frame=384*384*2;
  for(let i=0;i<20;i++){
    bytes.set(data.subarray(i*frame,(i+1)*frame),w.supportViews());
    encode(0);first.set(current);encode(1);
    let norm=0;
    for(let j=0;j<D;j++){
      first[j]=Math.fround(q6(first[j])/scale)+Math.fround(current[j]*Math.fround(.85));
      norm+=first[j]*first[j];
    }
    norm=Math.fround(Math.sqrt(norm));
    for(let j=0;j<D;j++)out[i*D+j]=q6(Math.fround(first[j]/norm));
    console.log('support',i);
  }
  await writeFile(new URL('support.gz',here),gzipSync(out,{level:9}));
}
async function queries(){
  const data=await read('queries.bin');
  for(let i=0;i<20;i++){
    bytes.set(data.subarray(i*11025,(i+1)*11025),w.buffer(2));
    w.makeViews();
    for(let v=0;v<10;v++){encode(v);w.accumulate()}
    const q=new Float32Array(w.memory.buffer,w.queryVector(),D);
    await writeFile(join(root,'query-'+i+'.f32'),q);
    console.log('query',i);
  }
}
await build();
if(process.argv[3]!=='--support-only')await queries();
