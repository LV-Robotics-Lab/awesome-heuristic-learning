// Each entry is produced by one advance_session call. No positions are generated
// by the presenter. Revisiting an evicted entry re-runs the same C++ simulation.
import {init,advance,end,record} from './setup.mjs';
const stepLimit=24002;
const slice=(a,i,n)=>a.slice(i,i+n);
export class FlightTape{
  constructor(wasm,defs,config){
    this.w=wasm;this.defs=defs;this.cfg=config;
    this.position=new Float32Array(6*(stepLimit+1));
    this.cache=new Map();
    this.init();
  }
  init(){
    this.cache.clear();
    this.voxels=[];
    this.t=0;this.stops=0;this.nextReport=0;this.last=undefined;
    this.sensor=this.goal=this.camera=null;
    this.gap=Infinity;this.nearest=0;this.initial=null;
    this.rpm=[null,null];
    init(this.w,this.cfg);
    this.capture();
  }
  capture(){
    const read=i=>record(this.w,i),t=this.t;
    const frame=read(0),before=this.last?.frame??frame,trial=this.cfg.task;
    const events=read(3),steps=read(9),inputs=read(10),aux=read(11);
    const delta=read(2),sensor=read(6);
    if(!t){
      const motors=read(13);
      if(motors.length){
        this.rpm[0]=motors.slice(0,4);
        if(trial===1)this.rpm[1]=motors.slice(4,8);
      }
    }
    if(!t&&trial===1){
      const rot=read(14);
      this.initial=new Float32Array([...frame.subarray(12,15),...rot,0]);
    }
    const snap={initial:this.initial,frame,before,t,events,steps,inputs,aux,at:this.stops,ended:end(frame,this.cfg),
      walls:trial===0&&this.cfg.policy===1?read(14):null,paths:read(4),cost:read(5),tracks:read(7),route:read(8),track:read(12),
      startRPM:this.rpm.slice(),prior:this.sensor,prevGoal:this.goal,prevCamera:this.camera,
      min:this.gap,oldPoints:this.voxels.length};
    const keys=this.defs;
    for(let i=0;i<events.length;i+=8){
      const key=keys[events[i]].key;
      if(key==='sight')this.camera={tick:t,values:slice(events,i+1,4)};
      if(key==='detect'&&this.camera)this.camera.detection=slice(events,i+1,4);
      if(trial===3&&key==='aim')this.goal={tick:t,value:slice(events,i+1,3)};
    }
    // Tracking observes *after* integration for the next decision. The
    // explorer and obstacle policies sample the pose before issuing control.
    if(trial===1&&this.camera?.tick===t||trial===3&&(!t||events.some((n,i)=>!(i%8)&&keys[n].key==='rays'))||trial===0){
      const tick=trial===1?t:Math.max(0,t-1);
      this.sensor={tick,scan:trial===3?snap.tracks:aux,state:trial===1?frame:before,raw:sensor};
    }
    for(let i=0;i<steps.length;i+=17)this.rpm[steps[i]]=slice(steps,i+13,4);
    // Delta is the simulator's sparse 40 cm display, never policy input.
    for(let i=0;i<delta.length;i++)this.voxels.push(delta[i]);
    if(frame[9]<this.gap){this.gap=frame[9];this.nearest=t}
    this.stops+=events.length/8;
    this.position.set(frame.subarray(0,3),6*t);
    if(trial===1)this.position.set(frame.subarray(12,15),6*t+3);
    this.last=Object.assign(snap,{sensor:this.sensor,camera:this.camera,goal:this.goal,
      points:this.voxels.length,nearest:this.nearest,smallest:this.gap,total:this.stops});
    this.cache.set(t,this.last);
    if(this.cache.size>64)this.cache.delete(t-64);
  }
  // A caller may request a single recorded operation, a whole 20 ms
  // decision, or the first encounter after its current selection.
  find(f,key){
    if(!key)return -1;
    const {events:e}=f;
    let best=-1;
    for(let i=0;i<e.length;i+=8){
      const k=this.defs[e[i]].key;
      if(e[i+5])continue;
      if(key==='winner'&&k==='score'&&e[i+4])best=i/8;
      if(key==='missing'&&k==='measurement'&&f.t>4&&!e[i+2])return i/8;
      if(key==='blocked'&&k==='sight'&&!e[i+2])return i/8;
      if(key===k)return i/8;
    }
    return best;
  }
  goto(target,cue,progress=()=>{}){
    let view;
    if(target<this.t&&!this.cache.has(target))this.init();
    const finish=cue?stepLimit:target;
    let at=Math.min(target,this.t),hit=-1;
    let checkpoint=performance.now();
    for(;;){
      view=this.cache.get(at);
      if(at>=target&&cue)hit=this.find(view,cue);
      if(hit>=0||view.ended||at>=finish)break;
      at++;
      if(at>this.t){
        this.t=at;advance(this.w);this.capture();
      }
      if(!(at%50)&&performance.now()-checkpoint>240){progress(at,this.last.frame[8]);checkpoint=performance.now()}
    }
    const path=this.position.slice(0,6*(at+1));
    return {view,path,seen:new Float32Array(view.points?this.voxels.slice(0,view.points):[]),hit};
  }
}
export const limit=stepLimit;
