// The same decision generator drives the two scenes and the numerical checks.
// Only the two 128-bit PCG64 state words per start are stored.
import {invoke,nested} from '../../calls.js';
import {choices} from './choices.js';
import {simulateBox} from './physics.js';
import {trials} from './parameters.js';

export const firstSeed=72000, lastSeed=73023;
export function streamAt(bytes,seed){
  if(!Number.isInteger(seed)||seed<firstSeed||seed>lastSeed)throw Error('Unknown lander start');
  const view=new DataView(bytes,32*(seed-firstSeed),32);
  const word=i=>view.getBigUint64(i,true)+(view.getBigUint64(i+8,true)<<64n);
  return [word(0),word(16)];
}

export function settings(id){
  if(!Number.isInteger(id)||id<0||id>20)throw Error('Unknown landing comparison');
  const c=trials.lunar[id===18?'tuned':'contact'].config;
  return {
    mask:id<16?id:id===17?2:id===18?0:15,
    gain:id===20?.35:c.hover_y_gain,
    vx:c.angle_vx_gain,band:c.engine_deadband,
    flip:id===19?1:id===16||id===17?2:0
  };
}
const {abs,min,max}=Math;
const fmt=x=>x.toFixed(4);
const at=(line,value)=>({line,value});
const bits=n=>n.toString(2).padStart(4,'0');

export function ship(kernel,stream,variant){
  const env=simulateBox(kernel,'lunar',stream);
  env.variant=variant;
  env.config=settings(variant);
  env.firstRule=env.firstSide=env.firstFlip=-1;
  return env;
}

// Only the diagnostic witness mode can read a path chosen with hindsight.
// For every disagreement, recompute all possible decisions from the current state.
function ballot(both,one,low,a,turn,lift){
  const map=new Map();
  for(let mask=0;mask<16;mask++){
    const u=invoke('mask_action',()=>{
      if(both&&(mask&1))return 0;
      if(one&&(mask&2))return a<0?3:1;
      const h=low&&(mask&8)?lift+.04:lift;
      const r=low&&(mask&4)?.55*turn:turn;
      return h>abs(r)&&h>.05?2:r<-.05?3:r>.05?1:0;
    });
    if(!map.has(u))map.set(u,mask);
  }
  return map;
}

export function* decide(env){
  const i=env.steps,c=env.config;
  const [x,y,vx,vy,a,w,L,R]=env.state;
  yield at(1,[x,y,vx,vy,a,w].map(fmt).join(' ')+'   '+L+' '+R);
  const {gain,vx:k,band,flip}=c;
  let mask=c.mask;
  yield at(2,bits(mask)+'  '+[gain,k,band,flip].join('  '));
  const target=invoke('clip',()=>max(-.4,min(.4,.5*x+k*vx)));
  yield at(3,fmt(target));
  let turn=.5*(target-a)-w;
  yield at(4,fmt(turn));
  let lift=gain*(.55*abs(x)-y)-.5*vy;
  env.approach=lift;
  yield at(5,fmt(lift));
  if(L||R){turn=-w;lift=-.65*vy}
  yield at(6,(L||R?'True':'False')+'  '+fmt(turn)+'  '+fmt(lift));
  const both=!!(L&&R),one=L!==R&&abs(a)>.05;
  if(one&&env.firstSide<0)env.firstSide=i;
  yield at(7,both+'  '+one);
  const near=y<.2&&abs(vx)<.08&&abs(a)<.1;
  if((both||one||near)&&env.firstRule<0)env.firstRule=i;
  yield at(8,String(near));
  if(env.path){
    const options=invoke('allowed',()=>ballot(both,one,near,a,turn,lift));
    yield at(9,'u ∈ {'+[...options.keys()].join(', ')+'}');
    const j=env.choice;
    const action=options.size>1?Number(env.path[env.choice++]):options.keys().next().value;
    mask=options.get(action);
    if(mask==null)throw Error('Recorded branch unavailable at step '+i);
    yield at(10,(j===env.choice?'=':'['+j+'] →')+' '+action+'   '+bits(mask));
  }
  const line=(n,value)=>at(n+(env.studyPath?2:0),value);
  let u;
  if((mask&1)&&both){
    u=0;
    yield line(9,'u = 0');
  }else if((mask&2)&&one){
    u=a<0?3:1;
    yield line(10,'u = '+u);
    if(flip===2||(flip===1&&env.firstFlip<0)){
      if(env.firstFlip<0)env.firstFlip=i;
      u=4-u;
      yield line(11,'u = '+u);
    }
  }else{
    if((mask&4)&&near){turn*=.55;yield line(12,fmt(turn))}
    if((mask&8)&&near){lift+=.04;yield line(13,fmt(lift))}
    u=lift>abs(turn)&&lift>band?2:turn< -band?3:turn>band?1:0;
    yield line(14,'u = '+u);
  }
  env.pending=u;
  yield line(15,'u = '+u);
  return u;
}

export function comparison(kernels,stream,id,seed){
  const pair=[ship(kernels[0],stream,15),ship(kernels[1],stream,id===21?15:id)];
  if(id===21){
    if(!Object.hasOwn(choices,seed))throw Error('No witness for this start');
    pair[0].studyPath=pair[1].studyPath=true;
    pair[1].path=choices[seed];
    pair[1].choice=0;
  }
  return {key:'lunar',pair,steps:0,done:false,focus:0,firstSplit:-1,phase:'reset'};
}

export function* pairStep(run){
  const [left,right]=run.pair;
  for(const [i,e] of run.pair.entries()){
    if(e.done)continue;
    run.phase='read';
    run.focus=i;
    yield at(0,(i?'B':'A')+'  t = '+e.steps);
    yield* nested(i?'B.decide':'A.decide',decide(e));
  }
  if(run.firstSplit<0&&!left.done&&!right.done&&left.pending!==right.pending)run.firstSplit=run.steps;
  run.phase='ready';
  run.focus=-1;
  const offset=right.path?2:0;
  const cue=run.firstSplit===run.steps||left.firstRule===run.steps;
  yield {...at(16+offset,run.pair.map((e,i)=>(i?'B':'A')+' '+(e.pending??'—')).join('  ·  ')),hold:cue?.85:0};
  for(const [i,e] of run.pair.entries()){
    if(!e.done)invoke(i?'B.step':'A.step',()=>e.step(e.pending));
  }
  if(right.path&&right.done&&right.choice!==right.path.length)throw Error('Incomplete witness');
  run.steps++;run.done=left.done&&right.done;run.phase='moved';
  yield {...at(17+offset,run.pair.map((e,i)=>(i?'B':'A')+' '+e.score.toFixed(2)).join('  ·  ')),hold:cue?.74:.02};
  return run.done;
}
