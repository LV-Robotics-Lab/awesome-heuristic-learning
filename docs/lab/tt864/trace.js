import {nested} from '../calls.js';
import {ready,rally} from './rally.js';
import {frame,norm} from './motion.js';

// Compact, executable-step view of the two calls plus the simulator. The
// mapping is keyed by actual events. A miss never visits the impact line.
const lines=[
  'shot = read_strike()',
  'obs = estimate_bounce(shot)',
  'contact = intercept(obs, previous)',
  'pulses = motion_template(contact)',
  'for step in range(18):',
  '    trial = damped_step(residual, x)',
  '    trial = constrain(trial, pulses)',
  '    if improves(trial): x = trial',
  'plan = commit(x, pulses)',
  'arm = servo(plan, t)',
  'obs = read_bounce()    # replan once',
  'ball, arm = advance_to_bat(plan, t)',
  'if second_bounce(ball): miss()',
  'gap = interpolate_contact(ball, arm)',
  'out = impact(ball, arm, J, M)',
  'ball, arm = advance_return(out, t)',
  'clearance = height_at_net(ball)',
  'landing = table_crossing(ball)',
  'arm = finish_braking(plan)',
  'ok = within_limits(commands, arm)',
  'foul = audit_contacts(motion, path)',
  'return judge()'
];
const row={strike:0,estimate:1,meet:2,pulse:3,iteration:4,solve:5,limit:6,test:7,
  commit:8,approach:9,bounce:10,follow:11,second:12,cross:13,hit:14,return:15,
  net:16,land:17,brake:18,bounds:19,audit:20,result:21};
export function outcome(name,t){
  const labels={in:['Legal return','合法回球'],miss:['Missed','漏接'],short:['Short','未过网'],
    second_bounce:['Two bounces','二次落台'],out:['Out','出界'],net:['Into net','下网'],
    collision:['Arm collision','机械臂碰撞'],early:['Early touch','提前触球'],repeat:['Double hit','连击'],
    body:['Body contact','球碰手臂'],backward:['Backwards','回球向后'],limits:['Over limit','超限'],long:['Long','过长']};
  return labels[name]?t(...labels[name]):'—';
}
const f=(n,d=3)=>n.toFixed(d);
export const xyz=p=>p.map(v=>f(v,2)).join('  ');
export const mm=x=>f(x*1000,1)+' mm';

function details(s,e,t){
  const ms=s.ms+' ms';
  switch(e.op){
    case 'strike':return ['v = '+xyz(e.obs[1]),.44];
    case 'estimate':return [e.start+' ms · '+xyz(e.obs[0]),.35];
    case 'bounce':return [e.start+' ms · '+xyz(e.obs[0]),.95];
    case 'meet':return [e.h+' ms · '+xyz(e.ball[0]),.36];
    case 'pulse':return ['+'+e.count+' · '+e.start+'–'+(e.start+e.span)+' ms',.24];
    case 'iteration':return [e.step+' / 18',.01];
    case 'solve':return ['λ = '+f(e.damping,2)+' · '+f(e.before),.022];
    case 'limit':return [t('Scaled ','缩放 ')+e.cuts,.022];
    case 'test':return [f(e.before)+' → '+(Number.isFinite(e.loss)?f(e.loss):t('rejected','拒绝')),.062];
    case 'commit':return [t('Loss ','误差 ')+f(e.loss)+' · '+e.count+t(' pulses',' 段'),.38];
    case 'approach':case 'follow':case 'return':return [ms+' · '+f(norm(s.bat.v),2)+' m/s',.027];
    case 'brake':return [ms+' · '+f(norm(s.bat.v),2)+' m/s',.016];
    case 'second':return [ms,.32];
    case 'cross':return [mm(s.offset),.4];
    case 'hit':return [t('Outgoing ','出球 ')+f(norm(e.ball[1]),2)+' m/s',.5];
    case 'net':return [mm(s.clearance),.36];
    case 'land':return [xyz(s.landing)+' m',.46];
    case 'bounds':return [f(100*s.peakRatio,2)+'% · '+f(s.peakSpeed,2)+' m/s',.22];
    case 'audit':return [s.collision<0?s.audited+t(' checks',' 次检查'):s.collision+' ms',.28];
    case 'result':return [outcome(s.result,t),.12];
  }
  throw Error('Unknown event');
}

// Inspect the exact contact frame after scoring. Hide the rest of the
// rally during inspection, including measurements that occurred later.
function displayed(s){
  if(!s.foulView||!s.result||s.collision<0)return s;
  const ms=s.collision,q=s.frames[ms],before=ms<s.hit+s.shot.ms;
  const path=s.path.slice(0,ms+1),p=path.at(-1)||s.p;
  return {...s,ms,q,bat:frame(q),p,path,seen:ms<s.shot.ms?1:2,
    contact:before?null:s.contact,offset:before?null:s.offset,
    clearance:before||p[0]<0?null:s.clearance,landing:ms<s.path.length-1?null:s.landing};
}

export function controller(mj,shot,t){
  let state,iterator;
  function reset(next=shot) {
    iterator?.return?.();
    shot=next;
    state=ready(shot);
    iterator=nested('rally',rally(state,mj));
  }
  reset();
  // Keep a complete optimizer iteration or an individual sensor event in
  // the Calls view. Physics ticks also keep their eight actual servo calls.
  function* tick(){
    for(;;){
      const next=iterator.next();
      if(next.done)return true;
      const e=next.value,s=state;
      s.op=e.op;s.event=e;
      if(e.op==='estimate')s.predictedBounce=s.target=e.obs[0];
      if(e.op==='bounce'){
        s.target=e.obs[0];
        s.bounceError=Math.hypot(s.target[0]-s.predictedBounce[0],s.target[1]-s.predictedBounce[1]);
      }
      if(e.op==='meet')s.target=e.ball[0];
      if(e.op==='test'||e.op==='commit'){
        if(e.op==='test')s.lastTrial=e;
        s.ghost=Number.isFinite(e.loss)?e:null;
        if(e.op==='commit'||e.accepted)s.best=e.loss;
      }
      if(e.op==='bounce'){s.ghost=s.lastTrial=null;s.best=null}
      const [value,hold]=details(s,e,t);
      yield {line:row[e.op],value,hold};
      if(e.op==='result')return true;
      if(!['iteration','solve','limit'].includes(e.op))return false;
    }
  }
  return {tick,lines,paceByEvent:true,dt:.001,reset,detail:()=>state,viewState:()=>displayed(state),time:()=>displayed(state).ms+' ms',
    readout:()=>{const d=displayed(state);return [
      [t('Bat','球拍'),f(norm(d.bat.v),2)+' m/s'],
      d.offset==null&&d.bounceError!=null?[t('Bounce error','落点偏差'),mm(d.bounceError)]:
      [t('Bat offset','击球偏心'),d.offset==null?'—':mm(d.offset)],
      [t('Net','过网'),d.clearance==null?'—':mm(d.clearance)]
    ]}};
}
