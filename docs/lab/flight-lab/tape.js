// Each frame is one real Race::tick. A stop within that tick sees only the
// prefix before the cursor. The simulator commits its state at racing.cpp:47.
import {prepare,weather,peer} from './wind.mjs?v=wind1';
export class Flight {
  constructor(rig,course,policy,gust=null,copying=false){
    this.pair=gust==null?null:prepare(rig,course,policy,gust,copying);
    this.rig=rig;
    const {state,gates}=rig.begin(course,policy);
    this.gates=gates;
    this.policy=policy;
    this.procedural=!!course.procedural||!!course.family;
    this.max=this.pair?.copying?this.pair.base.end[0]:state[5];
    this.frames=[{state,trace:[],path:null,angles:[0,0,0,0]}];
    this.at=0;
    this.index=-1;
  }
  get last(){return this.frames.length-1}
  get current(){return this.frames[this.at]}
  get complete(){return this.index===this.current.trace.length/6-1}
  get done(){return this.complete&&(!!this.current.state[2]||this.at===this.max)}
  append(){
    const last=this.frames[this.last];
    if(last.state[2])return;
    const change=this.pair&&weather(this.rig,this.pair.air,this.last);
    const frame=this.pair?.copying?this.rig.play(this.pair.base.frames[this.last+1].subarray(50,54)):this.rig.step();
    if(change){
      const data=new Float32Array(6+frame.trace.length);
      data.set([2008,...change]);
      data.set(frame.trace,6);frame.trace=data;
    }
    // The disc angle is for rendering only. The dynamics uses rotor speed.
    frame.angles=last.angles.map((a,i)=>(a+[1,-1,-1,1][i]*15*(1+last.state[22+i]))%(Math.PI*2));
    this.frames.push(frame);
  }
  to(at,op=Infinity){
    at=Math.min(this.max,Math.max(0,Math.floor(at)||0));
    while(this.last<at&&!this.frames[this.last].state[2])this.append();
    this.at=Math.min(this.last,at);
    this.index=Math.min(this.current.trace.length/6-1,Math.max(0,Math.floor(op)||0));
  }
  nextLine(){
    if(this.done)return;
    if(this.complete)this.to(this.at+1,0);
    else this.index++;
  }
  previous(){
    if(this.index>0)this.index--;
    else this.to(this.at-1);
  }
  nextGate(wantPlans=false){
    const target=this.at+(this.complete?1:0);
    for(let i=Math.max(1,target);i<=this.max;i++){
      this.to(i);
      const {state,trace}=this.current;
      if(wantPlans&&state[62]){
        this.to(i,trace.findIndex((code,j)=>!(j%6)&&code===259)/6);
        break;
      }
      if((!wantPlans&&state[54])||this.done)break;
    }
  }
  inspect(){
    const {at,index,frames,complete}=this;
    const frame=frames[at],prev=frames[Math.max(0,at-1)];
    const {trace,state:result,path}=frame,before=prev.state;
    const events=[],trials=[],written=[false,false,false,false];
    let offset=0,op=0,rotor=-1,judged=false,committed=false,passed=false,advanced=false,finished=false;
    for(let i=0;i<=index;i++){
      const k=i*6;
      op=trace[k];
      const values=trace.subarray(k+1,k+6);
      events.push({op,values});
      if(op===259){
        const n=values[1]*3;
        trials.push(path.subarray(offset,offset+n));
        offset+=n;
      }
      if(op===96||op===237)written[values[0]]=true;
      if(op===2001)written.fill(true);
      if(op===1039)advanced=true;
      if(op===1043||op===1044)judged=true;
      if(op===1046)passed=true;
      if(op===1047)committed=true;
      if(op===1051)finished=true;
    }
    if(op===96||op===237)rotor=events[index].values[0];
    const state=committed?result:before;
    const angles=committed?frame.angles:prev.angles;
    const time=judged&&op!==1043&&op!==1044?result[0]:before[0];
    const count=passed?result[1]:before[1];
    const total=result[3]*result[4],goal=before[1]%result[4];
    const gate=Math.min(total-1,count)%result[4];
    const orders=written.map((set,j)=>set?result[50+j]:null);
    const f={at,index,events,op,complete,time,state,before,result,orders,angles,rotor,goal,gate,count,total,trials,
      peek:advanced&&!committed?result.subarray(58,61):null,passed,judged,committed,finished};
    if(this.pair)f.peer=peer(this.pair,f);
    return f;
  }
}
