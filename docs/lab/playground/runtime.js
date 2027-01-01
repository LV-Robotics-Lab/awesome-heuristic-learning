import {cfg,race} from './engine.js';
import {sin,cos,atan2} from './trig.js';
import {factories} from './programs.js';
import {groups,tracks,pin,sources} from './originals.js';

export {cfg,groups,tracks,pin,sources};
export const project='https://github.com/notwoguge-dev/hl-playground';
export const original=path=>project+'/blob/'+pin+'/'+path;
export const root=project+'/tree/'+pin;
async function check(bytes,metadata){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(bytes.byteLength!==metadata.bytes||
    Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==metadata.sha)
    throw Error('SHA-256 · '+metadata.path);
}
export async function unpack(stage,bytes){
  const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await check(raw,tracks[stage]);
  return JSON.parse(new TextDecoder().decode(raw));
}
export async function courses(stage,signal){
  const response=await fetch(new URL(tracks[stage].asset,import.meta.url),{signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  const scenes=await unpack(stage,await response.arrayBuffer());
  await Promise.all(['engine',...groups[stage]].map(key=>{
    const src=sources[key];
    return check(new TextEncoder().encode(src.code),src);
  }));
  return scenes;
}

// Only the three angle functions differ. This never mutates the host Math object.
const reference=Object.freeze(Object.assign(Object.create(Math),{sin,cos,atan2}));
const path=(key,fn)=>key==='engine'?(fn==='race'?['race']:['race',fn]):
  (fn==='step'?['race','step']:['race','step',fn]);

// A Lane owns one controller closure and one suspended copy of the published race.
// Only its current sensor interval is traced. The trail holds past positions.
export class Lane{
  constructor(scene,key,record=false,device=false){
    this.numeric=device?Math:reference;
    this.device=device;
    this.key=key;
    this.trail=[];
    this.travel=[0,0];
    this.pending=[];
    this.count=0;
    this.done=false;
    this.generator=race(scene,factories[key](this),record,this);
  }
  math(row,fn,...args){
    const value=this.numeric[fn](...args);
    this.pending.push({row,fn:'Math.'+fn,args,value,caller:this.key==='Once'&&row===1?'limit':'step'});
    return value;
  }
  *test(row,condition){
    yield this.item(row,'test',{condition:!!condition});
    return condition;
  }
  item(row,kind,values,fn='step',end=row,key=this.key){
    const event={key,row,end,kind,fn,values,path:path(key,fn),calls:this.pending,order:++this.count};
    this.pending=[];
    if(key===this.key){
      if(fn==='step'&&kind==='return'){
        this.now.command=values.result;
        this.lastCommand=event;
      }
      if(kind==='write')Object.assign(this.locals,values);
    }
    return event;
  }
  engine(row,kind,values,fn='race',end=row){
    const state=this.now;
    if(kind==='bounds')Object.assign(state,values);
    if(kind==='valid')state.valid=values.ok;
    if(kind==='motorL')state.nextLeft=values.l;
    if(kind==='motorR')state.nextRight=values.r;
    if(kind==='integrate')this.increment=values;
    if(kind==='motion'){
      this.travel[0]+=this.increment.dl;
      this.travel[1]+=this.increment.dr;
      // Integration has completed. Never draw the previous sample as a new reading.
      state.after=values;
    }
    return this.item(row,kind,values,fn,end,'engine');
  }
  axle(i,t,x,y,yaw,left,right,at){
    this.events=[];
    this.rows=new Map();
    this.locals={};
    this.now={i,t,x,y,yaw,left,right,at};
    this.trail.push({x,y});
    return this.engine(30,'axle',{t,x,y,segment:at.segment,e:at.e,s:at.s},'project');
  }
  probe(x,y,at){
    this.now.probe={x,y,...at};
    return this.engine(31,'probe',{x,y,segment:at.segment,sensor:at.e},'project');
  }
  get tick(){return this.now.i+Number(!!this.now.after)}
  get pose(){return this.now.after||this.now}
  next(){
    if(this.done)return this.active;
    const {value,done}=this.generator.next();
    if(done){
      this.result=value;
      this.done=true;
      const {reason,time,rms,peak,eta,steps}=value.metrics;
      this.active=this.engine(49,'end',{reason,time,rms,peak,eta,steps},'race',51);
    }else this.active=value;
    const e=this.active;
    const id=e.key+'.'+e.row;
    e.repeat=(this.rows.get(id)?.repeat||0)+1;
    this.rows.set(id,e);
    this.events.push(e);
    return e;
  }
  // Stop on the actual function entry/return. Terminal samples never call step.
  reach(tick,kind){
    while(!this.done){
      const e=this.next();
      if(this.now.i>=tick&&e.kind===kind&&e.fn==='step')break;
    }
  }
  run(){
    while(!this.done)this.next();
    return this.result;
  }
}

export class Pair{
  constructor(scene,a,b,device=false){
    this.scene=scene;
    this.lanes=[new Lane(scene,a),new Lane(scene,b,false,device)];
    for(const lane of this.lanes)lane.reach(0,'entry');
    this.focus=0;
  }
  get done(){return this.lanes.every(x=>x.done)}
  get active(){return this.lanes[this.focus]}
  get tick(){return Math.max(...this.lanes.map(x=>x.tick))}
  line(){
    if(this.done)return;
    if(this.active.done)this.focus=1-this.focus;
    const other=this.lanes[1-this.focus];
    const event=this.active.next();
    if(event.fn==='step'&&event.kind==='return'&&!other.done&&other.now.i===this.active.now.i&&!other.now.command)
      other.reach(this.active.now.i,'return');
    // The other car never leads the inspected one or makes another move after stopping.
    if(!other.done&&other.tick<this.active.tick)other.reach(this.active.tick,'entry');
  }
  step(kind='return'){
    if(this.done)return;
    const target=this.tick+1;
    for(const lane of this.lanes)lane.reach(target,kind);
  }
}
