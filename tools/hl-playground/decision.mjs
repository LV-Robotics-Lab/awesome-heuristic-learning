// Exercise the same two synchronized cars with no network and no browser.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {unpack,tracks,Pair,cfg} from '../../docs/lab/playground/runtime.js';

async function scene(set,index){
  const bytes=await readFile(new URL('../../docs/lab/playground/'+tracks[set].asset,import.meta.url));
  return (await unpack(set,bytes))[index-1];
}
const road=await scene('D',7);
const pair=new Pair(road,'V5','V6');
const rows=[];
const expected=[
  ['V5','4.8','-0.850','-0.008','0.004'],['V6','4.8','-0.756','-0.390','-0.004'],
  ['V5','5.0','-0.850','-0.008','0.179'],['V6','5.0','-0.850','-0.769','0.092'],
  ['V5','5.2','-0.850','-0.008','0.529'],['V6','5.2','-0.850','-0.837','0.272'],
  ['V5','5.4','-0.850','-0.072','0.916'],['V6','5.4','-0.850','-0.848','0.440']
];
while(!pair.done){
  pair.step();
  if(![240,250,260,270].includes(pair.tick))continue;
  for(const lane of pair.lanes){
    const {command:[l,r],left,right,at,t}=lane.now;
    rows.push([lane.key,t.toFixed(1),...[(r-l)/cfg.width,(right-left)/cfg.width,at.e].map(x=>x.toFixed(3))]);
  }
}
assert.deepEqual(rows,expected);
assert.deepEqual(pair.lanes.map(l=>[l.result.metrics.reason,l.result.metrics.time]),[['out_of_bounds',6],['finish',10.54]]);
console.log('program,seconds,requested_rad_s,actual_rad_s,axle_m');
for(const row of rows)console.log(row.join(','));
const f=new Pair(await scene('F',3),'HL','V0');
// Check real statement stepping against ordinary whole-tick advances.
const stepped=new Pair(f.scene,'HL','V0');
while(!f.done){
  f.step();
  while(!stepped.done&&(stepped.tick<f.tick||!stepped.active.done&&
    (!stepped.active.now.command||stepped.active.now.after||stepped.active.now.i<f.tick)))stepped.line();
  for(const [index,lane] of f.lanes.entries()){
    const manual=stepped.lanes[index];
    assert.deepEqual(manual.pose.x,lane.pose.x);
    assert.deepEqual(manual.pose.y,lane.pose.y);
    assert.deepEqual(manual.pose.yaw,lane.pose.yaw);
    assert.deepEqual(manual.now.command,lane.now.command);
  }
}
assert.deepEqual(f.lanes.map(l=>l.result.metrics.time),[8.64,4.1]);
console.log('F-003 · both poses and wheel targets aligned through all '+f.tick+' ticks.');
