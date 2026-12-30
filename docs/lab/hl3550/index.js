import {controller,source} from './controller.js';
import {vocabulary,label} from './explain.js';

const mm=x=>Math.round(x*1000);
const xy=(x,y)=>mm(x)+', '+mm(y)+' mm';
const pos=(x,y)=>xy(.22*x,.01+.22*y);
const deg=x=>Math.round(180/Math.PI*x)+'°';
const v3=(x,y,z)=>[x,y,z].map(mm).join(', ')+' mm';
const vector=v=>v.map(n=>Number(n.toFixed(2))).join(' ');
function reading(t,k,p){
  const [a,b,c,d,e,f]=p;
  switch(k){
    case 'channels':return '#'+a+' · 128² × 3';
    case 'masks':return 'm '+a+' · w '+b;
    case 'red':return a+' px';
    case 'center':return a.toFixed(1)+', '+b.toFixed(1)+' px';
    case 'position':return pos(a,b);
    case 'yaw':return deg(Math.PI*a);
    case 'infer':return label(t,a)+' · '+pos(b,c)+' → '+pos(d,e);
    case 'plan':return label(t,a)+' · t '+b;
    case 'reread':return '#'+b+' · '+a+' px';
    case 'speed':return 'Δ '+(a*220).toFixed(1)+' mm';
    case 'motion':return pos(a,b);
    case 'stable':return 't '+b+' · '+a+'/3';
    case 'lock':case 'retry':return 'g '+a+' · '+pos(b,c);
    case 'update':return '+'+a+' · '+pos(b,c);
    case 'track':case 'command':case 'clip':return vector(p);
    case 'phase':return 'u '+b+' < '+c+' · '+(d?t('goal','目标'):t('pickup','抓点'))+' · z '+e;
    case 'cartesian':return v3(a,b,c)+' · '+deg(d)+' · '+(1000*e).toFixed(1)+' mm';
    case 'slew':return v3(b,c,d)+' · '+deg(e);
    case 'fire':return '#'+a+' · '+deg(Math.atan2(c,b));
    case 'ik':return p.slice(1).map(deg).join(' ');
    case 'physics':return '16 ms · '+v3(b,c,d);
    case 'hit':return '#'+a+' · '+(b*1000).toFixed(1)+' mm';
    case 'grade':return b+'/3 · '+(c?t('pass','通过'):e);
    case 'rgb':return '#'+a+' · 128 × 128 × 3';
    default:throw Error(k);
  }
}

export function bind(code,options,t,validate=false){
  const {task,perturb,seed}=options;
  if(!Number.isInteger(task)||task<0||task>4||!Number.isInteger(seed)||
    !(seed>=10000&&seed<10200||validate&&seed>=0&&seed<100))throw Error('Invalid task or seed');
  const {sim}=code;
  const rows=vocabulary(t,task);
  const ids=Object.fromEntries(rows.map(([k],i)=>[k,i]));
  const lines=rows.map(r=>r[1]);
  const guide={notes:rows.map(r=>r[2]),
    title:t('Which pixels guide the arm?','哪些像素在指挥机械臂？'),
    summary:t('The 3,550-byte Python policy gets one RGB frame, time and its own memory. It identifies the task on the first frame. Only the impact routine looks again. The simulator handles inverse kinematics and checks physical success.',
      '3,550 字节的 Python 程序只能读取一张 RGB 图、时刻和自己的记忆。它靠首帧识别任务，只有撞击恢复程序会再次看图。仿真器负责逆运动学和物理判分。')};
  let visits,focus,result,count,guideLine,readingAt,at,pick,streak,score,fire,hit,lock,phase,slide,guess;
  function reset(){
    code.reset(task,perturb,seed,validate);
    visits=[];focus=result=fire=hit=lock=guess=phase=slide=score=null;
    count=at=streak=0;readingAt=-1;pick='–';guideLine='';
  }
  reset();
  function* tick(){
    if(result)return true;
    visits=[];
    for(;;){
      const event=code.next();
      if(typeof event==='boolean'){
        count++;
        if(event){
          result={task,perturb,seed,steps:count,ok:score[2],metric:score[3],reason:score[4],
                  fire,hit,lock,guess,contact:sim.touch};
        }
        return event;
      }
      const {kind,no,span,p,lines:visited}=event;
      visits.push(...visited);
      focus=no<=73?{line:no,span}:null;
      let hold=0;
      switch(kind){
        case 'channels':readingAt=p[0];hold=.12;break;
        case 'masks':case 'red':hold=.085;break;
        case 'center':case 'position':case 'yaw':if(count===0)hold=.038;break;
        case 'infer':guess=p[0];pick=label(t,guess);hold=.23;break;
        case 'reread':readingAt=p[1];break;
        case 'phase':
          if(phase!==p[2])hold=.045;
          phase=p[2];break;
        case 'motion':case 'retry':hold=.14;break;
        case 'lock':lock=p[0];hold=.16;break;
        case 'fire':fire=p[0];hold=.13;break;
        case 'physics':if(sim.touch?.cycle===p[0])hold=.11;break;
        case 'hit':hit=p[0];hold=.14;break;
        case 'grade':score=p;streak=p[1];break;
        case 'rgb':
          at=p[0];slide=p[1];
          hold=at===hit ? .18 : fire&&at-fire<7 ? .06 : .016;
          break;
      }
      guideLine=kind;
      const value=reading(t,kind,p);
      yield {line:ids[kind]??ids.other,value:ids[kind]==null?kind+' · '+value:value,hold};
    }
  }
  function readout(){
    return [
      [t('Cycle','周期'),(score?.[0]||0)+' / 160'],
      [t('Inferred','像素判断'),pick],
      result?[t('Result','本局结果'),result.ok?t('Pass','通过'):t('Miss','未通过')]:
        [t('Hold','达标'),streak+' / 3']
    ];
  }
  return {
    model:sim.m,data:sim.d,dt:.016,paceByEvent:true,
    camera:{colors:sim.appearance(),task},
    raw:code.raw,source,language:'Python',lines,guide,tick,reset,readout,
    time:()=>Math.max(0,sim.d.time-.024).toFixed(3)+' s',
    detail:()=>({hl3550:{pixels:sim.frame(),at,readingAt,fire,hit,lock,slide,contact:sim.touch,visits,focus}}),
    checkpoint:()=>hit!==null&&at===hit&&guideLine==='rgb',
    result:()=>result,dispose:code.dispose
  };
}

export async function load({mj,zh=false,options={},signal=new AbortController().signal}){
  return bind(await controller(mj,signal),options,(en,cn)=>zh?cn:en);
}
