// Isolated solver check. Feed the native targets to the WASM physics only.
// The site never imports this script or numerical files. Events here belong
// to forced motion and are not successes or failures of any controller.
import {createWorld} from '../../docs/lab/pixel/engine.js';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('environment.mjs reference-directory output-directory');
const {pin,starts}=JSON.parse(await readFile(join(src,'anchors.json')));
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=await readFile(new URL('../../docs/lab/push-golf/world.wasm',import.meta.url));
assert.equal(hash(bytes),'621053a56eaf942b0a24e75237188b5b752d41f5aa7b3c92e1e2902a3bb26d3e');
const engine=await createWorld(bytes);
const result={pin,node:process.version,engine:hash(bytes),groups:{}};
await mkdir(out,{recursive:true});
const delta=(a,b,i,j)=>Math.max(...b.slice(i,j).map((v,k)=>Math.abs(a[i+k]-v)));
function differentMask(a,b){
  for(let i=0;i<a.length;i+=3){
    if((Math.max(a[i],a[i+1],a[i+2])<185)!==(Math.max(b[i],b[i+1],b[i+2])<185))return true;
  }
  return false;
}
for(const key of ['360-300000','257-300000','283-100000','283-300000','360-100000','257-100000']){
  const p=result.groups[key]={episodes:0,steps:0,states:0,images:0,imageDifferences:0,maskedInputs:0,
    maskDifferences:0,firstImageDifferences:[],contactDifferences:0,thresholdDifferences:0,
    poseOver1eMinus9:0,poseOver1eMinus6:0,poseOver1:0,episodesOver1eMinus6:0,episodesOver1:0,
    maxDisc:0,maxPose:0,maxBlockVelocity:0,maxCoverage:0};
  const stream=createInterface({input:createReadStream(join(src,key+'.jsonl'),'utf8'),crlfDelay:Infinity});
  for await(const line of stream){
    const {seed,actions,states,observations,outcomes,n}=JSON.parse(line);
    engine.reset(...starts[seed]);
    p.episodes++;
    let first=null,recorded=null,worst=0;
    for(let i=0;i<states.length;i++){
      if(i){
        const coverage=engine.step(...actions[i-1]);
        p.steps++;
        p.maxCoverage=Math.max(p.maxCoverage,Math.abs(coverage-outcomes[i-1][0]));
        if((coverage>.95)!==outcomes[i-1][2])p.thresholdDifferences++;
      }
      const s=engine.state(),truth=states[i],pose=delta(s,truth,4,7);
      p.states++;
      p.maxDisc=Math.max(p.maxDisc,delta(s,truth,0,4));
      p.maxPose=Math.max(p.maxPose,pose);
      worst=Math.max(worst,pose);
      if(pose>1e-9)p.poseOver1eMinus9++;
      if(pose>1e-6)p.poseOver1eMinus6++;
      if(pose>1)p.poseOver1++;
      p.maxBlockVelocity=Math.max(p.maxBlockVelocity,delta(s,truth,7,10));
      if(s[10]!==truth[10])p.contactDifferences++;
      if(n===360){
        p.images++;
        if(i<actions.length)p.maskedInputs++;
        const image=engine.sensor();
        if(hash(image)!==observations[i][2]){
          if(!first){
            first={seed,frame:i,poseDelta:pose,firstMask:null};
            p.firstImageDifferences.push(first);
          }
          p.imageDifferences++;
          if(i<actions.length){
            recorded??=gunzipSync(await readFile(join(src,'rgb',seed+'.gz')));
            const actual=recorded.subarray(i*27648,(i+1)*27648);
            assert.equal(hash(actual),observations[i][2]);
            if(differentMask(image,actual)){p.maskDifferences++;first.firstMask??=i}
          }
        }
      }
    }
    if(worst>1e-6)p.episodesOver1eMinus6++;
    if(worst>1)p.episodesOver1++;
  }
  for(const x of Object.values(p))if(typeof x==='number')assert(Number.isFinite(x));
  console.log(key,p.episodes,p.states,p.images,p.imageDifferences,p.maskDifferences,p.contactDifferences,p.thresholdDifferences,p.maxDisc,p.maxPose,p.maxCoverage);
}
await writeFile(join(out,'environment.json'),JSON.stringify(result,null,2)+'\n');
