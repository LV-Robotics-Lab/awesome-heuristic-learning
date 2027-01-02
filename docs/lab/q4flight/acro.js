import {clearCalls} from './observe.js?v=acro1';

export const acts=['slit','slot','gate','inverted','forwardRoll','roll','front','back'];
export const through=mode=>['slit','slot','gate'].includes(mode);
const nModes=mode=>through(mode)?1024:64;
const taint=(mode,seed)=>Number.isInteger(seed)&&seed>=0&&seed<nModes(mode)?seed:null;
const sub=(a,l,n)=>Array.from(a.subarray(l,l+n));

function dimensions(lib,x,opening,xml,mode){
  const {BODY:b,DISC:d}=lib.frame;
  const {duration,phases,route}=x;
  const parts=[];
  for(const match of xml.matchAll(/<geom name="((?:post|foot|rail)-?1)" type="box" pos="([^"]+)" size="([^"]+)"/g))
    parts.push({name:match[1],p:match[2].split(' ').map(Number),q:[0,0,0,1],size:match[3].split(' ').map(n=>2*Number(n))});
  if(parts.length!==(opening?6:0))throw Error('Gate solids changed');
  const center=opening?.center??lib.air.HOVER;
  return {mode,acro:true,duration,phases,route,plan:globalThis.q4Watch.plan(mode),
    body:[b.x,b.y,b.z],disc:[lib.air.RADIUS,d.halfThickness,d.y],rotors:lib.air.ROTORS,
    height:opening?.height,width:opening?.width,depth:opening?.depth,opening,
    gates:[{index:0,x:0,y:center,z:0,roll:0,yaw:0,tilt:opening?.targetAngle,q:[0,0,0,1],parts}]};
}

