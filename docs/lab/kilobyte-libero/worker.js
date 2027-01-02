import {init,unpack} from './runtime.js';

// Every row comes from one action interval. The controller and physics loop
// alternate 25 times. Their grouped entries summarize the last substep.
const owners=[
  ['Sensors.frame','frame:19','frame:20','frame:21'],
  ['<module>','<module>:4'],['Sensors.joints','joints:13','joints:15'],
  ...[6,7,8,9,10,11,12].map(n=>['f','f:'+n]),
  ['Study.step','step:100'],['Study.step','step:102'],
  ['Study.step','step:106'],['Study.step','step:108'],
  ['Study.step','step:109'],['Study.step','step:110'],
  ['Session.advance'],['Session.advance']
];
let sim,pending=[],finished=false,capture,before,previous;
function cycle(){
  const {row,pose}=sim.step();
  const {k,final,calls}=row;
  if(calls['step:106']?.step!==25||calls['step:102']?.run_controller!==25)throw Error('Controller cadence mismatch');
  // Stop on statements whose values actually changed. While the arm moves,
  // follow the command. Surface a change of target, contact or score first.
  // Nothing between these display stops is removed from the review history.
  const starts=!previous||previous.j!==row.j;
  const target=!previous||previous.slot[5]!==row.slot[5];
  const focus=final?18:k>=510?17:previous&&row.hit!==previous.hit?14:
    previous&&row.outline!==previous.outline?16:k>=205?13:10;
  for(let pos=k?3:1;pos<=(final?18:17);pos++){
    const [owner,...keys]=owners[pos-1],actual=keys.flatMap(key=>
      Object.entries(calls[key]||{}).map(([name,n])=>({path:owner+' › '+name,n})));
    const inspect=(!k&&[1,2,5].includes(pos))||(starts&&pos===8)||(target&&pos===9);
    pending.push({yieldFrame:inspect||pos===focus,delay:inspect?(k?260:470):0,cycle:k+1,pos,owner,calls:actual.length?actual:undefined,
      bytes:capture.table.length,capture:pos===1?capture:undefined,row,pose:pos<13?before:pose,
      cycleEnd:pos===(final?18:17),last:pos===18});
  }
  previous=row;before=pose;
  finished=final;
}
async function handle(r){
  if(r.type==='boot'){
    const [runner,arm]=await Promise.all([init(),unpack('../rs-golf/arm.bin')]);
    sim=runner;
    postMessage({type:'ready',info:{spec:sim.spec,files:sim.sources,arm}},[arm.buffer]);
    return;
  }
  if(r.type==='start'){
    capture=sim.start(r.payload);before=capture.pose;pending=[];previous=null;finished=false;
  }
  let left=r.untilCycle?r.cyclesPerFrame:0;
  const batch=[];
  while((pending.length||!finished)&&(left||batch.length<r.count)){
    if(!pending.length)cycle();
    const event=pending.shift();batch.push(event);
    if(event.yieldFrame&&left&&!--left)break;
  }
  postMessage({type:'batch',seq:r.seq,batch});
}
let chain=Promise.resolve();
self.onmessage=({data:r})=>{
  chain=chain.then(()=>handle(r)).catch(e=>postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-350)}));
};
