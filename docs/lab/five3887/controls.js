import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {verdict} from '../copula/notes.js';
import {stage} from './notes.js';

const tasks={
  disturb:['Push','推移'],jepa:['Letters','拼字'],marker:['Markers','插笔'],
  pods:['Earbud','耳机入盒'],cube:['Cube','转魔方']
};
const first=(task,condition)=>task==='disturb'?(condition==='normal'?4:2):1;

export function settings(params){
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'disturb';
  const condition=params.get('condition')==='shifted'?'shifted':'normal';
  const i=Number(params.get('layout'));
  return {task,condition,layout:Number.isInteger(i)&&i>=1&&i<=2000?i:first(task,condition)};
}

export function controls(ctx){
  const {panel,options,t,send,reload}=ctx,{task,layout,condition}=options;
  const push=task==='disturb',letters=task==='jepa'||push,cube=task==='cube',buds=task==='pods';
  const mark=sourceTrace(panel,t,'sim/policy.py'),q=s=>panel.querySelector(s);
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('condition',condition);p.set('layout',layout);
    p.delete('line');p.delete('seed');p.set(key,value);
    if(key==='task')p.set('layout',first(value,condition));
    if(key==='condition')p.set('layout',first(task,value));
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('PiPER task','PiPER 任务'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  const offset=pick('condition',t('Audit starts','复测开局'),[
    ['normal',t('Normal','常规')],['shifted',t('5 mm','平移 5 mm')]
  ],condition);
  offset.classList.add('table-revision');
  offset.title=t('Each set has its own seeds. A separate draw moves every free object by 5 mm in the second set.',
    '两组种子各自独立。第二组对每个可动物体分别采样方向，平移 5 毫米。');
  const select=pick('layout',t('Start in audit order','复测开局序号'),
    Array.from({length:2000},(_,i)=>[i+1,'#'+(i+1)]),layout);
  // Share the PiPER stage layout without importing the other submission.
  q('.bench').classList.add('five4564');
  q('.program-size').title=t('3,887 bytes including the grasp solver, trajectories and feedback gains.',
    '3,887 字节，包括抓取逆解、轨迹与反馈增益。');
  const blurb=q('.blurb');
  blurb.textContent=push?t('Try normal #4 for a push during pickup and #1 for a push after placement.',
    '常规组 #4 在夹取前受推，#1 在放好后受推。'):
    cube?t('The arms shift the cube toward the stand before turning the right layer.','双爪先将魔方移向支架，再转动右层。'):
    buds?t('Watch the controller correct the landing point above the open case.','观察程序在敞开的耳机盒上方修正落点。'):
    letters?t('After each release both arms return to the start pose and the controller checks the whole row.',
      '每次松爪后双臂都回到初始姿势，程序重新检查整排字母。'):
    t('Each arm turns a marker upright in flight. The evaluator checks both caps touch the bottom.',
      '两臂依次在空中把笔转正，评测器检查两个笔帽是否都触底。');
  const badge=document.createElement('div'),actions=document.createElement('div');
  const view=q('.viewport'),jump=document.createElement('button'),wide=document.createElement('button');
  badge.className='table-status f46-phase';actions.className='table-actions';
  jump.className='f46-jump';wide.className='f46-wide';jump.type=wide.type='button';
  jump.textContent=push?t('Find response','查看应对'):cube?t('Find shift','定位移位'):
    buds?t('Find correction','定位修正'):t('Find transfer','定位转移');
  jump.title=t('Run again and pause on this decision','从开局重算并暂停在此决策');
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
  let seeded=false;
  return {
    liveSource:true,
    mount(){actions.append(q('.pool-finish'),jump);view.append(actions,badge,wide)},
    paint(s){
      const a=s.five3887;
      if(!seeded){
        select.title=t('Seed ','种子 ')+a.seed;
        blurb.prepend(select.title+' · ');seeded=true;
      }
      q('.watch .hint').title=q('.watch .hint').textContent;
      mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const prefix=letters&&a.focus<4&&s.phase!=='done'?'JEPA'[a.focus]+' · ':
        task==='marker'&&s.item<2?'LR'[s.item]+' · ':'';
      const event=s.checkpoint&&a.decision;
      const decision=event&&((event.key==='scan'?t('Retry ','重夹 '):
        event.key==='correct'?t('Target ','目标 '):event.key==='shift'?t('Offset ','偏差 '):'')+event.sample);
      const notice=s.push?t('Pushing ','正在推 ')+s.push:decision;
      const error=s.score?.max_error_mm;
      const final=error==null?'':' · '+t('Error ','偏差 ')+error.toFixed(3)+' mm';
      badge.textContent=s.score?verdict(s.score,t)+final:notice||prefix+stage(s.phase,t);
      badge.classList.toggle('warning',!!notice||s.score?.passed===false);
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
    }
  };
}
