export const C='components/microduck_zero/zero.c',PY='lab/sim.py',STEP=50;
export const directions=['forward','back','sideL','sideR'];
export const windows=[360,320,400,440];
export const sprint='sprint-walk';
export const push='push-251-back-6';
export const reverse='push320-251-back-3';
export const href=(trial,tick=0,dual)=>'?duck='+trial+(tick?'&duckTick='+tick:'')+
  (dual===undefined?'':'&duckDual='+Number(dual))+'#microduck-zero';

export function params(search){
  const q=new URLSearchParams(search);
  const integer=(x,limit)=>/^\d+$/.test(x)?Math.min(Number(x),limit):0;
  return {
    trial:q.get('duck')||sprint,
    tick:integer(q.get('duckTick'),3500),
    event:integer(q.get('duckOp'),10000)-1,
    pair:q.has('duckDual')?q.get('duckDual')==='1':undefined
  };
}

export function writeURL(trial,tick,pair,event=-1){
  const url=new URL(location.href);
  if(url.hash!=='#microduck-zero')return;
  url.searchParams.set('duck',trial);
  if(tick>0)url.searchParams.set('duckTick',String(tick));else url.searchParams.delete('duckTick');
  if(event>=0)url.searchParams.set('duckOp',String(event+1));else url.searchParams.delete('duckOp');
  if(trial.startsWith('push')===pair)url.searchParams.delete('duckDual');
  else url.searchParams.set('duckDual',Number(pair));
  history.replaceState(history.state,'',url);
}

export const makePush=(start,r,dir,i)=>'push'+(Number(start)===360?'':start)+'-'+r+'-'+dir+'-'+i;

export function profile(name){
  const [family,a,b,c]=name.split('-');
  const test=family.startsWith('push'),history=family==='round';
  const direction=test?b:directions.includes(a)?a:'';
  const start=test?Number(family.slice(4)||360):family==='sprint'?360:800;
  const offset=test?Number(c):0;
  const round=test||history?Number(a):family==='sprint'?251:family==='initial'?-1:
              a==='left'||a==='right'?-2:a==='walk'||direction?52:-3;
  const walk=!!direction||history||a==='walk';
  const companion=test?makePush(start,round===251?203:251,direction,offset):
    direction?family+'-walk':family==='sprint'?name.replace('sprint','zero'):
    family==='zero'&&walk?name.replace('zero','sprint'):
    family==='initial'?'zero-walk':
    history?'round-'+(round===251?52:251):
    a==='left'?'zero-right':a==='right'?'zero-left':'';
  return {name,history,test,walk,family,round,direction,start,offset,companion,
    pushTick:direction?Math.round(start/2)+offset:0,
    turn:round===-2,task:history?'round':test?'push':a};
}

export function label(t,trial,short=false){
  const {walk,round,task,family,test,history,direction}=profile(trial);
  if(history||test)return 'R'+round;
  if(family==='initial')return t('Initial shuffle','初始碎步');
  if(walk){
    const gait=family==='sprint'?t('Sprint','冲刺'):t('Walk','行走');
    return short?'R'+round:gait+' · R'+round+(direction?' · '+dirLabel(t,direction):'');
  }
  return {stand:t('Stand · 60 s','站立 · 60 秒'),squat:t('Squat & rise','下蹲起立'),
    left:t('Turn 90° left','左转 90°'),right:t('Turn 90° right','右转 90°')}[task];
}

export const dirLabel=(t,d)=>({
  forward:t('+X forward','+X 向前'),back:t('−X back','−X 向后'),
  sideL:t('+Y left','+Y 向左'),sideR:t('−Y right','−Y 向右')
})[d];

export function archive(texts,meta){
  const {fields,stages}=JSON.parse(texts['gait_rounds.json']);
  if(fields.join()!==meta.fields.join())throw Error('Gait field order');
  const rounds=stages.flatMap(({name,candidates,rounds},stage)=>
    rounds.map(values=>({stage,name,candidates,values})));
  if(rounds.length!==254||![[52,meta.walk],[251,meta.sprint]].every(([i,c])=>
     rounds[i].values.every((x,j)=>x===c[j])))throw Error('C gait constants vs search archive');
  return rounds;
}

export function stageLabel(t,{stage,name}){
  return t(['Before tuning','Heading feedback','Staged start','Frequency & stride',
    'Speed & recovery','Settling','Stopping after a push','Cycle retest','Sprint acceleration',
    'Double leg extension','Long stride','Foot placement','Acceleration & braking',
    'High speed','Sprint speed','Flat timing','Sprint perturbations','Sprint retest',
    'Forward lean','Braking balance','Sustained yaw','Yaw & recovery','Stopping posture',
    'Yaw retest','Stopping retest'][stage],name);
}

export function fmt(v,d=4){
  if(v==null)return '—';
  if(!Number.isFinite(v))return String(v);
  if(v!==0&&Math.abs(v)<10**-d)return v.toExponential(2);
  return String(+v.toFixed(d));
}
export const deg=x=>x*180/Math.PI;
export const txt=(el,text)=>{if(el.textContent!==text)el.textContent=text};
export const feet=(t,m)=>[t('Air','腾空'),t('Left','左脚'),t('Right','右脚'),t('Both','双脚')][m];
export const verdict=(t,r)=>r?(r.passed?t('Pass','通过'):r.fell?t('Fell','跌倒'):t('Missed','未达标')):'';
export const stepCount=f=>f.ticks+(f.stage==='ready'||f.stage==='beat'||f.done?0:1);
