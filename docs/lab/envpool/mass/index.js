import {entered,invoke,nested} from '../../calls.js';
import {cases} from './cases.js';
import {open,tree,methods,reference} from './engine.js';
import {program} from './guide.js';

const rowOf=seed=>cases.find(s=>s.seed===seed)??cases[1];
const fmt=(x,d=4)=>typeof x==='number'?x.toFixed(d):String(x);
const show=(value,n=4)=>Array.isArray(value)?value.map(x=>fmt(x,n)).join('  '):fmt(value,n);
const when=[-1,10,50,100,200,400];

export function experiment(engine,reports,method,t){
  if(!methods.includes(method))throw Error('Unknown Walker controller');
  const {world,code,visual}=engine;
  const {model,mj,data}=world;
  const {ids,guide,lines}=program(method,t,code);
  let spec,metrics,last,checkpoints,measured,sample;
  function reset(seed){
    spec=rowOf(seed);
    engine.begin(method,spec);
    measured={gain:1,active:false,feedback:'',noise:false,weights:null,estimate:null};
    metrics=world.state();sample=null;
    last=null;checkpoints={};
  }
  function status(site,v,extra){
    if(site==='begin'){
      measured.estimate=extra.slice(0,3);measured.weights=extra[3];
      measured.active=measured.noise=v;
      return v?t('Noisy reset','初始有噪声'):t('Clean reset','初始无噪声');
    }
    if(site==='measure'){
      measured.weights=extra;
      measured.estimate=v;
    }
    if(site==='posterior'||site==='measure'){
      return fmt(v[0],5)+'×  ±'+fmt(v[1],5)+'   n='+v[2];
    }
    if(site==='gain'){
      measured.gain=v;measured.active=extra;
    }
    if(site==='trigger'){
      [measured.noise,,measured.active]=v;
      return show(v);
    }
    if(site==='response')measured.active=true;
    if(site==='choose')measured.feedback=v;
    if(site==='obs')return fmt(v[0])+' m   '+fmt(v[1])+' rad   '+fmt(v[8])+' m/s';
    if(site==='command'){
      measured.command=v;
      if(when.includes(metrics.steps-spec.onset)&&measured.estimate){
        checkpoints[metrics.steps-spec.onset]=measured.estimate;
        sample=metrics.steps-spec.onset;
      }
      invoke('data.ctrl.set',()=>data.ctrl.set(v));
    }
    return show(v);
  }
  function* tick(){
    if(metrics.finished)return true;
    sample=null;
    if(metrics.steps===spec.onset){
      invoke('change',()=>world.change());
      metrics=world.state();last='change';
      yield {line:ids.change,value:fmt(metrics.ratio,5)+'×'};
    }
    for(const [key,v,owner,calls,extra] of engine.control(metrics.steps)){
      for(const path of calls)entered(path);
      const stop={line:ids[key],value:status(key,v,extra)};
      last=key;
      // Retain the original Python frame and real calls, including rejected
      // measurements that did not reach the post-update stop.
      if(owner)yield* nested(owner,[stop].values());
      else yield stop;
    }
    const speed=invoke('integrate',()=>world.integrate());
    last='physics';
    yield {line:ids.physics,value:fmt(speed,5)+' m/s'};
    invoke('evaluate',()=>world.evaluate());
    metrics=world.state();last='reward';
    yield {line:ids.reward,value:fmt(metrics.reward,5)+'   ∑ '+fmt(metrics.score,4)};
    return metrics.finished;
  }
  const initial=method==='raw'?'walker.py':method==='threshold'?'review/torso.py':
    method==='fixed'?'inertia/world.py':'inertia/policy.py';
  const source=initial==='walker.py'?
    'https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L807-L906':
    tree+initial;
  function detail(){
    return {mass:{method,seed:spec.seed,...metrics,...measured,checkpoints,sample,last}};
  }
  function readout(){
    const value=metrics.finished&&!metrics.healthy?[t('Fell at','跌倒步数'),String(metrics.steps)]:
      [t('Step','步数'),metrics.steps+' / 1000'];
    return [value,[t('Return','累计奖励'),fmt(metrics.score,3)]];
  }
  function checkpoint(target){
    if(target==='before')return metrics.steps===spec.onset&&last==='reward';
    if(target==='after')return metrics.steps===spec.onset+10&&last==='command';
    if(target==='later')return metrics.steps===spec.onset+50&&last==='command';
    return last==='change';
  }
  const compare=()=>({seed:spec.seed,rows:engine.compare(spec)});
  return {mj,model,data,dt:.008,reset,tick,detail,readout,checkpoint,compare,source,raw:code[initial],
    language:'Python · NumPy',lines,guide,
    visual:{...visual,massFiles:{code,initial,tree},massReports:reports},
    camera:{scene:'walker',target:[0,0,.94],eye:[1.02,-3.25,1.78],fit:1.08,planar:true,follow:true}};
}

export async function load({signal,t,method}){
  const [engine,reports]=await Promise.all([open(signal),reference(signal)]);
  return experiment(engine,reports,method,t);
}
