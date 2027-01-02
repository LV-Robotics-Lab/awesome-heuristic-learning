import {clearCalls} from './observe.js?v=acro1';

const pi2=2*Math.PI;
const keyOf=mode=>['tuned','zero','tight','fit1','fit2','fit3'].includes(mode)?mode:'tuned';
export function geometry(lib,ring){
  const {BODY:b,DISC:d}=lib.frame;
  return {body:[b.x,b.y,b.z],disc:[lib.air.RADIUS,d.halfThickness,d.y],rotors:lib.air.ROTORS,
    height:ring.height,width:ring.width,radius:ring.radius,depth:ring.depth,
    lead:lib.course.LEAD_MS,sector:lib.course.SECTOR_MS,duration:lib.course.LAP_MS,
    gates:ring.gates.map(g=>({...g,q:lib.course.gateRotation(g).toArray(),
      parts:lib.course.portalParts(ring,g).map(p=>({name:p.name,p:p.center.toArray(),q:p.rotation.toArray(),size:p.size.toArray()}))}))};
}

// Continuous roll is read from the actual up vector projected onto the
// radial/vertical plane. A full turn around the lab must not count as a roll.
function angle(p,q){
  const [x,y,z,w]=q;
  const up=[2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)];
  return Math.atan2(p[0]*up[0]+p[2]*up[2],Math.hypot(p[0],p[2])*up[1]);
}
const delta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
function hit(g,a,b){
  const c=Math.cos(g.yaw),s=Math.sin(g.yaw);
  const local=p=>[c*(p[0]-g.x)-s*(p[2]-g.z),p[1]-g.y,s*(p[0]-g.x)+c*(p[2]-g.z)];
  const u=local(a),v=local(b);
  if(u[2]>=0||v[2]<0)return null;
  const f=-u[2]/(v[2]-u[2]);
  const x=u[0]+(v[0]-u[0])*f,y=u[1]+(v[1]-u[1])*f;
  const co=Math.cos(g.roll),si=Math.sin(g.roll);
  return {f,x:co*x+si*y,y:co*y-si*x};
}

