// Heuristic Mimic, virtual-time experiment. All times below are simulated.
import init from '../vendor/mj316/init.js';
import spec from './model.js';
import {localAsset,readMotion,upright} from './motion.js';
import {invoke,entered,nested} from '../calls.js';

const abs=Math.abs, f32=Math.fround;
const clip=(v,b)=>Math.min(b,Math.max(-b,v));
const degrees=180/Math.PI;
const commandBudget=spec.torque.map(v=>(v-1.5)*(1-8*2**-23));

export async function prepare(number,{file=localAsset,record}={}){
  const [mj,controller,physics,delays,motion]=await Promise.all([
    file('../vendor/mj316/mujoco.bin').then(wasmBinary=>init({wasmBinary})),
    file('planner.bin').then(bytes=>WebAssembly.instantiate(bytes,{wasi_snapshot_preview1:{
      fd_close:()=>8,fd_write:()=>8,fd_seek:()=>8,poll_oneoff:()=>52}})),
    file('physics.bin'),file('delays.bin'),readMotion(number,record)
  ]);
  if(mj.mj_versionString()!=='3.16.0')throw new Error('R1 requires MuJoCo 3.16.0');
  const fs=new mj.MjVFS();
  let m;
  try{
    fs.addBuffer('r1.mjb',new Uint8Array(physics));
    m=mj.MjModel.mj_loadModel('r1.mjb',fs);
  }finally{fs.delete()}
  const wasm=controller.instance.exports;
  wasm._initialize();
  return new World(mj,m,wasm,motion,new Uint32Array(delays));
}

const stack=[
  'Reference.start', 'Estimator.drain › PelvisFilter.update','Reference.advance','excess_tilt',
  'Tracking.use','Tracking.tick › Tracker.observe','Tracking.tick › Tracker.use','Tracking.tick › hold',
  'Tracking.tick › Tracker.command','limit','IO.write','Worker.submit › Reference.snapshot',
  'Worker.submit › Planner.correct','Worker.submit › swap','Worker.submit › Planner.correct',
  'Worker.submit › Planner.sample','Worker.submit › Planner.optimize','Worker.await_plan',null,'Tracking.reset','Worker.take'
];

