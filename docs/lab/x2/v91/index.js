import {entered,nested} from '../../calls.js';
import {assets} from './assets.js';
import {session} from './runtime.js';
import {listing} from './guide.js';

const source='https://github.com/fxxie2/cbwbt_blog/tree/'+assets.rev+'/code/controllers/x2';
const f=(x,n=3)=>Number(x).toFixed(n);
function display({key,args:[a,b,c,,d],calls},t){
  switch(key){
  case 'E159':return b+t(' frames',' 帧')+' · '+a+' ms · '+c+' ms';
  case 'E164':case 'C134':case 'C143':case 'E177':case 'E216':return a?'True':'False';
  case 'E165':return a+' × 72 · '+f(b)+' rad/s · '+c+t(' poses',' 帧');
  case 'C115':return 'step '+a+' · '+b+t(' poses',' 帧');
  case 'C117':return a+t(' sent',' 条已发出');
  case 'C118':return a+t(' samples',' 组读数');
  case 'C122':return a+' B';
  case 'C133':return a+' × 72 · '+f(b)+' rad · '+f(c)+' rad/s';
  case 'C135':return '[0, 0, 0]';
  case 'C140':{
    const count=calls.filter(([p])=>p.endsWith(' › plan.advance')).reduce((sum,[,n])=>sum+n,0);
    return (b<=-90?t('Deadline','超时'):'advance × '+count)+' · '+f(d)+' → '+f(c)+' rad';
  }
  case 'C145':return t('Timeouts ','超时 ')+a+t(' · observer ',' · 观测器 ')+b;
  case 'C146':case 'C148':return f(a)+' rad · '+t('Faults ','故障 ')+b;
  case 'E169':return f(a)+' · '+f(b)+' rad';
  case 'E174':return 5*a+' ms · blocked = '+b;
  case 'E176':return 5*a+' ms';
  case 'E178':case 'E180':return 'tick '+a+' · '+b+t(' queued',' 条待执行');
  case 'E182':case 'E188':return f(a)+' rad · '+b+t(' queued',' 条待执行');
  case 'E183':return a+' × 31';
  case 'E185':return f(c)+' m/s · '+f(180*b/Math.PI,1)+'°';
  case 'E189':return f(a,1)+' … '+f(b,1)+' N·m';
  case 'E190':return a+'/4 · '+f(b)+' s · '+f(c)+' rad';
  case 'E192':return a+t(' samples',' 个读数');
  case 'E198':return t('Contacts ','接触点 ')+a;
  case 'E203':return f(a)+' / '+f(b)+' m';
  case 'E212':return f(a,4)+' · '+f(b,2)+' mm';
  case 'E222':return 'done = '+a.done+' · '+f(a.normalized_return,5);
  default:throw Error('Unknown X2 event '+key);
  }
}

export async function track({zh,signal,seed,options}){
  const t=(en,cn)=>zh?cn:en;
  const mode=options.trial||'hardware',wall=options.round==='wall';
  const code=await session(signal,options.verify);
  const {index,lines,raw,guide}=listing(code.files,t,wall);
  const clip=options.rule.slice(4);
  let pending,ev,s;
  function reset(next=0){
    pending=code.restart(clip,Number(next),mode,wall);
    if(pending.key!=='E159')throw Error('X2 reset');
    const [lag,,age,slope]=pending.args;
    ev=null;
    s={seed:Number(next),lag,age,clip,mode,active:false,step:0,sim:0,issued:0,dropped:0,
       loss:null,hit:null,shove:null,error:null,estimated:null,result:null,score:null,slope,origin:[code.data.qpos[38],code.data.qpos[39]],requested:null,
       pushAt:['hardware','push'].includes(mode)?pending.pushAt:null};
  }
  reset(seed);
  function* event(mark){yield mark}
  function* tick(){
    for(;;){
      ev=pending||code.next();
      pending=null;
      const {key,args:[a,b,c],owner,calls,k}=ev;
      const line=index[key];
      if(!Number.isInteger(line))throw Error('Missing X2 statement '+key);
      for(const [path,n] of calls)for(let i=0;i<n;++i)entered(path);
      let hold=0;
      switch(key){
      case 'E164':s.active=a;hold=.001;break;
      case 'C133':s.sensorKnee=b;break;
      case 'C140':s.observerKnee=ev.args[4];s.requested=c;s.estimated=a<0?null:5*(a&15);s.estimatedAge=a<0?null:5*((a>>4)&3);s.phase=b;hold=.002;break;
      case 'C146':case 'C148':s.requested=a;break;
      case 'E177':if(!a){s.dropped++;s.loss=k}break;
      case 'E183':s.issued=a;break;
      case 'E185':s.hit=k;s.shove={angle:b*180/Math.PI,magnitude:c};break;
      case 'E190':
        s.sim++;
        hold=[0,s.active ? .002 : .004,.005,.005,.002][a];
        break;
      case 'E203':hold=.001;break;
      case 'E212':s.score=a;s.error=b;break;
      case 'E216':s.step=k+1;hold=.002;break;
      case 'E222':s.result=a;s.step=a.steps;s.score=a.normalized_return;break;
      }
      yield* nested(owner,event({line,value:display(ev,t),hold}));
      if(key==='E216'&&!a&&s.step<500)return false;
      if(key==='E222')return true;
    }
  }
  function readout(){
    return [[t('Return','回报'),s.score===null?'–':f(s.score,4)],
      [t('Body error','位置误差'),s.error===null?'–':f(s.error,1)+' mm'],
      [t('Lag est / base','估计 / 基础延迟'),(s.estimated===null?'–':s.estimated)+' / '+s.lag+' ms']];
  }
  function detail(){
    const d=code.snapshot();
    return {x2:{...s,revision:91,available:(ev??pending).nframes,key:ev?.key||null,k:ev?.k??0,contacts:d.ncon,
      leftKnee:[d.q[10],d.ctrl[3],code.data.qpos[38+10]]}};
  }
  return {model:{},mj:code.mj,data:code.data,visual:code.art||{},dt:.02,prime:true,paceByEvent:true,
    lines,raw,guide,language:'Python + C',source,camera:{scene:'x2',zh,clip,mode,wall,body:'AgiBot X2 Ultra'},
    reset,tick,detail,readout,time:()=>f(code.data.time)+' s',result:()=>s.result,
    atDecision:k=>ev?.key==='E169'&&ev.k>=k,checkpoint:()=>s.hit!==null,snapshot:code.snapshot,used:code.used,versions:code.versions,dispose:code.dispose};
}
