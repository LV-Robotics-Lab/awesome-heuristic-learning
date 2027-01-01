import {isCross} from './cross/robots.js';
import {entered,nested} from '../calls.js';
import {session} from './runtime.js';
import {source} from './world.js';
import {listing} from './guide.js?v=x291';

const f=(x,n=3)=>Number(x).toFixed(n);
const advanceCount=ev=>ev.calls.filter(([p])=>p.endsWith(' › plan.advance')).reduce((v,[,n])=>v+n,0);
function value(ev,t){
  const [a,b,c]=ev.args;
  switch(ev.key){
  case 'E135':return b+t(' frames',' 帧')+' · '+a+' ms';
  case 'C80':return a+t(' frames',' 帧');
  case 'E138':case 'C184':case 'C191':case 'E182':return a?'True':'False';
  case 'E139':return a+' × 72 · '+f(b)+' rad/s';
  case 'C89':return 'n = '+a+' · step = '+b+' · k = '+c;
  case 'C91':return a+' × '+b;
  case 'C93':return '[0, 0, 0]';
  case 'C97':return a+' ms · z = '+f(b)+' m';
  case 'C170':return 'μ = '+f(a);
  case 'C173':return 'phase = '+a+' · advance × '+advanceCount(ev);
  case 'C103':case 'C189':case 'C196':return 'max |q*| = '+f(a)+' rad';
  case 'E143':return f(a)+' · '+f(b)+' rad';
  case 'E149':return 'tick '+a+' · '+b+' + '+c+' ms';
  case 'E151':case 'E157':return f(a)+' rad · '+b+t(' queued',' 条待执行');
  case 'E152':return a+' × 31';
  case 'E154':return '0.50 m/s · '+f(b,1)+'°';
  case 'E158':return f(a,1)+' … '+f(b,1)+' N·m';
  case 'E159':return a+'/4 · '+f(b)+' s · '+f(c)+' rad';
  case 'E161':return a+t(' samples',' 组采样');
  case 'E165':return a+t(' contacts',' 个接触');
  case 'E169':return f(a)+' / '+f(b)+' m';
  case 'E176':return f(a,1)+' mm';
  case 'E178':return f(a,5);
  case 'E188':return 'done = '+a.done+' · '+f(a.normalized_return,5);
  default:throw Error('Unmapped checkpoint '+ev.key);
  }
}

export async function load({zh=false,signal=new AbortController().signal,seed=0,options={}}={}){
  if(['v91-dance','v91-squat_and_reach'].includes(options.rule)){
    const {track}=await import('./v91/index.js');
    return track({zh,signal,seed,options});
  }
  if(options.rule==='booster'){
    const {booster}=await import('./booster/index.js');
    return booster({zh,signal,seed,options});
  }
  if(isCross(options.rule)){
    const {cross}=await import('./cross/index.js');
    return cross({zh,signal,seed,options});
  }
  const t=(en,cn)=>zh?cn:en;
  const code=await session(signal,options.verify);
  const clip=options.rule||'squat_and_reach',mode=options.trial||'official_delay',wall=options.round==='wall';
  const {index,lines,raw,guide}=listing(code.files,t,wall);
  let selected,pending,ev,lag,estimated,score,error,ready,last,step,sim,hit,issued,requested,shove;
  function reset(next=0){
    selected=Number(next);
    pending=code.restart(clip,selected,mode,wall);
    if(pending.key!=='E135')throw Error('X2 reset');
    [lag]=pending.args;
    ready=false;
    shove=requested=hit=last=score=error=ev=estimated=null;
    issued=step=sim=0;
  }
  reset(seed);
  function* event(mark){yield mark}
  function* tick(){
    for(;;){
      ev=pending||code.next();
      pending=null;
      const {key,args:[a],owner,calls,k}=ev;
      const line=index[key];
      if(!Number.isInteger(line))throw Error('Missing X2 statement '+key);
      for(const [path,n] of calls)for(let i=0;i<n;++i)entered(path);
      // Allocate the 20 ms interval over actual suspensions. Only E159
      // advances physics, and the time field always reads mjData.time.
      let hold=0;
      switch(key){
      case 'E138':ready=a;hold=.001;break;
      case 'C97':estimated=a;hold=.001;break;
      case 'C173':hold=.001;break;
      case 'E143':requested=a;break;
      case 'E152':issued=a;break;
      case 'E154':hit=k;shove={angle:ev.args[1],magnitude:.5};break;
      case 'E159':
        sim++;
        hold=[0,ready ? .002 : .004,.005,.005,.002][a];
        break;
      case 'E169':hold=.001;break;
      case 'E176':error=a;break;
      case 'E178':score=a;break;
      case 'E182':step=k+1;hold=.002;break;
      case 'E188':last=a;step=a.steps;score=a.normalized_return;break;
      }
      yield* nested(owner,event({line,value:value(ev,t),hold}));
      if(key==='E182'&&!a&&step<500)return false;
      if(key==='E188')return true;
    }
  }
  function readout(){
    return [[t('Return','回报'),score===null?'–':f(score,4)],
      [t('Body error','位置误差'),error===null?'–':f(error,1)+' mm'],
      [t('Lag est / true','估计 / 实际延迟'),(estimated===null?'–':estimated)+' / '+lag+' ms']];
  }
  function detail(){
    const d=code.snapshot(),ref=code.data.qpos.subarray(38);
    return {x2:{key:ev?.key||null,k:ev?.k??0,seed:selected,lag,estimated,step,sim,issued,hit,
      pushAt:mode==='push'?(ev??pending).pushAt:null,available:(ev??pending).nframes,
      active:ready,score,error,requested,shove,revision:82,contacts:d.ncon,leftKnee:[d.q[10],d.ctrl[3],ref[10]],
      result:last}};
  }
  return {
    model:{},mj:code.mj,data:code.data,visual:code.art||{},dt:.02,prime:true,paceByEvent:true,
    lines,raw,guide,language:'Python + C',source,camera:{scene:'x2',zh,clip,mode,wall,body:'AgiBot X2 Ultra'},
    reset,tick,detail,readout,
    time:()=>f(code.data.time)+' s',result:()=>last,
    atDecision:k=>ev?.key==='E143'&&ev.k>=k,checkpoint:()=>hit!==null,
    snapshot:code.snapshot,used:code.used,versions:code.versions,dispose:code.dispose
  };
}
