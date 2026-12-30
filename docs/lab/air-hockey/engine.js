import {tick,reset,DT,LIMIT} from './kernel.js';
import {upstream} from './upstream.js';

export const kinds=['improved','initial','random'];
export const repo='https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey';
export const path=name=>'hl_benchmark/'+name;
export const pythonLink=name=>repo+'/blob/'+upstream.commit+'/'+path(name);

export function settings(params){
  const kind=params.get('hockey'),raw=params.get('hockeySeed');
  const seed=raw!==null&&/^\d+$/.test(raw)?Number(raw):10;
  return {kind:kinds.includes(kind)?kind:'improved',seed:seed<20?seed:10};
}

export function number(n){
  return abs(n)>0&&abs(n)<1e-5?n.toExponential(3):Number(n.toFixed(6)).toString();
}
const {abs}=Math;

export function display(value){
  if(Array.isArray(value))return '['+value.map(display).join(', ')+']';
  if(typeof value==='number')return number(value);
  return String(value);
}

export async function scripts(signal){
  const entries=await Promise.all(['kernel.js','random.js','bearing.js'].map(async name=>{
    const response=await fetch(new URL('./'+name,import.meta.url),{signal});
    if(!response.ok)throw Error('Missing air-hockey file '+name);
    return [name,await response.text()];
  }));
  return Object.fromEntries(entries);
}

function sourceRows(source,kind){
  const rows=[];
  let fn;
  for(const [i,text] of source.split('\n').entries()){
    const head=text.match(/^function\* (\w+)\(/);
    if(head)fn=head[1];
    const m=text.match(/^\s*(.+?;)\s*yield mark\('(\w+)',/);
    if(!m||kinds.includes(fn)&&kind!==fn)continue;
    rows.push({code:m[1],key:m[2],line:i+1,fn});
  }
  const at=new Map(rows.map((row,i)=>[row.key,i]));
  if(at.size!==rows.length||!at.has('score'))throw Error('Unexpected air-hockey source');
  return {rows,at};
}

export function experiment(files,options){
  const task={
    dt:DT,language:'JavaScript',liveSource:true,raw:files['kernel.js'],
    configure({kind,seed}){
      this.options={kind,seed};
      this.source=pythonLink(kind==='random'?'policies/base.py':'policies/air_hockey.py');
      Object.assign(this,sourceRows(this.raw,kind));
      this.lines=this.rows.map(row=>row.code);
      this.reset();
    },
    reset(){
      const {kind,seed}=this.options;
      this.state=reset(kind,seed);
      this.trail=[this.state.puck.slice()];
      this.live=null;this.turn=0;this.impact=null;
    },
    *tick(){
      const s=this.state;
      this.turn++;
      for(const event of tick(s)){
        const {key,value}=event;
        if(key==='touch'&&value)this.impact={point:s.puck.slice(),turn:this.turn};
        if(key==='score'){
          this.trail.push(s.puck.slice());
          if(this.trail.length>22)this.trail.shift();
        }
        const line=this.at.get(key);
        const op={line,value:display(value)};
        this.live={key,raw:value,...op};
        yield op;
      }
      return s.goal||s.timeout;
    },
    readout(){return []},
    time(){return this.turn+' / '+LIMIT},
  };
  task.configure(options);
  return task;
}

// Each comparison starts from a new pair of seeded random generators. The
// displayed experiment and its step cursor are never advanced by a table.
export function evaluate(kind,seed){
  const s=reset(kind,seed);
  while(!s.goal&&!s.timeout){
    const cycle=tick(s);
    while(!cycle.next().done){}
  }
  return {kind,seed,goal:s.goal,hits:s.hits,walls:s.walls,score:s.score,steps:s.n};
}
