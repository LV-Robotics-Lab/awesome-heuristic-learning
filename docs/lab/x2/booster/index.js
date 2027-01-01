import {entered,nested} from '../../calls.js';
import {assets} from './assets.js';
import {session} from './runtime.js';
import {listing} from './guide.js';

const source='https://github.com/fxxie2/cbwbt_blog/tree/'+assets.rev+'/code_t2/controllers/t2';
const f=(x,n=3)=>Number(x).toFixed(n);
function display({key,args:[a,b,c,d,,yaw],calls},t){
  switch(key){
  case 'E159':return b+t(' frames',' 帧')+' · '+a+' ms · '+c+' ms';
  case 'E164':case 'C77':case 'E177':case 'E217':return a?'True':'False';
  case 'E165':return a+' × 72 · '+f(b)+' rad/s · '+c+t(' poses',' 帧');
  case 'C73':return 't = '+a+' · n = '+b+' · k = '+c+' · h = '+d;
  case 'C75':case 'C76':return a+' × '+b;
  case 'C78':return '[0, 0, 0]';
  case 'C80':return '× '+[a,b,c,d].join(', ')+' …';
  case 'C82':{
    const count=calls.filter(([p])=>p.endsWith(' › plan.advance')).reduce((sum,[,n])=>sum+n,0);
    return (d?t('Deadline','超时'):b< -88?t('Hold','保持'):'advance × '+count)+t(' · L knee ',' · 左膝 ')+f(c)+t(' · L hip yaw ',' · 左髋偏航 ')+f(yaw,5)+' rad';
  }
  case 'C86':return t('Stops ','超时累计 ')+a;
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
  case 'E199':return t('Contacts ','接触点 ')+a;
  case 'E204':return f(a)+' / '+f(b)+' m';
  case 'E213':return f(a,4)+' · '+f(b,2)+' mm';
  case 'E223':return 'done = '+a.done+' · '+f(a.normalized_return,5);
  default:throw Error('Unknown T2 event '+key);
  }
}

export async function booster({zh,signal,seed,options}){
  const t=(en,cn)=>zh?cn:en;
  const mode=options.trial||'hardware',wall=options.round==='wall';
  const code=await session(signal,options.verify);
  const {index,lines,raw,guide}=listing(code.files,t,wall);
  const clip='booster';
  let pending,ev,s;
  function reset(next=0){
    pending=code.restart('squat_and_reach',Number(next),mode,wall);
    if(pending.key!=='E159')throw Error('T2 reset');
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
      if(!Number.isInteger(line))throw Error('Missing T2 statement '+key);
      for(const [path,n] of calls)for(let i=0;i<n;++i)entered(path);
      let hold=0;
      switch(key){
      case 'E164':s.active=a;hold=.001;break;
      case 'C82':s.requested=c;s.estimated=a<0?null:5*a;hold=.002;break;
      case 'E177':if(!a){s.dropped++;s.loss=k}break;
      case 'E183':s.issued=a;break;
      case 'E185':s.hit=k;s.shove={angle:b*180/Math.PI,magnitude:c};break;
      case 'E190':
        s.sim++;
        hold=[0,s.active ? .002 : .004,.005,.005,.002][a];
        break;
      case 'E204':hold=.001;break;
      case 'E213':s.score=a;s.error=b;break;
      case 'E217':s.step=k+1;hold=.002;break;
      case 'E223':s.result=a;s.step=a.steps;s.score=a.normalized_return;break;
      }
      yield* nested(owner,event({line,value:display(ev,t),hold}));
      if(key==='E217'&&!a&&s.step<500)return false;
      if(key==='E223')return true;
    }
  }
  function readout(){
    return [[t('Return','回报'),s.score===null?'–':f(s.score,4)],
      [t('Body error','位置误差'),s.error===null?'–':f(s.error,1)+' mm'],
      [t('Lag est / base','估计 / 基础延迟'),(s.estimated===null?'–':s.estimated)+' / '+s.lag+' ms']];
  }
  function detail(){
    const d=code.snapshot();
    return {x2:{...s,key:ev?.key||null,k:ev?.k??0,contacts:d.ncon,
      leftKnee:[d.q[29],d.ctrl[22],code.data.qpos[38+29]]}};
  }
  return {model:{},mj:code.mj,data:code.data,visual:code.art||{},dt:.02,prime:true,paceByEvent:true,
    lines,raw,guide,language:'Python + C',source,camera:{scene:'x2',zh,clip,mode,wall,body:'Booster T2',height:.958},
    reset,tick,detail,readout,time:()=>f(code.data.time)+' s',result:()=>s.result,
    atDecision:k=>ev?.key==='C82'&&ev.k>=k,checkpoint:()=>s.hit!==null,snapshot:code.snapshot,used:code.used,versions:code.versions,dispose:code.dispose};
}
