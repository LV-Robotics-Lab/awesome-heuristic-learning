// A tick is a generator. Each yield is an operation that has actually finished.
// At display speed we finish intervening ticks and stop partway into the next
// one. The line cursor and the values always come from that live iterator.
export class Runner {
  constructor(task) {
    this.task=task;
    this.dt=task.dt ?? task.model?.opt.timestep ?? 1;
    this.clear();
  }
  clear(){
    this.it?.return?.();
    this.it=null;
    this.values=[];
    this.event=null;
    this.done=false;
    this.count=0;
    this.elapsed=0;
    this.hold=0;
    this.order=[];
    this.focus=0;
    this.dwell=0;
  }
  reset(seed){
    this.clear();
    this.task.reset(seed);
  }
  next(){
    if(this.done)return false;
    if(!this.it){
      this.it=this.task.tick();
      this.order=[];
    }
    const {done,value}=this.it.next();
    if(done){
      this.it=null;
      this.done=!!value;
      this.count++;
      return false;
    }
    if(!value||!Number.isInteger(value.line))throw new Error('Missing executable line');
    this.event=value;
    this.order.push(value.line);
    this.values[value.line]=String(value.value??'');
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
    // An image encoder runs once before the per-vote loop. Make that first
    // pass legible at native speed without stretching thousands of votes.
    const intro=this.task.lineDelay?.();
    if(slow||intro||this.dt>=.18){
      const delay=slow?.52:(intro||this.dt/this.task.lines.length);
      for(let i=0;i<20&&!this.done&&this.elapsed>=delay+this.hold;i++){
        this.elapsed-=delay+this.hold;
        this.hold=0;
        if(!this.next()&&!this.done)this.next();
      }
      return;
    }
    this.dwell+=seconds;
    if(this.dwell>.43){this.focus++;this.dwell=0}
    let ticks=Math.min(100,Math.floor(this.elapsed/this.dt));
    if(ticks===0)return;
    this.elapsed-=ticks*this.dt;
    // Finish the previous partial update. Its observed path determines the
    // number of eligible statements, including conditional branches.
    if(this.it){while(this.next()){}}
    while(ticks-->1&&!this.done){while(this.next()){}}
    if(this.done)return;
    const limit=this.order.length||this.task.lines.length;
    const stop=this.focus%limit;
    for(let i=0;i<=stop;i++)if(!this.next())break;
  }
  state(){
    return {done:this.done,line:this.event?.line??-1,values:this.values.slice(),
      readout:this.task.readout(),time:this.task.time?.()??(this.task.data.time.toFixed(3)+' s')};
  }
}