export function createFlight(lib){
  const {policy,course,physics,flight,errors}=lib;
  const {CH,STRIDE}=flight;
  const total=course.LAP_MS;
  const log=new Float64Array((total+1)*STRIDE);
  let plant,quad,step,ring,setup,scenario,turns,prior,count,k,cross,trace,runner;
  let request,before,contact,verdict;

  function write(){
    const base=k*STRIDE;
    quad.position.toArray(log,base+CH.pos);
    quad.orientation.toArray(log,base+CH.q);
    quad.velocity.toArray(log,base+CH.vel);
    quad.rate.toArray(log,base+CH.rate);
    log.set(quad.phase,base+CH.phase);log.set(quad.rotorSpeed,base+CH.speed);
    log.set(quad.force,base+CH.thrust);log[base+CH.angle]=turns*360;
  }
  function sample(ms=k,live=false){
    const d=quad.q4Data;
    const p=live?Array.from(d.qpos.subarray(0,3)):quad.position.toArray();
    const q=live?[d.qpos[4],d.qpos[5],d.qpos[6],d.qpos[3]]:quad.orientation.toArray();
    const v=live?Array.from(d.qvel.subarray(0,3)):quad.velocity.toArray();
    const w=live?Array.from(d.qvel.subarray(3)):quad.rate.toArray();
    return {ms,p,q,v,w,turns:live?turns+delta(angle(p,q),prior)/pi2:turns,
      phase:[...quad.phase],speed:[...quad.rotorSpeed],force:live?[...d.ctrl]:[...quad.force],
      request:[...request],live};
  }
  function tick(){
    request.set(step.commands);k++;
    const p=quad.position.toArray(),q=quad.orientation.toArray();
    const a=angle(p,q);
    turns+=delta(a,prior)/pi2;prior=a;
    const up=1-2*(q[0]*q[0]+q[2]*q[2]);
    if(up<-.85&&!count.down){count.inversions++;count.down=true}
    if(up>.85)count.down=false;
    if(cross.length<ring.gates.length){
      const g=ring.gates[cross.length],h=hit(g,before,p);
      if(h&&Math.abs(h.x)<ring.width/2&&Math.abs(h.y)<ring.height/2)
        cross.push({index:g.index,ms:k-1+h.f,x:h.x,y:h.y});
    }
    before=p;write();
    if(k===total){
      const r=lib.check.inspectCircuit(log,STRIDE,CH,ring),metrics=quad.metrics();
      verdict={clear:r.clear,turns:r.turns,orbit:r.orbits,minRate:r.minRate,minSpeed:r.minForwardMps,
        bound:r.clearance*1000,centers:r.hits.map(h=>h.centerMs),inversions:count.inversions,
        goal:r.clear&&metrics.contacts===0&&cross.length===16&&count.inversions===101,...metrics};
    }
  }
  function reset(args=setup){
    plant?.close();plant=null;clearCalls();
    const mode=keyOf(args.mode);
    const seed=Number.isInteger(args.seed)&&args.seed>=0&&args.seed<64?args.seed:null;
    const trim=mode==='zero'?Array(6).fill(0):mode.startsWith('fit')?args.trials[+mode.slice(3)].acceleration:policy.TRIM;
    setup={mode,seed,trials:args.trials};
    ring=mode==='tight'?course.ringLayout(.094):course.RING;
    plant=physics.createPlant(ring,4,true);
    quad=plant.create();
    if(seed!==null)errors.initialError(seed,quad);
    step=policy.circuitController(quad,trim);
    k=0;turns=0;count={down:false,inversions:0};cross=[];runner=null;contact=null;verdict=null;
    before=quad.position.toArray();prior=angle(before,quad.orientation.toArray());
    request=new Float64Array(4);
    write();
    trace={tick:0,ops:[],states:[sample()],prior:[],completed:true};
    scenario={mode,seed,trim:[...trim]};
  }
  const done=()=>!!contact||k>=total;
  function start(){
    trace={tick:k+1,ops:[],states:[sample()],prior:quad.q4Records.slice(),completed:false};
    runner=step.watch(k);
  }
  function crash(error){
    if(!(error instanceof physics.Collision))throw error;
    contact={ms:error.atMs,pair:error.pair,depth:error.depthMm};
    runner=null;
    trace.ops.push({key:'m137',value:[error.atMs,error.depthMm],owner:'CircuitPilot.step › Plant.step',
      calls:[{path:'CircuitPilot.step › Plant.step › Collision',n:1}],frame:trace.states.length-1});
    trace.completed=true;
  }
  function line(){
    if(done())return;
    if(!runner)start();
    let op;
    try{op=runner.next()}catch(e){crash(e);return}
    if(op.done)throw Error('Missing end marker');
    const e=op.value;
    if(e.key==='c98'&&e.value[0]===3)request.set(e.value.slice(1));
    if(e.key==='m105')trace.states.push(sample(1000*quad.q4Data.time,true));
    if(e.key==='c102'){
      if(!runner.next().done)throw Error('Incomplete controller');
      runner=null;tick();
      trace.states.push(sample());
      trace.completed=true;
    }
    if(e.key==='m128'||e.key==='m123'){
      const i=e.value[e.key==='m128'?0:1],record=quad.q4Records[i];
      if(record)e.minimum={i,record};
    }
    trace.ops.push({...e,frame:trace.states.length-1});
  }
  function complete(){
    if(!runner&&done())return;
    do{line()}while(runner);
  }
  function fast(){
    try{step(k);tick()}catch(e){
      if(!(e instanceof physics.Collision))throw e;
      // A skipped interval hit a beam. Rerun to the start of its last tick,
      // then take that tick on the generator path to preserve even the throw.
      const at=k;reset();
      while(k<at){step(k);tick()}
      complete();
      if(!contact||contact.ms!==e.atMs)throw Error('Non-deterministic contact');
    }
  }
  function seek(target){
    const n=Math.max(0,Math.min(total,Math.round(target)));
    if(!Number.isFinite(n))throw Error('Invalid time');
    if(n<k||n===k&&runner||contact&&n<=k)reset();
    if(runner)complete();
    if(!done()&&n>k){
      while(!done()&&k+1<n)fast();
      if(!done())complete();
    }
  }
  function packet(){
    const last=trace.states.at(-1),path=[];
    for(let t=Math.max(0,k-950);t<=k;t+=20)path.push([log[t*STRIDE],log[t*STRIDE+1],log[t*STRIDE+2]]);
    return {scenario,k,contact,verdict,done:done(),trace,cross,turns,inversions:count.inversions,path,
      records:quad.q4Records,ms:last.ms};
  }
  return {reset,seek,line,complete,packet,geometry:()=>geometry(lib,ring),close:()=>{plant?.close();plant=null}};
}
