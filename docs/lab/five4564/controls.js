import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {verdict} from '../copula/notes.js';
import {stage} from './notes.js';
import manifest from './manifest.js';

const tasks={
  disturb:['Push','推移'],jepa:['Letters','拼字'],marker:['Markers','插笔'],
  pods:['Earbud','耳机入盒'],cube:['Cube','转魔方']
};
const conditions=['normal','shifted'];
const first=(task,condition)=>task==='disturb'?(condition==='normal'?4:2):1;

export function settings(params){
  const seed=Number(params.get('seed'));
  if(Number.isSafeInteger(seed)&&seed>0){
    for(const [task,pair] of Object.entries(manifest.seeds)){
      for(const [i,pool] of pair.entries()){
        const index=pool.indexOf(seed);
        if(index>=0)return {task,condition:conditions[i],layout:index+1};
      }
    }
  }
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'disturb';
  const condition=params.get('condition')==='shifted'?'shifted':'normal';
  const i=Number(params.get('layout'));
  const layout=Number.isInteger(i)&&i>=1&&i<=100?i:first(task,condition);
  return {task,condition,layout};
}

export function controls(ctx){
  const {panel,options,t,send,reload}=ctx,{task,layout,condition}=options;
  const all=manifest.seeds[task][conditions.indexOf(condition)];
  const push=task==='disturb',letters=task==='jepa'||push,cube=task==='cube',buds=task==='pods';
  const mark=sourceTrace(panel,t,'minified_policy.py'),q=s=>panel.querySelector(s);
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('condition',condition);p.set('layout',layout);
    p.delete('line');p.delete('seed');p.set(key,value);
    if(key==='task')p.set('layout',first(value,condition));
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('PiPER task','PiPER 任务'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  const offset=pick('condition',t('Holdout set','留出组'),[
    ['normal',t('Normal','常规')],['shifted',t('5 mm','平移 5 mm')]
  ],condition);
  offset.classList.add('table-revision');
  offset.title=t('The two sets use different seeds. Each free item in the shifted set starts 5 mm from its sampled center.',
    '两组开局种子不同。平移组中，每个可动物体都从采样中心平移 5 毫米。');
  const seed=t('Seed ','种子 ')+all[layout-1];
  const select=pick('layout',t('Start in manifest order','按清单排序的开局'),
    all.map((_,i)=>[i+1,'#'+(i+1)]),layout);
  select.title=seed;
  q('.bench').classList.add('five4564');
  q('.program-size').title=t('4,564 B submission · Original displays its 10,333 B decoded Python',
    '提交文件 4,564 字节 · 「原始代码」展示解出的 10,333 字节 Python');
  q('.blurb').textContent=seed+' · '+(push?t(
    'The simulator pushes one letter without warning the controller. Try normal #4 during pickup and #2 after placement.',
    '仿真器会在程序不知情时推动一块字母。常规组 #4 在夹取前受推，#2 在放好后受推。'):
    cube?t('The arms measure the cube once. Watch how far they shift the center before the right wrist turns one layer.',
      '双臂先测量一次魔方位姿。观察右腕转动一层之前，双臂将中心移动了多少。'):
    buds?t('The left arm guides one earbud into an open case. Watch the intermediate pose halfway to the well.',
      '左臂将一只耳机插入敞开的盒子。观察移向孔位途中选择的过渡姿态。'):
    letters?t('The controller reads the simulated poses of all four letters. Each transfer corrects the real offset between the gripper and its letter.',
      '控制器读取四块字母的仿真位姿。每次转移按夹爪和字母的实际偏移修正目标。'):
    t('Loaded left fingers belong on marker 1, right fingers on marker 2. Try the 5 mm set at #13 and inspect the finger masks.',
      '受力手指必须对应正确的笔。左爪夹第一支，右爪夹第二支。试试平移组 #13，观察手指接触掩码。'));

  const badge=document.createElement('div'),actions=document.createElement('div');
  const view=q('.viewport'),jump=document.createElement('button'),wide=document.createElement('button');
  badge.className='table-status f46-phase';actions.className='table-actions';
  jump.className='f46-jump';wide.className='f46-wide';jump.type=wide.type='button';
  jump.textContent=push?t('Find response','查看应对'):cube?t('Find turn','定位旋转'):
    buds?t('Find midpoint','定位中点'):t('Find correction','定位修正');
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
      const a=s.five4564;
      q('.watch .hint').title=q('.watch .hint').textContent;
      mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const prefix=letters&&s.phase!=='done'?'JEPA'[a.focus]+' · ':
        task==='marker'&&s.phase&&s.phase!=='done'?'LR'[s.item]+' · ':'';
      const event=s.checkpoint&&a.decision;
      const decision=event&&(event.kind==='recover'?prefix+event.value:
        event.kind==='revisit'?t('Retry ','重夹 ')+event.value:
        (cube?t('Turn','转动'):buds?t('Midpoint','中点'):t('Align','对准'))+' · '+event.value);
      const notice=s.push?t('Pushing ','正在推 ')+s.push:decision;
      const error=s.score?.max_error_mm;
      const final=error==null?'':' · '+t('Error ','偏差 ')+error.toFixed(3)+' mm';
      let status=notice||prefix+stage(s.phase,t);
      if(task==='marker'&&!notice&&s.phase)status+=' · ['+s.mask.join(', ')+']';
      if(s.score)status=verdict(s.score,t)+final;
      if(s.score?.reason==='wrong arm on marker'){
        // Use the real loaded-finger mask from the terminating contact.
        const j=s.mask[0]&12?0:1,bits=s.mask[j]&(j?3:12);
        const fingers=['L7','L8','R7','R8'].filter((_,k)=>bits&(1<<k));
        if(fingers.length)status=fingers.join('+')+t(' touched marker ',' 碰到笔 ')+(j+1)+' · ['+s.mask.join(', ')+']';
      }
      badge.textContent=status;
      badge.classList.toggle('warning',!!notice||s.score?.passed===false);
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
    }
  };
}
