// Run the actual site code against a separate build of upstream trail/sim.cpp.
// This checks the bit patterns of 50 doubles at 1 kHz, not just final scores.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {width,unzip,instance,unpack,start,advance} from '../../docs/lab/g1trail/codec.mjs';
const site=fileURLToPath(new URL('../../docs/lab/g1trail/',import.meta.url));
const [root,...ids]=process.argv.slice(2);
const read=name=>fs.readFileSync(path.join(root,name));
const get=file=>unzip(fs.readFileSync(path.join(site,'tracks',file+'.bin')));
const digest=data=>createHash('sha256').update(data).digest();
const inputs=JSON.parse(read('inputs.json'));
const wasm=await WebAssembly.compile(read('ride.wasm')), base=await get('base');
const pair=[];
for(const id of (ids.length?ids:Object.keys(inputs))){
  const meta=inputs[id],gold=JSON.parse(read(id+'.gold'));
  const {world,setup}=unpack(base,await get(id));
  if(digest(Buffer.concat([world,setup])).toString('hex')!==meta.raw)throw Error(id+' inputs');
  const e=instance(wasm,world),all=createHash('sha256'),parts=createHash('sha256');
  start(e,world,setup,id.startsWith('a'));
  const poses=[];
  let frames=0, last=0, calls=0;
  const ops=new Set();
  while(!e.state()){
    const {rows,proof}=advance(e);
    all.update(proof);parts.update(digest(proof));
    if(id[0]==='a')poses.push(Buffer.from(proof));
    for(let j=0;j<rows.length;j+=width){
      const count=rows[j+132];
      if(!Number.isInteger(count)||count<20||count>40)throw Error(id+' trace length '+count);
      calls+=count;
      for(let k=0;k<count;k++){
        const tag=rows[j+133+2*k];
        if(tag<1||tag>30||!Number.isFinite(rows[j+134+2*k]))throw Error(id+' operation '+tag);
        ops.add(tag);
      }
      if(rows[j+133]!==1||rows[j+131+2*count]!==29)throw Error(id+' trace order');
      frames++;
    }
    last=e.count();
  }
  const sha=all.digest('hex'),chunks=parts.digest('hex');
  const same=sha===gold.sha256&&chunks===gold.chunks&&last===gold.count;
  const result={id,same,steps:last,frames,calls,state:e.state(),sha256:sha,chunks,operations:[...ops].sort((a,b)=>a-b)};
  console.log(id,last,gold.count,e.state(),gold.score.reason,same?'match':'FAIL');
  fs.writeFileSync(path.join(root,id+'.verified'),JSON.stringify(result)+'\n');
  if(!same)process.exitCode=1;
  if(poses.length)pair.push(Buffer.concat(poses));
}
if(pair.length===2){
  const [a,b]=pair;
  let j=0;
  while(j<a.length&&a[j]===b[j])j++;
  const firstPose=Math.floor(j/400);
  console.log('First changed pose',firstPose);
  fs.writeFileSync(path.join(root,'pair.json'),JSON.stringify({firstPose})+'\n');
}