class World {
  constructor(mj,model,wasm,motion,delays){
    this.mj=mj;this.model=model;this.wasm=wasm;
    this.data=new mj.MjData(model);
    this.motion=motion;this.delays=delays;
    this.tau=new Float64Array(24);
    this.action=new Float64Array(120);
    this.reset();
  }
  reset(){
    const {model:m,data:d,motion,mj}=this;
    this.wasm.reset();
    this.steps=0;this.samples=0;this.total=0;this.error=0;this.reason='';
    this.tau.fill(0);
    this.action.fill(0);
    this.events=[];this.planStart=-1;this.released=-1;
    this.target=motion.pose(0);
    this.estimate=0;this.peak=0;this.controlTime=0;this.lastLine=-1;
    const start=[...this.target.slice(0,2),spec.height,...upright(this.target.slice(3,7)),...spec.pose];
    const place=()=>{
      mj.mj_resetData(m,d);
      d.qpos.set(start);
      mj.mj_forward(m,d);
    };
    place();
    let z=Infinity;
    for(const i of spec.feet){
      const size=m.geom_size;
      z=Math.min(z,d.geom_xpos[3*i+2]-abs(d.geom_xmat[9*i+8])*size[3*i+1]-size[3*i]);
    }
    start[2]+=Math.min(-z,0);
    place();
  }
  close(){this.data.delete();this.model.delete()}
  get elapsed(){return this.steps*.002}
  get mean(){return this.samples?degrees*this.total/(24*this.samples):0}
  get tilt(){
    const s=this.data.sensordata;
    return Math.acos(clip(1-2*(s[13]**2+s[14]**2),1));
  }
  // Only target poses go to the reference port. No measured global pose.
  send(){
    const slot=this.steps/10, {wasm,motion}=this;
    if(this.steps%10||slot>motion.last)return 0;
    const buf=wasm.memory.buffer,offset=wasm.stream();
    const packet=new DataView(buf,offset);
    packet.setBigInt64(0,BigInt(slot),true);
    packet.setFloat64(8,0,true);
    if(slot===motion.last)return 16;
    const count=slot===0?46:1;
    const dest=new Float64Array(buf,offset+16,count*31);
    for(let j=0;j<count;j++)dest.set(motion.pose((slot===0?j:slot+45)/50),j*31);
    return 16+248*count;
  }
  sense(){
    const {data:d,wasm,tau}=this;
    const r=new Float64Array(wasm.memory.buffer,wasm.packets()+(this.steps%2?0:82*8),82);
    r.set(d.qpos.subarray(7));
    r.set(d.qvel.subarray(6),24);
    r.set(tau,48);
    const s=d.sensordata;
    r.set(s.subarray(0,3),72);
    r.set(s.subarray(6,9),75);
    r.set(s.subarray(12,16),78);
    return r;
  }
  fault(s){
    for(let i=0;i<24;i++){
      if(abs(s[24+i])>Math.max(spec.speed[i],f32(spec.speed[i])))return 'speed · '+spec.joints[i];
      if(abs(s[48+i])>Math.max(spec.torque[i],f32(spec.torque[i])))return 'torque · '+spec.joints[i];
    }
    if(this.tilt>2.2)return 'robot upside down';
    for(let i=0;i<24;i++)if(Math.max(spec.lower[i]-s[i],s[i]-spec.upper[i])>.05)
      return 'range · '+spec.joints[i];
    return '';
  }
  *control(bytes){
    const {wasm,delays,action}=this;
    const k=2*wasm.submitted(), released=delays[k], plan=delays[k+1];
    this.controlTime=this.elapsed;
    this.events=[];
    for(;;){
      const line=wasm.tick(bytes,released,plan);
      const raw=new Float64Array(wasm.memory.buffer,wasm.trace(),3*wasm.calls());
      // The C++ coroutine has just suspended at a real call boundary.
      // Report only the events it has produced since its last suspension.
      for(let i=this.events.length*3;i<raw.length;i+=3){
        const op=raw[i], a=raw[i+1], b=raw[i+2];
        this.events.push([op,a,b]);
        if(stack[op]&&op!==7)entered(stack[op]);
        if(op===1)this.estimate=b;
        if(op===4)this.planStart=b;
        if(op===17)this.released=b;
      }
      if(line<0){
        const mem=new Uint8Array(wasm.memory.buffer);
        this.reason=new TextDecoder().decode(mem.subarray(-line,mem.indexOf(0,-line)));
        yield {line:this.reason==='end'?7:Math.max(3,this.lastLine+1),value:this.reason};
        return;
      }
      if(line===0)break;
      this.lastLine=line;
      const [op,a,b]=this.events.at(-1);
      let value;
      switch(line){
        case 3:value=a+' × 31';break;
        case 4:value='#'+a+' · z '+b.toFixed(3)+' m';break;
        case 5:value='#'+a+' · z '+b.toFixed(3)+' m';break;
        case 6:value='q₀ '+a.toFixed(3)+' / '+b.toFixed(3);break;
        case 7:value=a.toFixed(3)+' s · '+(b?'slow':'moving');break;
        case 8:value=op===4?'#'+wasm.applied()+' · '+Math.round(1000*(a-b))+' ms':'∅';break;
        case 9:value=(op===7?'hold · ':'')+a.toFixed(3)+' / '+b.toFixed(3)+' rad';break;
        case 10:value=a.toFixed(2)+' / '+b.toFixed(2)+' N·m';break;
        case 11:value=a.toFixed(3)+' / '+b.toFixed(3)+' rad';break;
        case 12:value=op===16?'#'+wasm.submitted()+' · '+b+' it · '+(a?'OK':'—'):'—';break;
        case 13:value=((b-a)*1000).toFixed(3)+' ms';break;
      }
      yield {line,value};
    }
    invoke('read_command',()=>{
      action.set(new Float32Array(wasm.memory.buffer,wasm.motors(),120));
      for(let i=0;i<24;i++)action[i]=Math.min(spec.upper[i],Math.max(spec.lower[i],action[i]));
    });
    yield {line:14,value:action[3].toFixed(3)+' rad'};
  }
  sample(){
    const q=this.data.qpos;
    this.target=this.motion.pose(this.steps/500);
    let sum=0;
    for(let i=7;i<31;i++)sum+=abs(q[i]-this.target[i]);
    this.total+=sum;
    this.error=degrees*sum/24;
    this.samples++;
  }
  motor(){
    // The Python simulator quantizes to float32 before the second limiter.
    const {action:c,data:d,tau}=this,qpos=d.qpos,qvel=d.qvel;
    let peak=0;
    for(let i=0;i<24;i++){
      const q=f32(c[i])-qpos[7+i];
      const dq=clip(c[24+i],spec.top[i])-qvel[6+i];
      const u=c[48+i], kp=c[72+i],kd=c[96+i], rated=commandBudget[i];
      const budget=abs(u)+abs(kp*q)+abs(kd*dq);
      const scale=rated/Math.max(rated,budget);
      tau[i]=clip(f32(u*scale)+(f32(kp*scale)*q+f32(kd*scale)*dq),spec.torque[i]);
      peak=Math.max(peak,abs(tau[i]));
    }
    d.ctrl.set(tau);
    return peak;
  }
  physics(){
    this.mj.mj_step(this.model,this.data);
    this.steps++;
  }
  // The runner resumes this generator at real operation boundaries.
  *cycle(){
    let bytes=0;
    if(this.steps%10===0&&this.steps<=this.motion.last*10){
      bytes=invoke('send_reference',()=>this.send());
      yield {line:0,value:bytes+' B'};
    }
    const s=invoke('World.sense',()=>this.sense());
    yield {line:1,value:s[3].toFixed(3)+' rad'};
    this.reason=invoke('World.fault',()=>this.fault(s));
    yield {line:2,value:this.reason||(this.tilt*degrees).toFixed(1)+'°'};
    if(this.reason)return true;
    if(this.steps%2===0){
      yield* nested('Run.control',this.control(bytes));
      if(this.reason)return true;
    }
    if(this.steps%10===0){
      invoke('sample',()=>this.sample());
      yield {line:15,value:this.error.toFixed(2)+'°'};
    }
    this.peak=invoke('World.limited',()=>this.motor());
    yield {line:16,value:this.peak.toFixed(2)+' N·m'};
    invoke('mj_step',()=>this.physics());
    yield {line:17,value:this.elapsed.toFixed(3)+' s',hold:.002};
    return false;
  }
}
