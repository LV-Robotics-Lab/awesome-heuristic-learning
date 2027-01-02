import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deepStrictEqual as same} from 'node:assert';
import {download,embedded,engine,link,pageHash,wasmHash} from '../../docs/lab/nano-sign/engine.js';

const data=await embedded(process.argv[2]&&process.argv[2]!=="--write"?await readFile(process.argv[2]):await download());
const classify=engine(data.wasm);
const {memory,__heap_base,predict}=new WebAssembly.Instance(new WebAssembly.Module(data.wasm)).exports;
const base=Number(__heap_base);
const [,,width,height,start]=data.meta.at(-1);
memory.grow(Math.ceil((start+3*width*height)/65536));
const bytes=new Uint8Array(memory.buffer);
for(const [i,[,,,,offset]] of data.meta.entries())bytes.set(data.photo(i).rgb,base+offset);
const labels=[],scores=createHash('sha256'),planes=createHash('sha256'),wrong=[];
for(const [index,[photo,truth,w,h,offset]] of data.meta.entries()){
  // Preserve the original demo's contiguous photo buffer and pointer offsets.
  const original=predict(base+offset,w,h);
  const out=classify(data.photo(index)); // includes all 43 independent score assertions
  same(out.label,original);
  labels.push(original);
  if(out.label!==truth)wrong.push({index,photo,truth,prediction:original});
  const buffer=Buffer.alloc(43*4);
  out.scores.forEach((score,i)=>buffer.writeInt32LE(score,i*4));
  scores.update(buffer);
  for(const field of out.planes)planes.update(field);
}
const report={source:link,pageHash,wasmHash,wasmBytes:data.wasm.length,
  population:'GTSRB photos embedded in the author’s interactive release',
  classes:new Set(data.meta.map(m=>m[1])).size,count:labels.length,correct:labels.length-wrong.length,
  matchedOriginal:labels.length,reconstructedScores:labels.length*43,
  labelsSHA256:createHash('sha256').update(Uint8Array.from(labels)).digest('hex'),
  scoresI32LESHA256:scores.digest('hex'),planesU8SHA256:planes.digest('hex'),wrong};
if(process.argv.includes('--write'))console.log(JSON.stringify(report,null,2));
else{
  same(report,JSON.parse(await readFile(new URL('./verified.json',import.meta.url))));
  console.log('Verified',report.correct,'of',report.count,'correct,',report.reconstructedScores,'class scores');
}
