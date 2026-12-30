import {readFile,writeFile,appendFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const nativeFetch=globalThis.fetch;
globalThis.fetch=async (url,opt)=>{
  if(url instanceof URL && url.protocol==='file:' && url.pathname.endsWith('/photo.wasm'))return new Response(await readFile(url));
  return nativeFetch(url,opt);
};
const {rectangle,digest}=await import('../../docs/lab/imagenet/image.js');
const {load,run}=await import('../../docs/lab/imagenet/engine.js');
const [inputDir,weightFile,output,indices]=process.argv.slice(2);
assert.ok(inputDir&&weightFile&&output,'Usage: node tools/imagenet/node-check.mjs INPUT_DIR DATA_PT OUTPUT_CSV [photo_numbers]');
const weights=await readFile(weightFile);
const net=await load(()=>{},weights.buffer.slice(weights.byteOffset,weights.byteOffset+weights.byteLength));
const rows=JSON.parse(await readFile(inputDir+'/manifest.json','utf8'));

await writeFile(output,'filename,label,before,after,top1,top5,authorTop1,sameFiveOrder,ms\n');
let n=0,n1=0,n5=0,agree=0,ordered=0;
const pick=indices?new Set(indices.split(',').map(Number)):null;
for(let i=0;i<rows.length;i++){
  if(pick&&!pick.has(i+1))continue;
  const r=rows[i],rgb=await readFile(inputDir+'/'+String(i+1).padStart(3,'0')+'.rgb');
  const img=rectangle(rgb,Number(r.width),Number(r.height));
  assert.equal(await digest(img.data),r.crop_sha256,r.filename+' crop');
  let before,after;
  const t=performance.now();
  for(const ev of run(net,img,false)){
    if(ev.pre)before=ev.pre.map(x=>x.id);
    if(ev.final)after=ev.final.map(x=>x.id);
  }
  assert.equal(after.length,5);
  const dt=Math.round(performance.now()-t);
  let label=+r.true_class;
  let good=Number(after[0]===label),five=Number(after.includes(label)),same=Number(after[0]===+r.published.split(' ')[0]),all=Number(after.join(' ')===r.published);
  n++;n1+=good;n5+=five;agree+=same;ordered+=all;
  const s=[r.filename,label,before.join(' '),after.join(' '),good,five,same,all,dt].join(',');
  await appendFile(output,s+'\n');
  console.log('photo',i+1,'class',label,'prediction',after[0], 'elapsed ms',dt,'totals',n,n1,n5,agree,ordered);
}
console.log({n,n1,n5,agree,ordered});
