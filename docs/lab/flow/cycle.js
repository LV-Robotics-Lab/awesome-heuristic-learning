import {CallLog} from '../calls.js';

// Keep all controller and solver operations for the latest decision.
// A solver may yield partial fields many times for a single source line.
export class CycleLog extends CallLog{
  constructor(name){
    super();
    this.name=name;
    this.packet={seq:0,complete:false,ops:[],visited:[]};
  }
  next(iterator){return super.next(iterator,this.name)}
  record(event,t,complete){
    const p=this.packet;
    if(p.seq!==t+1){p.ops=[];p.seq=t+1}
    p.complete=complete;
    p.visited[event.line]=p.seq;
    p.ops.push(this.emit(event.line,event));
  }
}
