import {CycleLog} from './cycle.js';
import {invoke} from '../calls.js';
// The worker calls each solver with the clock only. Field reads are for display
// and scoring only. A run is one independent instance of mixing-v0.
const cells=102*102;
export class Basin {
  constructor(module,hold){
    this.env=new WebAssembly.Instance(module).exports;
    this.fields=new Float64Array(this.env.memory.buffer,this.env.fields(),4*cells);
    this.hold=hold;
    this.env.reset();
    this.action=null;
    this.total=0;
    this.rewards=[];
  }
  choose(t,word=[1,2],k=Math.floor(t/this.hold)%2){
    this.action=word[k];
    return k;
  }
  solve(n){
    if(!invoke('this.env.run',()=>this.env.run(this.action,n)))throw Error('Pressure solver did not converge');
  }
  score(r=invoke('this.env.reward',()=>this.env.reward())){
    this.total+=r;
    this.rewards.push(r);
    return r;
  }
  snapshot(){
    // Render the interior at full resolution, with the origin at bottom left.
    const dye=new Float32Array(10000);
    for(let i=1;i<=100;++i)
      for(let j=1;j<=100;++j)dye[100*(100-j)+i-1]=this.fields[i*102+j];
    return {action:this.action,dye,total:this.total,delta:-this.env.reward()};
  }
}

export const lines=[
  'word = (1, 2)',
  'D = 4',
  'score = 0',
  'for t in range(100):',
  '    k = (t // D) % 2',
  '    a = word[k]',
  '    _, r, *_ = env.step(a)',
  '    score += r'
];

export class Pair {
  constructor(module,other){
    this.paper=new Basin(module,4);
    this.other=new Basin(module,other);
    this.both=[this.paper,this.other];
    this.trace=this.episode();
    this.log=new CycleLog('episode');
    this.done=false;
    this.updates=0;
    this.t=0;
    this.event={line:-1};
    this.values=[];
    this.ms=0;
  }
  *episode(){
    const {paper:basin,other}=this;
    const word=[1,2];
    yield {line:0,value:'('+word.join(', ')+')'};
    basin.hold=4;
    yield {line:1,value:basin.hold};
    basin.total=0;
    yield {line:2,value:basin.total};
    for(let t=0;t<100;t++){
      this.t=t;
      yield {line:3,value:t};
      const k=invoke('Math.floor',()=>Math.floor(t/basin.hold))%2;
      yield {line:4,value:k};
      invoke('basin.choose',()=>basin.choose(t,word,k));
      invoke('other.choose',()=>other.choose(t,word));
      yield {line:5,value:basin.action};
      // One env.step holds the same action for 250 solver updates. Yield
      // between blocks for smooth live frames without changing the inputs.
      let r=null,ref=null;
      for(let batch=0;batch<25;batch++){
        invoke('basin.solve',()=>basin.solve(10));
        invoke('other.solve',()=>other.solve(10));
        this.updates+=10;
        if(batch===24){
          r=invoke('basin.env.reward',()=>basin.env.reward());
          ref=invoke('other.env.reward',()=>other.env.reward());
        }
        yield {line:6,value:r,progress:(batch+1)*10};
      }
      invoke('basin.score',()=>basin.score(r));
      invoke('other.score',()=>other.score(ref));
      yield {line:7,value:basin.total};
    }
  }
  next(){
    if(this.done)return;
    const item=this.log.next(this.trace);
    if(item.done){this.done=true;return}
    this.event=item.value;
    this.log.record(this.event,this.t,this.event.line===7);
    // Fast-forward can cross several lines in one paint. Keep every last
    // assignment so inspection works even for lines between two frames.
    this.values[this.event.line]=this.event;
    if(this.event.line===7&&this.t===99)this.done=true;
  }
  line(){
    this.ms=0;
    this.next();
    while(!this.done&&this.event.line===6&&this.event.progress<250)this.next();
  }
  advance(ms){
    this.ms+=ms;
    // The four decision lines and the 25 solver blocks occupy 0.5 s together.
    for(let n=0; n<64&&!this.done; n++){
      const delay=this.event.line===6?12:this.event.line<0?0:this.event.line<3?110:50;
      if(this.ms<delay)break;
      this.ms-=delay;
      this.next();
    }
  }
  snapshot(){
    return {execution:this.log.packet,t:this.t,values:this.values,event:this.event,done:this.done,updates:this.updates,
      completed:this.paper.rewards.length,fields:this.both.map(b=>b.snapshot())};
  }
}
