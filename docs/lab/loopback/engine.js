import {entered,nested} from '../calls.js';
import {release} from './release.js';

export const rewards=['step_rewards','ep_sum','reward_sum'];
const decimal=n=>Math.abs(n)>0&&Math.abs(n)<1e-4?n.toExponential(3):Number(n.toFixed(5)).toString();
export function format(value){
  if(typeof value==='number')return decimal(value);
  if(Array.isArray(value))return '['+value.map(format).join(', ')+']';
  if(typeof value==='boolean')return value?'True':'False';
  return String(value);
}
export function reading(e){
  if(e.key==='prod'){
    const {coord,weight,element}=e.detail;
    return '['+coord+'] '+format(weight)+' × '+format(element)+' = '+format(e.value);
  }
  if(e.key==='total')return '['+e.detail.coord+'] '+format(e.detail.terms)+' → '+format(e.value);
  return format(e.value);
}
export function settings(search){
  const choice=(key,options,fallback)=>options.includes(search.get(key))?search.get(key):fallback;
  const bench=choice('bench',Object.keys(release.tasks),'lander');
  const controller=choice('controller',Object.keys(release.tasks[bench].programs),'static');
  const stress=choice('stress',['clean','round','noise','sticky','shift','ood'],'clean');
  const first=stress==='shift'?201:101;
  const seed=Number(search.get('seed'));
  // Lander 102 has a visible crosswind. All four split members are selectable.
  const fallback=first+(bench==='lander'?1:0);
  return {bench,controller,stress,seed:Number.isInteger(seed)&&seed>=first&&seed<first+4?seed:fallback};
}
export function point(state){
  const {x_pos=0,y_pos=0,y_alt}=state;
  return [x_pos,y_alt??y_pos];
}
function* operation(reading){yield reading}

// Full-speed playback pauses at each reward update and important actuator
// branches. Line and slow modes still stop at every measured operation.
function duration(event){
  const {key,state:s}=event;
  if(rewards.includes(key))return .24;
  if(key==='reuse')return .096;
  if((key==='health'||key==='rho')&&s.step_idx===18)return .5;
  if(s.step_idx===0&&['obs','base','weighted','selected'].includes(key))return .16;
  return 0;
}

export function experiment(backend,options){
  const run={
    paceByEvent:true,dt:.24,language:'Python',liveSource:true,
    configure(next){
      this.options={...next};
      const {bench,controller}=next;
      this.file=release.tasks[bench].programs[controller].split('/').at(-1);
      this.raw=backend.text[this.file];
      this.reset();
      this.lines=this.rows.map(r=>r.code);
    },
    reset(){
      const {bench,controller,stress,seed}=this.options;
      const meta=backend.reset(bench,controller,stress,seed);
      const {rows,weights,against}=meta;
      Object.assign(this,{rows,weights,against});
      this.event={line:-1,key:'init',state:meta.state,other:meta.other};
      this.path=[point(meta.state)];
      this.peerPath=[point(meta.other)];
      this.used=0;
      this.observation=null;
    },
    *tick(){
      for(;;){
        const e=this.event=backend.resume();
        if(e.key==='obs'&&this.options.stress==='noise'){
          const a=e.value;
          const measured={lander:[a[0],a[1]],navigation:[a[4],a[5]],corridor:[0,a[1]],rail:[a[0],0]};
          this.observation={truth:point(e.state),measured:measured[this.options.bench]};
        }
        if(rewards.includes(e.key)){
          this.path.push(point(e.state));this.peerPath.push(point(e.other));
        }
        if(e.key==='reuse')this.used++;
        for(const call of e.calls)entered(call);
        const row={line:e.line,value:reading(e),hold:duration(e)};
        yield* nested(e.owner,operation(row));
        if(e.tick)return e.done;
      }
    },
    time(){
      const {step_idx=-1,horizon}=this.event.state;
      return (step_idx+1)+' / '+horizon;
    },
    readout(){return []},
  };
  run.configure(options);
  return run;
}
