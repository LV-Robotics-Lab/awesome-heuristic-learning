import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';

const tasks={
  recovery:['Recovery','推移恢复'],letters:['Letters','拼字'],cube:['Cube','转方块'],
  markers:['Markers','插笔'],pod:['Earbud','耳机']
};

export function settings(params){
  const key=params.get('task'),n=Number(params.get('layout'));
  return {task:Object.hasOwn(tasks,key)?key:'recovery',shift:params.get('shift')==='0'?0:1,
    layout:Number.isInteger(n)&&n>=0&&n<500?n:0};
}

function score(r,t){
  if(!r.passed)return t('Failed','未通过')+' · '+r.failures.join(' · ');
  const o=Object.values(r.objects);
  const mm=n=>n.toFixed(2)+' mm';
  const metric=r.task==='cube'?r.objects.core.turn_deg.toFixed(1)+'°':
    r.task==='pod'?t('Slot ','槽偏差 ')+mm(o[0].slot_mm):
    r.task==='markers'?t('Tip ','笔尖 ')+mm(Math.max(...o.map(x=>x.foot_mm))):
    r.task==='recovery'?'J '+r.pushes.map(x=>x.displacement_mm.toFixed(1)).join(' / ')+' mm':
    t('Max offset ','最大误差 ')+mm(Math.max(...o.map(x=>x.error_mm)));
  return t('Pass','通过')+' · '+metric;
}

export function controls(ctx){
  const {panel,t,send,options,reload}=ctx,{task,shift,layout}=options;
  const q=s=>panel.querySelector(s),recovery=task==='recovery',letters=task==='letters';
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('shift',shift);p.set('layout',layout);
    p.set(key,value);p.delete('line');p.delete('seed');
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('Robot task','机械臂任务'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  const split=pick('shift',t('Start distribution','开局分布'),
    [['0',t('Regular','常规')],['1',t('Shifted','偏移')]],shift);
  split.classList.add('table-revision');
  split.title=t('Shifted starts have wider position ranges. The two groups use different seeds.',
    '偏移组的初始位置范围更宽。两组使用不同的种子。');
  const start=pick('layout',t('Draw index, 0 to 499','抽样编号，0 到 499'),
    Array.from({length:500},(_,n)=>[n,'#'+n]),layout);
  q('.bench').classList.add('giuliano');
  q('.program-size').title=t('Original policy.py · 4,057 bytes. The clock, world, camera and judge are separate.',
    '原版 policy.py 为 4,057 字节，时钟、环境、相机与判分器另计。');
  const note=recovery?t('Watch the paddle move J. The program finds it again from a new image. The dashed goals appear only in this viewer.',
      '留意推杆推走 J 后，程序如何用新图再次定位。虚线目标只在观察视角可见。'):
    letters?t('The grippers take a new image between placements. Dashed targets appear only in this viewer.',
      '每次放好字母后再拍摄一帧。虚线目标只在观察视角可见。'):
    task==='cube'?t('The left hand supports the base while the right wrist turns a layer. Only one image guides the motion.',
      '左手稳住底座，右腕转动一层。整个过程只根据一张图像规划。'):
    task==='markers'?t('The two motion generators share a pose. Watch the pens rise together and enter the cup upright.',
      '两路动作生成器共享一组姿态。看看两支笔怎样同时升起，再竖直入杯。'):
    t('The white stem lies to one side of the vent. That small offset determines which socket the arm approaches.',
      '白色柄相对通气孔有微小偏移，程序据此决定插入哪侧槽口。');
  const view=q('.viewport'),jump=document.createElement('button');
  const badge=document.createElement('div'),actions=document.createElement('div');
  const sensor=inset(panel,t,1320,960),mark=sourceTrace(panel,t,'policy.py','trial.py');
  const notes=q('.blurb');
  let seed;
  notes.textContent=note;
  jump.type='button';jump.className='giuliano-jump';
  jump.textContent=recovery?t('Find J again','重新定位 J'):letters?t('First grasp','首次抓取'):
    task==='cube'?t('Find turn','查看转动'):task==='pod'?t('Find slot','定位槽口'):t('To cup','移向杯口');
  jump.title=t('Start this simulation again and pause at the decision','重算这次仿真并在对应步骤暂停');
  jump.onclick=()=>{
    if(q('.pool-finish').disabled)return;
    jump.disabled=true;sensor.hide();send('checkpoint');
  };
  actions.className='table-actions';badge.className='table-status rgb-status';
  function status(a){
    if(a.result)return score(a.result,t);
    if(a.contact||a.recent)return t('Paddle hit J','推杆碰到 J');
    if(a.kind==='rest')return t('Check stability','检查稳定性');
    if(a.kind==='retry')return t('Request new RGB','请求新图');
    if(a.kind==='revisit')return t('J located again','重新定位 J');
    if(a.kind==='placed')return t('Within tolerance','误差达标');
    if(a.kind==='pick')return t('Plan grasp','规划夹取');
    if(a.kind==='put')return t('Plan release','规划放置');
    if(a.kind==='step'||a.kind==='command'){
      const parts=a.command?.segments;
      if(a.decision&&task==='cube')return t('Turn layer','转动侧层');
      if(parts?.length){
        const arms=parts.map(x=>'LR'[x[0]]).join(' + ');
        return arms+' · '+parts[0][1]+' / '+parts[0][2];
      }
      return t('Move','移动')+' · '+a.at;
    }
    return a.views?t('Read RGB','读取图像')+' #'+a.views:t('Settle','等待落稳');
  }
  return {
    liveSource:true,
    mount(){
      actions.append(q('.pool-finish'),jump);
      view.append(actions,badge);sensor.mount();
    },
    hide:sensor.hide,
    paint(state){
      const a=state.giuliano;
      mark(a.visits,a.line);
      if(seed!==a.seed){
        seed=a.seed;
        start.title=t('Seed ','种子 ')+seed;
        notes.textContent=note+' '+start.title+(shift&&layout===0?
          t(' · Same start as the original film.',' · 与原片开局相同。'):'');
      }
      if(state.reset){sensor.clear();jump.disabled=false}
      if(a.pixels)sensor.paint(a.pixels,'RGB '+a.views+'·'+(a.captured/100).toFixed(2)+'s');
      jump.hidden=!!a.result||!!state.checkpoint;
      badge.textContent=status(a);
      badge.classList.toggle('warning',a.result?.passed===false||a.contact||a.recent);
      badge.dataset.step=a.at;badge.dataset.source=a.line||'';
    }
  };
}
