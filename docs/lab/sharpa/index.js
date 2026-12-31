import {world,loadFile} from './world.js';
import {runtime} from '../jepa2265/source.js';
import {nested,entered,invoke} from '../calls.js';
import {explanation} from './guide.js';

const sha='0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59';
const code='https://github.com/HaoFangHowFun/heuristic_learning_for_simple_grasp/blob/'+sha+'/';
const bridgeSHA='d9997e84b6d9959a4f6a16744838a2a937706e36257b7c06c282415441682309';
const f=(x,k=3)=>Number(x).toFixed(k);
const format=(x,k)=>x.map(v=>f(v,k)).join('  ');
const fingers=u=>[12,15,19,25].map(i=>u[i]);
const position=u=>u.slice(0,3);
const summarize=u=>'v = '+format(position(u))+' m/s  ·  q = '+format(fingers(u))+' rad';
function display(value){
  if(Array.isArray(value)){
    if(value.length===28)return summarize(value);
    if(value.length===22)return format([6,9,13,19].map(i=>value[i]))+' rad';
    return format(value,5);
  }
  if(typeof value==='object')return Object.keys(value).length+' · '+Object.entries(value).slice(0,4).map(([k,v])=>k+' '+v).join('  ');
  return f(value,6);
}
export async function load({zh,signal,options={},observe}){
  const archived=options.wave==='201',version=archived?'201':'479',t=(en,cn)=>zh?cn:en;
  const [w,py,raw,bridge]=await Promise.all([world(signal,options.accelerate!==false),runtime(),
    loadFile(version+'.py.txt',signal),loadFile('bridge.py.txt',signal,bridgeSHA)]);
  signal.throwIfAborted();
  py.globals.set('_wave_source',raw);
  py.runPython(bridge);
  const [indexes,constants]=JSON.parse(py.globals.get('_wave_listing'));
  const begin=py.globals.get('_wave_begin'),resume=py.globals.get('_wave_next');
  const python=raw.split('\n'),lines=indexes.map(n=>python[n-1].trimStart());
  const n=lines.length,hardware=['apply(u)','for i in range(10):','    drive_wrist(u[:6])',
    '    mj_step(m, d)','    mj_forward(m, d)','    height, force, on_table = measure()','    if status != "running": break'];
  lines.push(...hardware);
  const guide=explanation(t,archived,constants);
  if(guide.notes.length!==lines.length)throw Error('Missing line note');
  let pending,which=0,frame,moved;
  function reset(){
    w.reset();
    pending=null;which=0;frame=w.frame();moved=w.state();
    observe?.(w.sample(),false);
  }
  function* policy(){
    begin(w.time());
    for(let i=0;i<n;i++){
      const [j,value,calls,next]=JSON.parse(resume());
      if(j!==i)throw Error('Unexpected policy branch');
      for(const tag of calls)entered(tag);
      pending=next;
      yield {line:i,value:display(value)};
    }
    return JSON.parse(resume());
  }
  function* advance(u){
    invoke('apply',()=>w.accept(u));pending=null;
    observe?.(w.sample(),true);
    yield {line:n,value:format(fingers(u))+' rad'};
    for(let i=0;i<10;i++){
      which=i+1;
      yield {line:n+1,value:which+' / 10'};
      invoke('drive_wrist',w.wrist);
      yield {line:n+2,value:format(Array.from(w.ref.subarray(0,3)),5)+' m'};
      w.integrate();
      yield {line:n+3,value:f(w.time(),3)+' s'};
      w.forward();
      frame=w.frame();
      yield {line:n+4,value:'z = '+f(frame.pos[w.cube*3+2]*1000,2)+' mm'};
      w.update();moved=w.state();
      observe?.(w.sample(),false);
      yield {line:n+5,value:f(moved.h*1000,2)+' mm  ·  '+f(moved.fz,4)+' N  ·  '+(moved.table?'True':'False')};
      const status=w.status();
      yield {line:n+6,value:status};
      if(status!=='running')return true;
    }
    return false;
  }
  function* tick(){
    which=0;
    const u=yield* nested('Policy.act',policy());
    return yield* nested('Lift.step',advance(u));
  }
  function readout(){
    return [[t('Lift','举升'),f(moved.h*1000,Math.abs(moved.h)<.001?3:1)+' mm'],[t('Hand Fz','手指竖向力'),f(moved.fz,3)+' N']];
  }
  const detail=()=>({...frame,waveInfo:{...moved,which,pending,command:Array.from(w.command),
    time:w.time(),integrated:w.integrated(),fresh:w.fresh()}});
  reset();
  return {observationOnly:true,visual:{...w.shapes(),zh,version,fast:w.fast},guide,lines,raw,
    language:'Python · '+version,source:code+(archived?'experiments/201':'freeze/nominal')+'/policy.py',
    camera:{scene:'sharpa'},dt:.01,time:()=>f(w.time(),3)+' s',reset,readout,tick,detail,
    sampleIndex:()=>moved.steps,checkpoint:()=>moved.steps>=(archived?685:624)};
}
