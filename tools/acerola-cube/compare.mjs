import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {dirname,join} from 'node:path';
import {control} from '../../docs/lab/acerola-cube/control.js';
import {create} from '../../docs/lab/acerola-cube/world.js';
const file=process.argv[2],result=JSON.parse(readFileSync(file));
result.node=process.version;
const read=path=>readFileSync(new URL('../../docs/lab/acerola-cube/'+path,import.meta.url));
const model=JSON.parse(read('model.json')),inputs=JSON.parse(read('inputs.json'));
const simulation=await create(model,gunzipSync(read('../vendor/mj41/mujoco.bin')),gunzipSync(read('hands.bin')));
for(const row of result.cases){
  const input=inputs[row.seed];
  const trace=JSON.parse(readFileSync(join(dirname(file),row.case+row.seed+'.json')));
  const policy=control(model.bytes,input.turns,(_i,fn)=>fn(),(_name,fn)=>fn());
  const stats={commands:0,maxPoseDelta:0,maxFingerDelta:0,sameStop:false};
  const err=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
  for(const [obs,expected] of trace){
    const event=policy.next(obs?{X:obs[0],angles:obs[1]}:undefined);
    if(!expected){stats.sameStop=event.done;break}
    if(event.done)throw Error('Program stopped early');
    for(const [i,hand] of event.value.hands.entries()){
      stats.maxPoseDelta=Math.max(stats.maxPoseDelta,err(hand.matrix,expected[0][i].flat()));
      stats.maxFingerDelta=Math.max(stats.maxFingerDelta,err(hand.fingers,expected[1][i]));
    }
    stats.commands++;
  }
  if(!stats.sameStop)stats.sameStop=null;
  row.forcedInputs=stats;
  if(!(stats.maxPoseDelta<1e-10&&stats.maxFingerDelta<1e-10))throw Error(JSON.stringify(stats));
  console.log('Paired',row.case,row.seed,stats);
  let last,events=0;
  for(const entry of simulation.run(input,row.case)){events++;last=entry}
  const {pose,policy:state,result:score}=last.frame;
  if(!last.last||!score||!Number.isFinite(score.error))throw Error('Unscored run');
  row.wasm={events,steps:last.cycle,physicsSeconds:pose.time,ok:score.ok,fell:score.fell,worstDegrees:score.error,faceAngles:pose.angles};
  console.log(row.case,row.seed,row.wasm);
}
writeFileSync(new URL('checks.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
