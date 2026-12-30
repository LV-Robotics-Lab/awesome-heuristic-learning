import {Runner} from '/lab/runner.js';
import {load} from '/lab/evojepa/index.js';
import init from '/lab/vendor/mj42/init.js';

function check(ok,message){if(!ok)throw Error(message)}
async function gzip(bytes){
  const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
  let text='';
  for(let i=0;i<compressed.length;i+=16384)text+=String.fromCharCode(...compressed.subarray(i,i+16384));
  return btoa(text);
}
async function verify(options){
  const r=await fetch('/lab/vendor/mj42/mujoco.bin');
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),task=await load({mj,options,validation:true});
  const runner=new Runner(task),{indices,data,versions}=task;
  const counts={},calls={},reads=[],images=[],poses=[],commands=[],push=[];
  const kindByIndex=Object.keys(indices);
  const waypoints=[],targets=[];
  const ends=[{},{}];
  function step(){
    const time=data.time;
    runner.step();
    if(runner.done)return;
    const {evo:p}=task.detail(),kind=kindByIndex[runner.event.line];
    check(p.stage===kind,'Wrong event');
    check((kind==='step')===(data.time!==time),'Wrong event for integration');
    check((kind==='result')===(task.result()!==null),'Premature verdict');
    check(p.pass===(task.result()?.ok??null),'Mismatched verdict');
    if(p.active){
      const {line,span:[lo,hi]}=p.active;
      const raw=task.raw.split('\n')[line-1];
      check(lo>=0&&hi<=raw.length&&raw.slice(lo,hi).trim(),'Bad source span at '+line);
    }
    if(kind==='view'){
      const frame=p.updates[0];
      check(frame.n===p.frames&&frame.pixels.length===3225600,'Wrong image');
      check(frame.cycle===p.step/5&&p.visits.at(-1)===-7,'Camera line');
      reads.push(frame.cycle);images.push(frame.pixels.slice());
    }
    if(kind==='pose')poses.push(p.updates[0].pose);
    if(kind==='command')check(p.visits.at(-1)===(options.revision==='v1'?78:86),'Return position');
    if(kind==='segment'){
      const e=p.updates[0],n=runner.log.calls?.find(c=>c.path.endsWith('Policy.command › joints'))?.n;
      check(n===e.length,'Inverse kinematics count '+n+' vs '+e.length);
    }
    if(kind==='segment'){
      const e=p.updates[0];
      check(e.points.length===e.length&&e.points.every(row=>row.length===5&&row.every(Number.isFinite)),'Waypoints');
      const last=e.points.at(-1);
      check(e.endpoint.every((value,i)=>Math.abs(last[i]-value)<1e-9),'Wrong plan endpoint');
      waypoints.push(...e.points);
      const slot=ends[(e.arm+1)/2],index=(p.frames-1)*150+e.count-1;
      slot[index]=e.q;
    }
    if(kind==='target'&&p.updates.length){
      const e=p.updates[0];
      check(e.kind==='target'&&e.index===targets.length%150,'Queue position');
      targets.push(e.q);
    }
    if(kind==='ctrl')commands.push(...data.ctrl);
    if(kind==='push'||kind==='release')push.push(p.step);
    for(const {path,n} of runner.log.calls??[])calls[path]=(calls[path]||0)+n;
    counts[kind]=(counts[kind]||0)+1;
    check(runner.sequence<=370,'Runaway');
    return [kind,runner.event.value,p.step,p.frames,p.active];
  }
  check(task.result()===null&&data.time===0,'Bad initial state');
  const prefix=[];
  // Reset with both Python generators still suspended, then repeat.
  while(!counts.segment)prefix.push(step());
  runner.reset();
  check(!task.detail().evo.frames&&data.time===0&&task.result()===null,'Reset');
  for(const obj of [calls,counts])for(const key of Object.keys(obj))delete obj[key];
  for(const arr of [images,commands,reads,poses,push,targets,waypoints])arr.length=0;
  for(const previous of prefix)check(JSON.stringify(previous)===JSON.stringify(step()),'Different prefix after reset');
  while(!runner.done)step();
  const result=task.result();
  const expected={need:370,view:2,pair:2,desk:2,edge:8,top:2,mask:4,project:4,pose:4,box:3,
    axis:1,segment:36,queue:2,target:370,batch:370,command:370,bounds:370,ctrl:1850,step:1850,letter:370,result:1};
  for(const [key,n] of Object.entries(expected))check(counts[key]===n,'Bad count for '+key);
  check(options.task==='plain'?!push.length:push[1]-push[0]===35,'Shove timing');
  check(reads.join(',')===(options.revision==='v1'?'51,201':'51,207'),'Read timing');
  check((counts.inverse??0)===(options.revision==='v1'?0:2),'Variant branching');
  check(waypoints.length===600&&targets.length===300,'Path sizes');
  for(const [arm,values] of ends.entries()){
    check(Object.keys(values).length===18,'Plan endpoint count');
    for(const [index,q] of Object.entries(values))check(q.every((v,i)=>targets[index][arm*8+i]===v),'Wrong plan target');
  }
  for(const [i,q] of targets.entries()){
    const cycle=reads[Math.floor(i/150)]+i%150;
    check(q.every((v,j)=>commands[80*cycle+64+j]===v),'Actual actuator endpoint');
  }
  check(commands.length===29600&&result.frames===2&&Math.abs(data.time-7.4)<1e-10,'Lengths');
  function callsTo(suffix,n){
    const entry=Object.entries(calls).find(([name])=>name.endsWith(suffix));
    check(entry?.[1]===n,'Missing '+suffix+' × '+n+' in '+JSON.stringify(calls));
  }
  callsTo('Policy.command › joints',600);
  callsTo('Policy.command › observe › polyfit',8);
  callsTo('Policy.command › observe › solve',2);
  callsTo('Policy.command › observe › inv',options.revision==='v1'?4:2);
  callsTo('Camera.view › Sensor.render › sensor.observe',2);
  callsTo('Policy.command',370);
  callsTo('Policy.need',370);
  // Exercise the collapsed finish and recomputed checkpoints without sending
  // any camera data while stepping. The UI must still get the full history.
  if(options.index===1&&options.task==='push'){
    function checkHistory(packet){
      const snapshots=packet.updates.filter(e=>e.kind==='view');
      for(const [index,frame] of snapshots.entries()){
        const expected=images[index];
        for(let j=0;j<expected.length;j++)check(frame.pixels[j]===expected[j],'Changed RGB after jump');
      }
      return snapshots.length;
    }
    for(let k=1;k<=2;k++){
      runner.reset();
      while(!runner.done&&!task.checkpoint())runner.step();
      const {evo:p}=task.detail();
      check(p.frames===k&&p.stage==='view'&&checkHistory(p)===k,'Jump #'+k);
    }
    runner.reset();
    while(!runner.done)runner.step();
    const {evo:p}=task.detail();
    check(checkHistory(p)===2&&p.updates.filter(e=>e.kind==='pose').length===4,'Fast finish');
    check(JSON.stringify(task.result())===JSON.stringify(result),'Finish altered result');
  }
  const capture=[await gzip(new Float64Array(commands)),await gzip(images[0]),await gzip(images[1])];
  task.dispose();
  return {...options,versions,reads,push,result,counts,calls,poses,capture};
}
self.onmessage=({data})=>verify(data).then(
  res=>self.postMessage(res),
  err=>self.postMessage({error:String(err),stack:err.stack}));
