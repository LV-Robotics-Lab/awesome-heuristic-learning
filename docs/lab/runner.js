import {CallLog} from './calls.js';

// A yield is a measurement taken immediately after an actual operation.
// At full speed render the latest completed tick, including every visit in
// that tick. A partial tick is visible only when it really is suspended.
export class Runner {
  constructor(task) {
    this.task=task;
    this.dt=task.dt ?? task.model?.opt.timestep ?? 1;
    this.log=new CallLog();
    this.clear();
  }
  clear(){
    this.it?.return?.();
    this.it=null;
    this.values=[];
    this.visited=[];
    this.ops=[];
    this.sequence=0;
    this.completed=false;
    this.event=null;
    this.done=false;
    this.count=0;
    this.elapsed=0;
    this.hold=0;
  }
  reset(seed){
    this.clear();
    this.task.reset(seed);
  }
  next(){
    if(this.done)return false;
    if(!this.it)this.it=this.task.tick();
    const {done,value}=this.log.next(this.it);
    if(done){
      this.it=null;
      this.done=!!value;
      this.count++;
      this.completed=true;
      return false;
    }
    if(!value||!Number.isInteger(value.line)||value.line<0||value.line>=this.task.lines.length)
      throw new Error('Missing executable line');
    if(!this.sequence||this.completed){
      this.ops=[];this.sequence++;
      this.completed=false;
    }
    this.event=value;
    const text=String(value.value??'');
    this.ops.push(this.log.emit(value.line,text));
    this.values[value.line]=text;
    this.visited[value.line]=this.sequence;
    this.hold=value.hold||0;
    return true;
  }
  step(){
    this.elapsed=this.hold=0;
    if(!this.next()&&!this.done)this.next();
  }
  advance(seconds,mode){
    if(this.done)return;
    const slow=mode==='trace',t=seconds*(slow?1:Number(mode));
    this.elapsed+=t;
    if(!slow&&this.task.paceByEvent){
      // A command may hold for one or many solver steps. Only advance
      // through completed calls, preserving sensor and decision stops.
      for(let i=0;i<512&&!this.done&&this.elapsed>=this.hold;i++){
        this.elapsed-=this.hold;
        this.hold=0;
        this.next();
      }
      return;
    }
    const intro=this.task.lineDelay?.();
    if(slow||intro||this.dt>=.18){
      const delay=slow?.52:(intro||this.dt/this.task.lines.length);
      for(let i=0;i<(slow?1:20)&&!this.done&&this.elapsed>=delay+this.hold;i++){
        this.elapsed-=delay+this.hold;
        this.hold=0;
        // Returning from a generator by itself is not a line of code.
        if(!this.next()&&!this.done)this.next();
      }
      return;
    }
    const ticks=Math.min(100,Math.floor(this.elapsed/this.dt));
    this.elapsed-=ticks*this.dt;
    for(let n=0;n<ticks&&!this.done;n++)while(this.next()){}
  }
  state(){
    return {done:this.done,line:this.event?.line??-1,values:this.values.slice(),
      trace:{seq:this.sequence,complete:this.completed,visited:this.visited.slice(),ops:this.ops.slice()},
      readout:this.task.readout(),time:this.task.time?.()??(this.task.data.time.toFixed(3)+' s')};
  }
}
