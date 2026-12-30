import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {verdict} from '../copula/notes.js';
import manifest from './manifest.js';

const tasks={
  disturb:['Push','推移'],jepa:['Letters','拼字'],marker:['Markers','插笔'],
  pods:['Earbud','耳机入盒'],cube:['Cube','转魔方']
};
const motion={
  62:['Approach','接近'],63:['Grip','夹住'],64:['Turn','转动'],65:['Release','松爪'],66:['Retract','撤回'],
  86:['Approach','接近'],88:['Retarget','重新接近'],91:['Lower','下降'],92:['Lower','下降'],
  93:['Grip','夹住'],94:['Lift','提起'],100:['Transfer','转移'],101:['Align','对准'],
  104:['Lower','下降'],105:['Place','放置'],106:['Release','松爪'],107:['Lift','抬起'],
  108:['Retract','撤回'],109:['Settle','静置']
};

export function settings(params){
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'disturb';
  const i=Number(params.get('layout'));
  const layout=Number.isInteger(i)&&i>=1&&i<=manifest.seeds[task].length?i:manifest.examples[task][0];
  return {task,layout};
}

export function controls(ctx){
  const {panel,options,t,send,reload}=ctx,{task,layout}=options;
  const all=manifest.seeds[task],films=manifest.examples[task];
  const push=task==='disturb',letters=task==='jepa'||push,cube=task==='cube';
  const mark=sourceTrace(panel,t,'policy.py'),q=s=>panel.querySelector(s);
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('layout',layout);p.set(key,value);p.delete('line');
    if(key==='task')p.set('layout',manifest.examples[value][0]);
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('PiPER task','PiPER 任务'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  const order=[...new Set([...films,...all.map((_,i)=>i+1)])];
  const select=pick('layout',t('Holdout start','留出开局'),order.map(i=>[i,'#'+i+(films.includes(i)?' ★':'')]),layout);
  select.title=t('Holdout seed ','留出种子 ')+all[layout-1]+t(' · ★ filmed start',' · ★ 原片开局');
  q('.bench').classList.add('piper3658');
  q('.blurb').textContent=push?t(
    'The arms check for a slip at hover and inspect the row again after A. Try #318 for a push after placement and #296 for one before pickup. ★ marks the starts in the original films.',
    '双臂在悬停时检查偏移，放完 A 再复查整排字母。#318 在放好后受到推力，#296 在夹取前受到推力。★ 标记原片开局。'):
    cube?t('A fixed pair of grasp points guides the arms. The left gripper steadies the core as the right wrist turns the single movable layer.',
      '双臂使用固定的抓取点。左爪稳住主体，右腕转动唯一能转动的一层。'):
    task==='pods'?t('One arm turns the earbud upright and adjusts its aim above the well. The stem must touch the bottom. The case stays open.',
      '单臂把耳机转正，在孔位上方修正落点。耳机柄必须触底，盒盖保持打开。'):
    letters?t('The arms visit the letters in order. Each pickup uses the angle of the first stroke. The second pass checks the Y coordinate again.',
      '双臂依次检查每块字母，按首笔角度夹取。第二遍再次检查 Y 坐标。'):
    t('Each arm lifts one marker, turns it upright and corrects the aim at hover. The two caps must touch the cup floor without either arm touching the cup.',
      '两条臂各夹起一支笔，转正后在悬停时修正落点。两个笔帽都要触底，手臂不能碰杯子。');

  const badge=document.createElement('div'),actions=document.createElement('div');
  const view=q('.viewport'),jump=document.createElement('button'),wide=document.createElement('button');
  badge.className='table-status p3658-phase';actions.className='table-actions';
  jump.className='p3658-jump';wide.className='p3658-wide';jump.type=wide.type='button';
  jump.textContent=push?t('Find response','查看应对'):cube?t('Find turn','定位旋转'):t('Find correction','定位修正');
  jump.title=t('Run again and pause on this decision','从开局重算并暂停在这次决策');
  jump.onclick=()=>{
    if(q('.pool-finish').disabled)return;
    jump.disabled=true;send('checkpoint');
  };
  let overview=false;
  wide.textContent=t('Wide','全景');wide.setAttribute('aria-pressed','false');
  wide.onclick=()=>{
    overview=!overview;
    wide.textContent=overview?t('Detail','近景'):t('Wide','全景');
    wide.setAttribute('aria-pressed',String(overview));
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:overview?'overview':'detail'}));
  };
  return {
    liveSource:true,
    mount(){actions.append(q('.pool-finish'),jump);view.append(actions,badge,wide)},
    paint(s){
      const a=s.piper3658;
      // At a solver-only pause no row of policy.py is active. At full speed
      // retain the last Python trace of the *completed* cycle.
      mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const prefix=letters&&s.phase!=='done'?'JEPA'[a.focus]+' · ':'';
      const phase=t(...(motion[a.segment]||['Start','开局']));
      const event=s.checkpoint&&a.decision;
      const decision=event&&(push?event.value:
        (cube?t('Turn','旋转'):t('Adjust','修正'))+' · '+event.value);
      const notice=s.push?t('Pushing ','正在推 ')+s.push:decision;
      const error=s.score?.max_error_mm;
      const final=error==null?'':' · '+t('Error ','偏差 ')+error.toFixed(3)+' mm';
      badge.textContent=s.score?verdict(s.score,t)+final:notice||prefix+phase;
      badge.classList.toggle('warning',!!notice||s.score?.passed===false);
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
    }
  };
}