export function createAcro(lib,test){
  const {physics,flight,errors}=lib,{CH,STRIDE}=flight;
  let mode,plant,craft,options,geometry,scenario,gate,runner,x;
  let k,total,request,active,prior,trace,contact,verdict,deferred;
  let crossings;
  const done=()=>!!(contact||verdict);
  const phase=ms=>geometry.phases.findIndex(({end})=>ms<end-1e-6);
  function frame(live=false){
    const d=craft.q4Data;
    const ms=live?d.time*1000:k,p=live?sub(d.qpos,0,3):craft.position.toArray();
    const q=live?[d.qpos[4],d.qpos[5],d.qpos[6],d.qpos[3]]:craft.orientation.toArray();
    const v=live?sub(d.qvel,0,3):craft.velocity.toArray(),w=live?sub(d.qvel,3,3):craft.rate.toArray();
    return {ms,p,q,v,w,turns:x.rotation/360,phase:[...craft.phase],speed:[...craft.rotorSpeed],
      force:live?[...d.ctrl]:[...craft.force],request:[...request],live};
  }
  function reset(args=options){
    plant?.close();plant=null;runner=null;clearCalls();
    mode=args.mode;
    if(!acts.includes(mode))throw Error('Unknown acrobatic mode');
    const seed=taint(mode,args.seed),tight=!!args.tight&&through(mode);
    options={mode,seed,tight};
    // Change only the aperture for a negative control. The original pilot
    // always flies the nominal command sequence, unaware of the obstruction.
    gate=tight?test.negativeGeometry(mode):test.configs.find(c=>c.mode===mode).gate;
    plant=physics.createPlant(gate,physics.SUBSTEPS,tight);
    craft=plant.create();
    if(seed!==null)errors.initialError(seed,craft);
    runner=flight.watchFlight(mode,craft);
    const b=runner.next();
    if(!b.value?.boundary||b.value.ms!==0)throw Error('Missing start');
    x=b.value;
    total=x.duration;k=0;active=false;crossings=[];contact=null;verdict=null;deferred=false;
    geometry=dimensions(lib,x,gate,plant.xml,mode);
    prior=craft.position.z;request=new Float64Array(4);
    scenario={...options,acro:true};
    trace={tick:0,ops:[],states:[frame()],prior:[],completed:true};
  }
  function boundary(next){
    if(!next.done&&!next.value?.boundary)throw Error('Missing control boundary');
    x=next.value;k++;
    if(gate&&!crossings.length&&prior<0&&craft.position.z>=0)
      crossings.push({index:0,ms:k-1-prior/(craft.position.z-prior)});
    prior=craft.position.z;
    if(next.done){
      if(k!==total)throw Error('Unexpected termination');
      deferred=true;
    }
  }
  function start(){
    trace={tick:k+1,ops:[],states:[frame()],prior:craft.q4Records.slice(),completed:false};
    active=true;
  }
  function end(){
    active=false;trace.completed=true;
  }
  function advance(watch){
    const op=runner.next(watch);
    if(!watch){
      boundary(op);
      request.set(x.command);
      return;
    }
    const e=op.value;
    if(!e?.key)throw Error('Expected a statement before the next tick');
    if(e.key==='p58'||e.key==='a112')request.set(e.value);
    if(e.key==='m105')trace.states.push(frame(true));
    if(e.key==='m128'||e.key==='m123'){
      const record=craft.q4Records[0];
      if(record)e.minimum={i:0,record};
    }
    if(e.key==='p59'){
      boundary(runner.next());
      trace.states.push(frame());
      if(!deferred)end();
    }
    trace.ops.push({...e,frame:trace.states.length-1});
  }
  function evaluate(){
    // Use the geometry selected by the evaluator, the full sampled flight
    // and all measured contacts. The threshold depends on the initial seed.
    const w=globalThis.q4Watch;
    w.stack.push('evaluate');
    const audit=errors.audit(x);
    w.call('audit');
    const measures=craft.metrics();
    w.call('Plant.metrics');
    const row=test.score(mode,options.seed??undefined,audit,measures);
    w.call('score');
    verdict={...row,goal:row.pass,peakRate:audit.peakRateDegS,rate:audit.rateDegS,
      travel:audit.invertedTravelM,passTilt:audit.passMaxTiltDeg};
    trace.ops.push({...w.operation('j26',[Number(row.pass),row.positionErrorMm,row.rotationDeg]),
      frame:trace.states.length-1});
    w.stack.pop();
    deferred=false;end();
  }
  function line(){
    if(done())return;
    if(!active)start();
    if(deferred){evaluate();return}
    try{advance(true)}catch(e){
      if(!(e instanceof physics.Collision))throw e;
      contact={ms:e.atMs,pair:e.pair,depth:e.depthMm};
      const where=trace.ops.at(-1)?.owner||'Plant.step';
      trace.ops.push({key:'m137',owner:where,calls:[{path:where+' › Collision',n:1}],
        value:[e.atMs,e.depthMm],frame:trace.states.length-1});
      end();
    }
  }
  function complete(){
    if(done())return;
    do{line()}while(active);
  }
  function fast(){
    try{advance(false)}catch(e){
      if(!(e instanceof physics.Collision))throw e;
      // Recompute the final cycle with observers to expose the exact throw.
      const at=k;
      reset();while(k<at)advance(false);
      complete();
      if(contact?.ms!==e.atMs)throw Error('Contact did not repeat');
    }
  }
  function seek(target){
    const n=Math.min(total,Math.max(0,Math.round(target)));
    if(!Number.isFinite(n))throw Error('Invalid time');
    if(n<k||n===k&&(active&&!deferred||contact))reset();
    if(active)complete();
    while(k+1<n&&!done())fast();
    if(n>k&&!done())complete();
  }
  function packet(){
    const path=[],ms=trace.states.at(-1).ms;
    for(let t=Math.max(0,k-960);t<k;t+=20)path.push(sub(x.frames,t*STRIDE+CH.pos,3));
    if(!contact&&k)path.push(sub(x.frames,k*STRIDE+CH.pos,3));
    return {scenario,k,ms,contact,verdict,done:done(),trace,cross:crossings,turns:x.rotation/360,path,
      phase:phase(ms),records:craft.q4Records};
  }
  return {reset,seek,line,complete,packet,geometry:()=>geometry,close:()=>{plant?.close();plant=null},
    frames:()=>x.frames.subarray(0,(k+1)*STRIDE)};
}
