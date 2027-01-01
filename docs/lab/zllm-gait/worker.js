import {openTrial} from './engine.js';

let run,epoch=0,sent=false;
const now=()=>performance.now();

function hit(kind){
  const {row,e,cfg}=run;
  const s=new Float64Array(e.memory.buffer,e.status(),40);
  switch(kind){
    case 'image':return run.phase==='dispatch'&&run.progress.last==='see';
    case 'sensor':return run.phase==='decode'&&run.progress.last==='measure';
    case 'range':return run.progress.last==='decode'&&
      new Uint32Array(e.memory.buffer,e.observation()+320,1)[0]>0;
    case 'plan':return run.phase==='begin'&&s[26]!==0;
    case 'stride':return run.phase==='begin'&&run.i>500&&s[15]>1;
    case 'run':return run.phase==='begin'&&row[42]===1;
    case 'jump':return run.phase==='begin'&&s[3]===5&&s[5]===3;
    case 'roll':return run.phase==='begin'&&s[3]===7&&s[5]===13;
    case 'crest':return run.phase==='begin'&&s[3]===7&&Math.hypot(row[5],row[6])>.99;
    case 'slope':return run.phase==='begin'&&Math.abs(s[6])>.03;
    case 'loss':return run.phase==='begin'&&cfg.camera!=='off'&&run.holds[0]>0&&
      (run.i-1)*4000-run.holds[1]>120000;
    default:return false;
  }
}
function reply(extra={}){
  const frame=run.inspect();
  const tx=[frame.mat.buffer,frame.xyz.buffer];
  if(frame.camera.pixels)tx.push(frame.camera.pixels.buffer);
  postMessage({epoch,frame,...extra},tx);
}
async function receive(msg){
  if(msg.type==='init'){
    epoch=msg.epoch;
    run?.dispose();run=null;
    run=await openTrial(msg.options);
    const program=sent?null:run.source();
    sent=true;
    reply({init:{program,cfg:run.cfg,key:run.key,version:run.version}});
  }else if(msg.epoch===epoch&&run){
    if(msg.type==='step'){run.step();reply();return}
    if(msg.type==='rhythm'){
      try{await run.rhythm();reply()}catch(e){reply({rhythmError:String(e)})}
      return;
    }
    const deadline=now()+55;
    const limit=Math.min(run.cfg.frames,msg.until??(run.i+1));
    let found=false;
    while(!run.result&&run.i<limit){
      if(msg.landmark==='image'||msg.landmark==='sensor'||msg.landmark==='range')run.step();
      else run.cycle();
      if(msg.landmark&&hit(msg.landmark)){found=true;break}
      if(now()>=deadline)break;
    }
    if(!run.result&&run.phase==='score')run.step();
    reply({found});
  }
}
let pending=Promise.resolve();
self.onmessage=({data})=>{
  pending=pending.then(()=>receive(data)).catch(e=>{
    postMessage({epoch,error:String(e),detail:String(e.stack??'')});
  });
};
