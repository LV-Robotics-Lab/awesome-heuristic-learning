import {sourceTrace} from '../jepa2265/trace.js';
import {slots} from './settings.js';
export {settings} from './settings.js';

export function controls({panel,t,options,reload}){
  if(!document.getElementById('sg-css')){
    const css=document.createElement('link');
    css.id='sg-css';css.rel='stylesheet';css.href=new URL('style.css',import.meta.url);
    document.head.append(css);
  }
  const {slot,pose}=options;
  const mark=sourceTrace(panel,t,'policy.py','lift.py');
  const bench=panel.querySelector('.bench');
  bench.classList.add('sg-bench');
  const toolbar=document.createElement('div');
  toolbar.className='sg-pickers';
  const angle=document.createElement('span');
  angle.className='sg-angle';
  function select(cls,key,labels,list,value,title){
    const el=document.createElement('select');
    el.className=cls;
    el.title=title;el.setAttribute('aria-label',title);
    labels.forEach((label,i)=>el.add(new Option(label,list[i])));
    el.value=String(value);
    el.onchange=()=>{
      const url=new URL(location.href);
      url.searchParams.set(key,el.value);
      history.replaceState(null,'',url);
      reload();
    };
    toolbar.append(el);
  }
  const names=t(['Box','Can','Bottle','Jar','Mug','Carton','Apple','Duck','Camera','Stapler'],
    ['盒子','易拉罐','瓶子','罐子','马克杯','纸盒','苹果','小黄鸭','相机','订书机']);
  const rows=Array.from({length:25},(_,i)=>i+1);
  const poses=rows.map((j,i)=>i===0?t('Nominal','基准'):
    [t('XY','平移'),t('Yaw','旋转'),t('Both','叠加')][(j-2)%3]+' '+Math.ceil(i/3));
  select('sg-slot','sgSlot',names,slots,slot,t('Object','物体'));
  select('sg-pose','sgPose',poses,rows,pose,t('Start position and orientation','初始位姿'));
  toolbar.append(angle);
  panel.querySelector('.blurb').textContent=t(
    'One controller grasps ten objects. It estimates width from collision geometry once, then limits finger closure using the measured joint angles. Green dots show hand contacts.',
    '同一套策略抓十种物体。它在开始时用碰撞网格估算宽度，再根据实测关节角限制手指弯曲。绿色圆点标记手与物体的接触。');
  const summary=panel.querySelector('.program-size');
  summary.textContent='2,826 B';
  return {liveSource:true,
    mount(){bench.querySelector('.viewport').append(toolbar)},
    paint(s){
      if(!s.sg)return;
      const {visits,yaw,closingAt}=s.sg;
      const {steps,table,contacts,fresh}=s.waveInfo;
      const label=bench.querySelector('.sw-hud strong');
      if(label&&fresh&&table&&!contacts.length)label.textContent=
        closingAt!=null&&steps>=closingAt?t('Closing','夹紧中'):t('Reaching','靠近中');
      mark(visits,visits.at(-1));
      angle.textContent=yaw==null?'':t('Grasp ','抓取角 ')+Math.round(180*yaw/Math.PI)+'°';
    }};
}
