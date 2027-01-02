import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {verify} from '../../docs/lab/four-cv/assets.js';
import {gram,fit,calibrate,cross,score,ranking,reference} from '../../docs/lab/omni/ridge.js';
const dir=process.argv[2],read=key=>readFile(join(dir,key));
const support=new Int8Array(gunzipSync(await readFile(new URL('../../docs/lab/omni/support.gz',import.meta.url))));
const labels=await read('labels.bin');
const orig=await verify(await read('pred.npz'),'f32f6cb02e469555fb4cda19c69b88f25865592fa5201853c985213e9fb05940');
if(labels.length!==400)throw Error('Expected 20 labels per episode.');
let allEpisodesPublishedCorrect=0;
for(let i=0;i<400;i++)if(ranking(reference(orig,i))[0]===labels[i])allEpisodesPublishedCorrect++;
if(allEpisodesPublishedCorrect!==256)throw Error('Published whole_hard count changed');
const training=gram(support);
const fits=Array.from({length:20},(_,i)=>fit(training,i)),scales=calibrate(fits);
const cases=[];
for(let i=0;i<Number(process.argv[3]??20);i++){
  const input=await read('query-'+i+'.f32');
  const q=new Float32Array(input.buffer,input.byteOffset,input.byteLength/4);
  const v=cross(support,q,training),scores=fits.map((f,j)=>score(v,f,scales[j]));
  const torch=reference(orig,i),delta=Math.max(...scores.map((x,j)=>Math.abs(x-torch[j])));
  if(!Number.isFinite(delta))throw Error('Nonfinite scores');
  const predicted=ranking(scores)[0],published=ranking(torch)[0],target=labels[i];
  cases.push({query:i,target,predicted,published,delta,scores,torch});
  console.error(i,target,predicted,published,delta);
}
console.log(JSON.stringify({episode:'run01',method:'whole_hard',index:'zero based',count:cases.length,
  allEpisodesPublishedCorrect,allEpisodesCount:labels.length,
  matches:cases.filter(c=>c.predicted===c.published).length,
  publishedCorrect:cases.filter(c=>c.published===c.target).length,
  correct:cases.filter(c=>c.predicted===c.target).length,
  maxAbsDelta:Math.max(...cases.map(c=>c.delta)),cases},null,2));
