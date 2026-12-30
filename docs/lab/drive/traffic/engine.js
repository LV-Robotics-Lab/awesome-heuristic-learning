import {nested} from '../../calls.js';
import {display,pythonLink} from '../engine.js';
import {create} from './roads.js';
import {simulate} from './dynamics.js';
import {highway} from './highway.js';
import {roundabout} from './roundabout.js';

const range=(start,n)=>Array.from({length:n},(_,i)=>start+i);
const test=range(70040000,256);
export const groups={
  highway:[test,range(0,32),range(100,128)],
  roundabout:[test,range(0,32),range(100,128)],
};
export function settings(params){
  const kind=params.get('traffic'),id=params.get('scenario');
  if(!Object.hasOwn(groups,kind))throw Error('Unknown driving task');
  const seed=id&&/^\d+$/.test(id)&&groups[kind].some(g=>g.includes(+id))?+id:test[0];
  return {kind,seed};
}
export async function scripts(signal){
  const names=['highway.js','roundabout.js','roads.js','dynamics.js','random.js','networks.js','engine.js'];
  const entries=await Promise.all(names.map(async name=>{
    const r=await fetch(new URL(name,import.meta.url),{signal});
    if(!r.ok)throw Error('Missing traffic module '+name);
    return [name,await r.text()];
  }));
  return Object.fromEntries(entries);
}

function sourceRows(files,kind){
  const rows=[];
  const skip=kind==='highway'?['ringRaw','ringReward','lateralCost']:['forward','fastRaw','fastReward'];
  for(const file of [kind+'.js','dynamics.js']){
    let fn;
    for(const [i,text] of files[file].split('\n').entries()){
      const head=text.match(/^(?:export )?function\* (\w+)\(/);
      if(head)fn=head[1];
      const m=text.match(/^\s*(.+?;)\s*yield measure\('(\w+)',/);
      if(m&&!skip.includes(m[2]))rows.push({file,fn,key:m[2],line:i+1,code:m[1]});
    }
  }
  // Put each delegate beside its caller in the compact listing. All visits
  // and helper paths still come from actual generator resumptions.
  const section=({fn,key})=>{
    if(fn==='simulate')return key==='apply'?6:key==='sense'?8:10;
    if(fn==='physical')return 7;
    if(fn==='reward')return 9;
    if(fn==='solve')return ['legal','candidate'].includes(key)?1:3;
    if(fn==='project'||fn==='unsafe')return 2;
    return ['choice','braking','faster'].includes(key)?4:0;
  };
  rows.sort((a,b)=>section(a)-section(b));
  const at=new Map(rows.map((row,i)=>[row.key,i]));
  if(at.size!==rows.length||!at.has('choice')||!at.has('return'))throw Error('Unexpected traffic source');
  return {rows,at,lines:rows.map(row=>row.code)};
}

function* decision(s,a){
  const command=yield* nested(s.kind,(s.ring?roundabout:highway)(a));
  s.memory=a.next||[];
  yield* nested('simulate',simulate(s,command));
}
export function experiment(files,options){
  const {kind}=options;
  const task={
    paceByEvent:true,dt:1,language:'JavaScript',raw:files[kind+'.js'],liveSource:true,
    source:pythonLink('policies/'+kind+'.py'),
    ...sourceRows(files,kind),
    configure({seed}){
      if(!groups[kind].some(g=>g.includes(seed)))throw RangeError('Unsupported traffic seed');
      this.options={kind,seed};
      this.reset();
    },
    reset(){
      const s=this.state=create(kind,this.options.seed);
      this.live=this.action=this.origin=null;
      this.plan=[];
      this.turn=this.frame=0;
      this.trail=[[s.ego.x,s.ego.y]];
    },
    *tick(){
      const s=this.state;
      // The controllers never see the map, vehicle IDs or simulator state.
      const a=this.action={obs:s.obs.slice(),memory:s.memory,t:s.t,candidates:[]};
      this.origin={x:s.ego.x,y:s.ego.y,visible:[...s.visible]};
      this.plan=[];
      this.turn++;
      for(const {key,value} of decision(s,a)){
        // The scene can inspect the existing search stack, but never calls
        // a planner again to fill in branches that the driver skipped.
        if(!s.ring){
          if(key==='legal')this.plan.length=value[0];
          else if(key==='candidate')this.plan.push(a.current);
          else if(key==='backup'||key==='best'||key==='choice'){
            this.plan.length=a.current.depth;
            for(let q=a.current;q;q=q.next)this.plan.push(q);
          }
        }
        if(key==='motion'){
          this.frame++;
          this.trail.push([s.ego.x,s.ego.y]);
          if(this.trail.length>4*s.hz+1)this.trail.shift();
        }
        const line=this.at.get(key);
        const hold=key==='return'||(key==='clock'&&s.steps%s.hz!==0)?1/s.hz:0;
        const op={line,value:display(value),hold};
        this.live={key,raw:value,...op};
        yield op;
      }
      return s.done;
    },
    readout(){return []},
    time(){return (this.frame/this.state.hz).toFixed(this.state.ring?2:1)+' / '+this.state.limit+' s'},
  };
  task.configure(options);
  return task;
}
