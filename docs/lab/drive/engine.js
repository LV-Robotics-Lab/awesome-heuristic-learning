import {release} from './source.js';
import {nested} from '../calls.js';
import {frame,policy} from './program.js';
import {reset,step} from './car.js';

export const upstream='ziangit/beating-driving-nns-with-1kb';
export const pythonLink=name=>'https://github.com/'+upstream+'/blob/'+release.commit+'/'+name;
export const tracks=[...Array.from({length:16},(_,i)=>i),...Array.from({length:100},(_,i)=>1000+i)];
export const settings=params=>{
  const n=params.get('track');
  return {seed:n&&/^\d+$/.test(n)&&tracks.includes(+n)?+n:2};
};
export function display(value){
  if(Array.isArray(value))return '['+value.map(display).join(', ')+']';
  if(ArrayBuffer.isView(value))return '['+value.join(', ')+']';
  if(typeof value==='number'&&!Number.isInteger(value)){
    if(value===Math.fround(value))return String(Number(value.toPrecision(9)));
    if(Math.abs(value)<1e-5)return value.toExponential(4);
    return String(Number(value.toFixed(7)));
  }
  return String(value);
}

// Diagnostic only. The driver uses a single connected interval, never this mean.
export function average(row){
  if(!row?.pixels)return;
  let n=0,sum=0;
  for(let i=0;i<48;i++)if(row.pixels[i]>78&&row.pixels[i]<138){n++;sum+=2*i}
  if(n)return sum/n;
}
export function split(row){
  if(!row?.choice||row.bands.length<2||row.mid==null)return false;
  const mean=average(row);
  return mean<row.choice[0]-2||mean>row.choice[1]+2;
}
export async function scripts(signal){
  const files=['program.js','car.js','track.js','engine.js','../air-hockey/random.js'];
  const entries=await Promise.all(files.map(async name=>{
    const response=await fetch(new URL(name,import.meta.url),{signal});
    if(!response.ok)throw Error('Missing driving file '+name);
    return [name,await response.text()];
  }));
  return Object.fromEntries(entries);
}

function sourceRows(files){
  const rows=[];
  for(const file of ['program.js','car.js']){
    let fn;
    for(const [i,text] of files[file].split('\n').entries()){
      const head=text.match(/^(?:export )?function\* (\w+)\(/);
      if(head)fn=head[1];
      const m=text.match(/^\s*(.+?;)\s*yield event\('(\w+)',/);
      if(m)rows.push({file,fn,code:m[1],line:i+1,key:m[2]});
    }
  }
  // Arrange the listing around the delegate sites. Runner records actual
  // visits, including repeated rows, skipped branches and all four wheels.
  const section=({fn,key})=>{
    if(fn==='policy')return key==='length'?2:['estimate','save','output'].includes(key)?4:0;
    if(fn==='trace')return 1;
    if(fn==='steer'||fn==='recover')return 3;
    if(fn==='step')return key==='action'?5:8;
    return fn==='tire'?6:7;
  };
  rows.sort((a,b)=>section(a)-section(b));
  const at=new Map(rows.map((row,i)=>[row.key,i]));
  if(at.size!==rows.length||!at.has('output')||!at.has('return'))throw Error('Unexpected driving source');
  return {rows,at,lines:rows.map(row=>row.code)};
}

function* advance(s,a){
  const controls=yield* nested('policy',policy(a,s.observation,s.t));
  s.memory=a.next;
  yield* nested('step',step(s,controls));
}

export function experiment(api,files,options){
  const task={
    dt:.02,language:'JavaScript',raw:files['program.js'],liveSource:true,
    source:pythonLink('policies/carracing.py'),
    ...sourceRows(files),
    configure({seed}){
      if(!tracks.includes(seed))throw RangeError('Unsupported track seed');
      this.options={seed};
      this.reset();
    },
    reset(){
      const s=this.state=reset(api,this.options.seed);
      s.memory=[0,0,0,0];
      this.live=this.action=null;
      this.turn=0;
      this.trail=[s.state.slice(0,3)];
    },
    *tick(){
      const s=this.state,a=this.action=frame(s.memory,s.t);
      // Pose is used solely to draw the sensor overlay, outside the driver.
      this.origin={pose:s.state.slice(0,3),clock:s.clock};
      this.turn++;
      for(const {key,value} of advance(s,a)){
        if(key==='world'){
          this.trail.push(s.state.slice(0,3));
          if(this.trail.length>125)this.trail.shift();
        }
        const line=this.at.get(key),op={line,value:display(value)};
        this.live={key,raw:value,...op};
        yield op;
      }
      return s.done;
    },
    readout(){return []},
    time(){return this.turn+' / 1000'},
    destroy(){api.road.release()},
  };
  task.configure(options);
  return task;
}
