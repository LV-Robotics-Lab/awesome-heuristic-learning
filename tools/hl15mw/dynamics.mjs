// Isolate the simulator with identical native commands. Private fixtures are
// read only by this offline test, never by the gallery's control path.
import {readFileSync,writeFileSync} from 'node:fs';
import {engine} from '../../docs/lab/hl15mw/model.js';
import {Sawyer} from '../../docs/lab/hl15mw/world.js';
const folder=process.argv[2];
const read=async file=>new Uint8Array(readFileSync(new URL('../../docs/lab/hl15mw/'+file,import.meta.url))).buffer;
const mj=await engine(undefined,read);
const table=[];
for(const {task,index,kind,seed,ticks} of readFileSync(folder+'/reference.jsonl','utf8').trim().split('\n').map(JSON.parse)){
  const world=new Sawyer(mj,task);
  world.reset(seed);
  const bytes=ext=>new Uint8Array(readFileSync(folder+'/'+[task,kind,index].join('-')+ext)).buffer;
  const a=new Float32Array(bytes('.f32')),x=new Float64Array(bytes('.f64'));
  if(a.length!==2000||x.length!==501*18)throw Error('Unexpected rollout length');
  let maxHand=0,maxObject=0,maxOpening=0,initial=0,mismatch=0;
  for(let i=0;i<=500;i++){
    if(i>0){world.control(a.slice(i*4-4,i*4));world.motion();world.grade()}
    const obs=[...world.body('hand'),world.grip(),...world.obsPoint()];
    const err=obs.map((v,j)=>Math.abs(v-x[18*i+j]));
    if(i===0)initial=Math.max(...err);
    maxHand=Math.max(maxHand,...err.slice(0,3));maxOpening=Math.max(maxOpening,err[3]);
    maxObject=Math.max(maxObject,...err.slice(4));
    if(i&&world.status.ok!==ticks.includes(i))mismatch++;
  }
  table.push({task,index,kind,seed,initial,maxHand,maxOpening,maxObject,first:world.first,last:world.status.ok,mismatch});
  if(initial>1e-10||mismatch)console.log('check',table.at(-1));
  world.close();
}
if(process.argv[3])writeFileSync(process.argv[3],table.map(v=>JSON.stringify(v)).join('\n')+'\n');
console.log('Episodes',table.length,'step differences',table.reduce((n,r)=>n+r.mismatch,0),'max object coordinate error (m)',Math.max(...table.map(r=>r.maxObject)));
