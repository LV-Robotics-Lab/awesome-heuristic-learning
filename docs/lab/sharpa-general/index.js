import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {entered,invoke,nested} from '../calls.js';
import {world} from './world.js';
import {settings} from './settings.js';
import {guide} from './guide.js';

const policySHA='4a280f28ec2b17baf87f2d0b1a0babd88edb737575a935093ff8798511f99312';
const adapterSHA='ef8594cc570d11761ac7c6f9d2edb66d4c6cde26a346e106831cb87ccfe23b41';
const source='https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp/blob/7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406/freeze/nominal/policy.py';
const pins=[20,21,22,25,26,27,28,33,37,42,44,45,50,51,53,54,57,59,60,64,66,67];
const environment=[-178,-179,-180,-181,-184,-189,-192];
const env=['d.ctrl[:] = u[6:]','for _ in range(SUBSTEPS):','    self.wrist.apply(d, u)',
  '    mj.mj_step(m, d)','    mj.mj_forward(m, d)','    self._measure()','    if self.status != "running": break'];
const f=(n,k=3)=>Number(n).toFixed(k);
const vec=(x,k=3)=>Array.from(x,a=>f(a,k)).join('  ');
function fmt(n,x){
  if(n===20)return String(x);
  if(n===64)return x.join(' ');
  if(n===26)return 'j = '+x;
  if(n===27)return f(x*180/Math.PI,1)+'°';
  if(n===25||n===28)return f(x,2)+' mm';
  if(n===21||n===22)return vec(x,2)+' mm';
  if(n===37||n===45||n===54)return vec(x,4)+' m';
  if(n===50||n===44)return f(x)+' s';
  if(n===51||n===53)return f(x*100,1)+'%';
  if(n===57||n===67)return vec(x.slice(0,3))+' m/s';
  if(n===59)return vec(x)+' rad/s';
  if(n===60||n===42)return vec([5,9,13,18].map(i=>x[i]))+' rad';
  return vec(x)+' rad';
}
export async function policy(signal){
  const [py,raw,shim,envSource]=await Promise.all([runtime(['numpy','scipy']),
    fixed(new URL('policy.py.txt',import.meta.url),policySHA,signal),
    fixed(new URL('bridge.py',import.meta.url),adapterSHA,signal),
    fixed(new URL('lift.py.txt',import.meta.url),'ba7dc76bf6dc2329e1d8d6fd1ea057a36f76d450327fff51162d646e28203255',signal)]);
  py.globals.set('_source',raw);
  py.runPython(shim);
  const [init,reset,begin,resume]=['init','reset','begin','next'].map(k=>py.globals.get('_sg_'+k));
  return {init,reset,begin,resume,raw:raw+'\n# lift.py\n'+envSource};
}
export async function load({zh,options={},signal=new AbortController().signal,observe,python,shared}){
  const t=(a,b)=>zh?b:a;
  const {slot,pose}=settings(null,options);
  const [w,p]=await Promise.all([world(slot,signal,options.fast,shared),python||policy(signal)]);
  signal.throwIfAborted();
  const raw=p.raw,src=raw.split('\n');
  const lines=pins.map(n=>(src[n-1]+(n===54?src[n].trim():'')).trim()).concat(env);
  const description=guide(t);
  if(lines.length!==description.notes.length)throw Error('Missing trace notes');
  p.init(w.meta.body,JSON.stringify(w.meta.parts),w.clouds);
  let visits,yaw,width,first,closingAt;
  const n=pins.length;
  function reset(request){
    w.reset(request?.pose??pose);p.reset();closingAt=null;
    yaw=width=null;visits=[];first=true;
  }
  function* act(){
    p.begin(w.time(),w.ref,w.q,w.pos,w.quat,w.com);
    for(;;){
      const [index,x,calls]=JSON.parse(p.resume());
      if(!index)return x;
      for(const path of calls)entered(path);
      visits.push(index);
      if(index===27)yaw=x;
      if(index===28)width=x;
      if(index===44)closingAt=Math.round(x*1000)+620;
      if(index>=50)first=false;
      yield {line:pins.indexOf(index),value:fmt(index,x)};
    }
  }
  function event(i,value){
    visits.push(environment[i]);
    return {line:n+i,value};
  }
  function* step(u){
    w.accept(u);
    observe?.(w);
    yield event(0,fmt(60,u.slice(6)));
    for(let i=0;i<10;i++){
      yield event(1,(i+1)+' / 10');
      invoke('Wrist.apply',w.wrist);
      yield event(2,vec(w.ref.subarray(0,3),5)+' m');
      invoke('mj_step',w.integrate);
      yield event(3,f(w.time())+' s');
      invoke('mj_forward',w.forward);
      yield event(4,'z = '+f(w.com[2]*1000,2)+' mm');
      invoke('Lift._measure',w.measure);
      const {h,fz,table,status}=w.state();
      yield event(5,f(h*1000,2)+' mm · '+f(fz,3)+' N · '+(table?'True':'False'));
      yield event(6,status);
      if(status!=='running')return true;
    }
    return false;
  }
  function* tick(){
    visits=[];
    const cmd=yield* nested('Policy.act',act());
    return yield* nested('Lift.step',step(cmd));
  }
  function readout(){
    const {h,fz}=w.state();
    return [[t('Lift','抬升'),f(h*1000,1)+' mm'],[t('Hand Fz','手指竖向力'),f(fz)+' N'],
      [t('Width','宽度'),width==null?'—':f(width,1)+' mm']];
  }
  const detail=()=>({...w.frame(),waveInfo:{...w.state(),time:w.time()},sg:{visits,yaw,width,closingAt}});
  reset();
  return {observationOnly:true,visual:{...w.visual(),zh},lines,raw,source,guide:description,language:'Python',
    camera:{scene:'sharpa'},dt:.01,lineDelay:()=>first ? .11 : 0,time:()=>f(w.time())+' s',
    reset,tick,readout,detail,sampleIndex:()=>w.state().steps};
}
