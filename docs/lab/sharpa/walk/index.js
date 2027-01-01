import {original} from '../../upstream.js';
import {loadPy312} from '../../py312.js';
import {nested,entered,invoke} from '../../calls.js';
import {world,asset} from './world.js';
import {policies} from './policies.js';
import {explanation} from './guide.js';

export const repo='HaoFangHowFun/sharpa_wave_locomotion';
export const revision='9f28473aea67b2cacf35610435ca9c7add3c706b';
export function pathOf(id){
  if(!Object.hasOwn(policies,id))throw Error('Unknown policy');
  return id==='F3'?'freeze/nominal/policy.py':'experiments/runs/'+id+'.py';
}
const fmt=(v,d=4)=>Number(v).toFixed(d);
const row=(v,d)=>v.map(x=>fmt(x,d)).join('  ');
const selected=v=>[0,7,11,15,20].map(i=>v[i]);
function short(key,x){
  if(typeof x==='boolean')return String(x);
  if(typeof x==='number')return key==='row'?String(x):fmt(x,6);
  if(x.length===29)return 'xyz '+row(x.slice(0,3),5)+' · wxyz '+row(x.slice(3,7),4);
  if(x.length===22)return row(selected(x),4)+' rad';
  return row(x,4);
}

export async function interpreter(signal){
  const [py,bridge]=await Promise.all([loadPy312(),asset('bridge.py.txt',signal)]);
  return async gait=>{
    const path=pathOf(gait),[digest,size]=policies[gait];
    const buf=await original({repo,sha:revision,path,file:'sharpa-walk-'+gait+'.py',digest,signal,timeout:15000});
    if(buf.byteLength!==size)throw Error('Policy length mismatch');
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(buf);
    const scope=py.runPython('{}');
    scope.set('_walk_src',raw);
    py.runPython(bridge,{globals:scope});
    const [labels,params]=JSON.parse(scope.get('_walk_listing'));
    const [init,begin,next,finish]=['_reset_walk','_begin_walk','_next_walk','_finish_walk'].map(k=>scope.get(k));
    function* perform(obs){
      begin(JSON.stringify(obs));
      for(;;){
        const [index,tag,result,calls]=JSON.parse(next());
        for(const call of calls)entered(call);
        yield {index,tag,result};
        if(tag==='return')return JSON.parse(finish());
      }
    }
    function dispose(){for(const proxy of [init,begin,next,finish,scope])proxy.destroy()}
    return {init,perform,dispose,labels,params,raw,source:'https://github.com/'+repo+'/blob/'+revision+'/'+path};
  };
}

// The offline comparison uses these same functions and the same interpreter.
export function assemble({w,policy,options,zh,observe,withMeshes=true}){
  const t=(en,cn)=>zh?cn:en;
  const {gait,mu,draw}=options,open='AB'.includes(gait[0]);
  const {labels,params,raw,source}=policy;
  const lines=['obs = observe(env)',...labels.map(([label])=>label),
    'env.data.ctrl[:] = validate(action)', 'mj_step(nstep=10)  →  mj_forward()',
    'loads, clearance = measure(env)', 'if fault or tick == 1000: score()'];
  const guide=explanation(t,gait,labels,params);
  if(guide.notes.length!==lines.length)throw Error('Statement explanation mismatch');
  const base=1+labels.length;
  let info,draft,scored;
  const path=new Float32Array(2002);
  function reset(){
    policy.init();
    w.reset(mu);
    info=w.stats();draft={};scored=0;
    path[0]=info.com[0];path[1]=info.com[1];
    observe?.(w.sample());
  }
  function* decide(obs){
    const iterator=policy.perform(obs);
    for(;;){
      const progress=iterator.next();
      if(progress.done)return progress.value;
      const {index,tag,result}=progress.value;
      if(['yaw','self.filtered','turn','t','a','row','u','h','rear','rh','b','p','f'].includes(tag))draft[tag]=result;
      if(['d','d+','target','target+','return'].includes(tag)){
        draft.vector=selected(result);draft.type=tag;
      }
      draft.at=tag;
      yield {line:1+index,value:short(tag,result)};
    }
  }
  function* ground(action){
    invoke('validate',()=>w.accept(action));
    draft.accepted=true;
    yield {line:base,value:row(selected(action),4)+' rad'};
    // Ground.step holds one target over all ten physics steps. The current
    // contact geometry is refreshed only at the end of that upstream call.
    const frame=w.advance();
    path[2*frame.tick]=frame.com[0];path[2*frame.tick+1]=frame.com[1];
    info={...frame,x:frame.com[0]-frame.origin[0],dy:frame.com[1]-frame.origin[1],
      result:'sampling',y:info.y,contacts:[],force:[],first:info.first,second:info.second};
    yield {line:base+1,value:fmt(w.time(),3)+' s  ·  x '+fmt(100*info.x,2)+' cm'};
  }
  function* tick(){
    const input=invoke('observe',w.observe);
    draft={};
    yield {line:0,value:fmt(input.time,3)+' s · y '+fmt(input.qpos[1]*100,3)+' cm'};
    const action=yield* nested('Policy.act',decide(input));
    yield* nested('Ground.step',ground(action));
    info=invoke('measure',w.measure);
    yield {line:base+2,value:row(info.force,2)+' N  ·  z '+fmt(1000*info.z,2)+' mm'};
    const end=invoke('stop_test',w.verdict)!=='running';
    if(!end)scored=info.tick;
    observe?.(w.sample());
    yield {line:base+3,value:end?info.result+' · '+fmt(info.x,5)+' m':'false · '+info.tick+' / 1,000'};
    return end;
  }
  function readout(){
    return [[t('Advance','前进'),fmt(info.x*100,2)+' cm'],
      [t('Peak drift','最大横偏'),fmt(info.y*100,2)+' cm']];
  }
  function checkpoint(){
    if(scored===0||scored!==info.tick)return false;
    if(gait==='F3'&&options.setting==='81')return info.force.reduce((a,b)=>a+b,0)<.1;
    return scored>=500;
  }
  const detail=()=>({...w.frame(),walk:{...info,draft,path:path.slice(0,2*(info.tick+1))}});
  reset();
  return {observationOnly:true,visual:{...(withMeshes?w.visual():{}),zh,gait,mu,draw,open,fast:w.fast},
    lines,guide,raw,source,language:'Python · '+gait,camera:{scene:'sharpa-walk'},
    dt:.01,time:()=>fmt(w.time(),2)+' s',reset,readout,tick,detail,
    sampleIndex:()=>scored,checkpoint};
}

export async function load({zh,options,signal,observe}){
  // Bootstrap the verified Python runtime only after the model fetch has
  // finished. Its loader temporarily handles fetch inside this worker.
  const w=await world(signal);
  signal.throwIfAborted();
  const create=await interpreter(signal),policy=await create(options.gait);
  signal.throwIfAborted();
  return assemble({w,policy,options,zh,observe});
}
