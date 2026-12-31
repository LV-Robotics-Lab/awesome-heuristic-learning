import {entered,nested} from '../../calls.js';
import {session} from './runtime.js';
import {source} from './world.js';
import {listing} from './guide.js';
import {robots} from './robots.js';

const f=(x,n=3)=>Number(x).toFixed(n);
function display(ev,t){
  const [a,b,c,d]=ev.args;
  switch(ev.key){
  case 'E159':return c+t(' drives',' 路控制')+' · '+a+' ms · '+b+t(' steps',' 步');
  case 'E164':case 'C323':case 'C328':case 'E218':return a?'True':'False';
  case 'E165':return a+' × '+d+' · '+f(b)+' rad/s · '+c+t(' frames',' 帧');
  case 'C237':return a+t(' frames',' 帧');
  case 'C240':return 'n = '+a+' · step = '+b+' · k = '+c;
  case 'C249':case 'C251':return a+' × '+b+(ev.key==='C251'?' · [0, 0, 0]':'');
  case 'C256':return d+' → '+a+' ms + '+c+' ms · z = '+f(b)+' m';
  case 'C309':return 'μ = '+f(a);
  case 'C311':return 'phase = '+a+' · advance × '+
    ev.calls.reduce((v,[name,n])=>v+(name.endsWith(' › plan.advance')?n:0),0);
  case 'C326':case 'C333':case 'C262':return 'max |q*| = '+f(a)+' rad';
  case 'E169':return f(a)+' · '+f(b)+' rad';
  case 'E174':return a+' ms · blocked = '+b;
  case 'E177':return a?t('Send','送达'):t('Packet lost','指令丢失');
  case 'E178':case 'E180':return 'tick '+a+' · '+t('base ','基础 ')+b+' ms · CPU '+c+' ms';
  case 'E182':case 'E188':return f(a)+' rad · '+b+t(' queued',' 条待执行');
  case 'E183':return a+' × '+b;
  case 'E185':return f(c)+' m/s · '+f(b,1)+'°';
  case 'E189':return f(a,1)+' … '+f(b,1)+' N·m';
  case 'E190':return a+'/4 · '+f(b)+' s · '+f(c)+' rad';
  case 'E192':return a+t(' samples',' 组采样');
  case 'E199':return a+t(' contacts',' 个接触');
  case 'E204':return f(a)+' / '+f(b)+' m';
  case 'E212':return f(a,1)+' mm';
  case 'E214':return f(a,5);
  case 'E227':return 'done = '+a.done+' · '+f(a.normalized_return,5);
  default:throw Error('Unknown cross-robot statement '+ev.key);
  }
}

export async function cross({zh,signal,seed,options}){
  const t=(en,cn)=>zh?cn:en;
  const clip=options.rule,level=options.level===0?0:1;
  const mode=options.trial||'official_delay',wall=options.round==='wall';
  const code=await session(signal,clip,level,options.verify);
  const {spec}=code;
  const {index,lines,raw,guide}=listing(code.files,t,clip,spec,level,wall);
  let seedId,pending,ev,lag,age,estimated,sampleAge,score,error,ready,last,step,sim,hit,issued,shove,dropped,loss;
  function reset(next=0){
    seedId=Number(next);
    pending=code.restart(clip,seedId,mode,wall);
    if(pending.key!=='E159')throw Error('Cross-robot reset');
    [lag,,,age]=pending.args;
    ready=false;
    hit=shove=loss=last=score=error=ev=estimated=sampleAge=null;
    issued=dropped=step=sim=0;
  }
  reset(seed);
  function* event(mark){yield mark}
  function* tick(){
    for(;;){
      ev=pending||code.next();
      pending=null;
      const {key,args:[a,b,c],owner,calls,k}=ev;
      const line=index[key];
      if(!Number.isInteger(line))throw Error('Missing cross-robot statement '+key);
      for(const [path,n] of calls)for(let i=0;i<n;++i)entered(path);
      // Distribute the display interval over executed calls. Only E190
      // advances the world. A skipped decision still has four physics steps.
      let hold=0;
      switch(key){
      case 'E164':ready=a;hold=.001;break;
      case 'C256':estimated=a;sampleAge=c;hold=.001;break;
      case 'C311':hold=.001;break;
      case 'E177':if(!a){dropped++;loss=k}break;
      case 'E183':issued=a;break;
      case 'E185':hit=k;shove={angle:b,magnitude:c};break;
      case 'E190':
        sim++;
        hold=[0,ready ? .002 : .004,.005,.005,.002][a];
        break;
      case 'E204':hold=.001;break;
      case 'E212':error=a;break;
      case 'E214':score=a;break;
      case 'E218':step=k+1;hold=.002;break;
      case 'E227':last=a;step=a.steps;score=a.normalized_return;break;
      }
      yield* nested(owner,event({line,value:display(ev,t),hold}));
      if(key==='E218'&&!a&&step<500)return false;
      if(key==='E227')return true;
    }
  }
  function readout(){
    return [[t('Return','回报'),score===null?'–':f(score,4)],
      [t('Body error','位置误差'),error===null?'–':f(error,1)+' mm'],
      [t('Lag est / base','估计 / 基础延迟'),(estimated===null?'–':estimated)+' / '+lag+' ms']];
  }
  function detail(){
    return {x2:{key:ev?.key||null,k:ev?.k??0,seed:seedId,clip,mode,level,step,sim,issued,
      lag,age,estimated,sampleAge,dropped,loss,hit,shove,pushAt:mode==='hardware'?(ev??pending).pushAt:null,
      active:ready,score,error,contacts:code.snapshot().ncon,result:last}};
  }
  return {model:{},mj:code.mj,data:code.data,visual:code.art||{},dt:.02,prime:true,paceByEvent:true,
    lines,raw,guide,language:'Python + C',source,
    camera:{scene:'x2',zh,clip,mode,wall,body:robots[clip],height:spec.height,level},
    reset,tick,detail,readout,time:()=>f(code.data.time)+' s',result:()=>last,
    checkpoint:()=>hit!==null,snapshot:code.snapshot,used:code.used,versions:code.versions,dispose:code.dispose};
}
