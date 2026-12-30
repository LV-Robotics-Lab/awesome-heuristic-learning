import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {modes,layouts} from './trials.js';
export {settings} from './trials.js';

const lex={
  normal:['Normal','正常'],aHold:['A hold','A 锁定'],aOpen:['A open','A 张开'],
  pHold:['P hold ×2','P 锁定 ×2'],p2:['P open ×2','P 张开 ×2'],revoke:['Move J','移动 J'],
  combo:['Combo','组合'],holdA:['Combo + hold','组合锁定'],missA:['Combo + open','组合张开'],stack:['Stack','叠加干扰']
};
const modeHelp={
  normal:['No interventions.','无干扰。'],
  aHold:['Hold the gripper at its pre-grasp gap on A.','夹取 A 时锁住夹爪开度。'],
  aOpen:['Force the gripper open on A.','夹取 A 时强制张开夹爪。'],
  pHold:['Hold the gripper at its pre-grasp gap twice on P.','夹取 P 时两次锁住夹爪开度。'],
  p2:['Force the gripper open twice on P.','夹取 P 时两次强制张开夹爪。'],
  revoke:['Push and twist the placed J while the right hand lifts A.','右手提起 A 时推偏并旋转已放好的 J。'],
  combo:['Disrupt P twice and move J when A rises.','两次干扰 P，并在提起 A 时移动 J。'],
  holdA:['Disrupt P twice, hold the gap for A and move J.','两次干扰 P，夹取 A 时锁定开度，再移动 J。'],
  missA:['Disrupt P twice, force the fingers open on A and move J.','两次干扰 P，夹取 A 时强制张开夹爪，再移动 J。'],
  stack:['Block P twice, shift P, block A and displace J.','两次阻止夹取 P、推偏 P、干扰 A，再移动 J。']
};

function hookLabel([,name,treatment],t){
  if(name==='shiftP')return t('Shift P','推偏 P');
  if(name==='revoke')return t('Move J','移动 J');
  return (name==='blockA'?'A':'P')+' · '+(treatment==='hold'?t('hold','锁定'):t('open','张开'));
}

function inspector(panel,t,layout,task){
  const pop=document.createElement('dialog');
  pop.className='letters-inspect';pop.setAttribute('aria-label',t('Observation and commands','观察和指令'));
  panel.append(pop);
  function add(parent,name,text){
    const n=document.createElement(name);n.textContent=text||'';parent.append(n);return n;
  }
  const heading=add(pop,'header');
  const title=add(heading,'h3');
  const close=add(heading,'button',t('Close','关闭'));
  close.type='button';close.onclick=()=>pop.close();
  const body=add(pop,'section');
  const format=x=>Number(x).toFixed(2);
  const gap=v=>v==null?'—':format(v*70);
  const yes=v=>v?t('Pass','通过'):t('Miss','未通过');
  function table(head,rows){
    const tab=add(body,'table');
    const tr=add(add(tab,'thead'),'tr');
    for(const k of head)add(tr,'th',k);
    const tbody=add(tab,'tbody');
    for(const values of rows){
      const row=add(tbody,'tr');
      for(const v of values)add(row,'td',String(v));
    }
  }
  function draw(p){
    title.textContent=t('Command ','指令 ')+(p.stage==='send'?p.cycles+1:p.cycles)+' / 800';
    body.replaceChildren();
    add(body,'p',task+' · '+layout+' · '+t('Head image ','头部图像 ')+
      (p.captured==null?'—':'#'+p.images+' · '+format(.06*p.captured)+' s'));
    if(p.result){
      const r=p.result;
      add(body,'h4',t('Strict ','严格 ')+yes(r.strict)+' · '+t('Fine ','精细 ')+yes(r.precise));
      table(['',t('Error','误差')+' mm',t('Yaw','角度'),t('Lifts','抬升'),t('Fine','精细')],
        [...'JEPA'].map(k=>[k,format(r[k+'_mm']),format(r[k+'_deg'])+'°',r[k+'_rises'],yes(r[k+'_inner'])]));
      add(body,'p',t('The overall verdict also checks limits, contacts and whether the required interventions happened.','总判定还检查关节限位、接触和规定的干扰是否有效。'));
    }
    add(body,'h4',t('Most recent image estimates','最近图像估计'));
    table(['','X mm','Y mm',t('Yaw','偏航'),t('Weight','权重')],
      p.seen.map((a,i)=>a?['JEPA'[i],format(a[0]*1e3),format(a[1]*1e3),format(a[2]*180/Math.PI)+'°',format(a[3])]:
        ['JEPA'[i],'—','—','—','—']));
    add(body,'p',t('These estimates come from weighted pixels before the visibility check. An occluded letter can have a poor estimate. The controller can retain its earlier pose.',
      '这是可见度检查前由像素算出的估计值。遮挡会令估计失准，控制器可以保留旧位姿。'));
    add(body,'h4',t('Targets sent to the simulator','发给仿真器的目标'));
    const rows=Array.from({length:6},(_,i)=>['q'+(i+1)+' · rad',
      ...[i,i+7].map(k=>p.sent==null?'—':p.sent[k].toFixed(4))]);
    rows.push([t('Requested','请求')+' mm',gap(p.sent?.[6]),gap(p.sent?.[13])]);
    rows.push([t('Applied','施加')+' mm',...[0,1].map(k=>p.stage==='send'?t('Pending','待执行'):gap(p.applied?.[k]))]);
    table(['',t('Left','左臂'),t('Right','右臂')],rows);
    add(body,'p',t('The simulator can override the gripper target. The next image is paired with the last command sent by the program.',
      '仿真器可能改写夹爪目标。下一张图搭配的是程序上次发出的指令。'));
    add(body,'h4',t('Interventions','干扰记录')+' · '+p.hooks.length);
    if(p.hooks.length)table([t('Command','指令'),t('Event','事件'),t('Valid','有效')],
      p.hooks.map((h,i)=>['#'+h[0],hookLabel(h,t),p.result?yes(p.result.events[i].valid):'—']));
    add(body,'p',t(...modeHelp[task]));
  }
  return {open(p){draw(p);pop.showModal()},update(p){if(pop.open)draw(p)}};
}

export function controls(ctx){
  const {panel,options,t,reload,send}=ctx;
  const {task,layout,revision}=options;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href);
    for(const [name,x] of Object.entries({task,layout,revision,[key]:value}))url.searchParams.set(name,x);
    url.searchParams.delete('line');history.replaceState(null,'',url);reload();
  });
  panel.querySelector('.bench').classList.add('letters1746');
  if(!document.getElementById('letters1746-style')){
    const css=document.createElement('link');css.rel='stylesheet';css.id='letters1746-style';
    css.href=new URL('style.css',import.meta.url);document.head.append(css);
  }
  const chooser=select('task',t('Intervention','干扰模式'),modes.map(k=>[k,t(...lex[k])]),task);
  chooser.title=task+' · '+t(...modeHelp[task]);
  for(const item of chooser.options)item.title=item.value+' · '+t(...modeHelp[item.value]);
  select('revision',t('Policy execution','程序执行方式'),[
    ['lines',t('Lines','逐行')],['plain',t('Unmodified','原版')]],revision);
  select('layout',t('Layout seed','布局种子'),layouts.map(n=>[n,String(n)]),layout);
  const lineMode=revision==='lines';
  panel.querySelector('.program-size').title=t('Original policy.py only','仅计算原始 policy.py');
  panel.querySelector('.blurb').textContent=t(...modeHelp[task])+' '+t(
    'The program reads a head image and its last command every 0.96 s. Dashed targets are visible only to you. ',
    '程序每 0.96 秒读取一张头部图像和上一条指令。只有观众能看到虚线目标框。')+(lineMode?t(
      'Lines pauses inside the original calculations. Choose Unmodified for the exact 1,746-byte file.',
      '逐行模式在原程序计算中加入暂停点。选“原版”直接运行 1,746 字节文件。'):t(
      'Each call runs the exact 1,746 bytes. Choose Lines to step through a decision.',
      '每次调用都直接运行 1,746 字节原程序。选“逐行”可单步查看决策。'));
  const sensor=inset(panel,t,224,224),mark=sourceTrace(panel,t,'policy.py');
  const report=inspector(panel,t,layout,task);
  const tray=document.createElement('div');tray.className='letters-tools';
  function button(cls,text){
    const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;tray.append(b);return b;
  }
  let latest;
  const info=button('letters-info',t('Inspect','查看数值'));
  info.onclick=()=>{if(latest)report.open(latest)};
  info.setAttribute('aria-haspopup','dialog');
  const jump=button('letters-jump',t('First fault','首个干扰'));
  jump.title=t('Recompute from the start and pause at the first intervention','从头重算并在首次干扰时暂停');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  jump.hidden=task==='normal';
  const flag=document.createElement('span');
  flag.hidden=true;tray.append(flag);
  return {liveSource:true,hide:sensor.hide,
    mount(){sensor.mount();panel.querySelector('.viewport').append(tray)},
    paint(state){
      const p=latest=state.letters;
      const label=p.result?t('Results','查看结果'):t('Inspect','查看数值');
      if(info.textContent!==label)info.textContent=label;
      mark(p.visits,p.focus);
      if(state.reset||p.captured===null)sensor.clear();
      if(p.pixels)sensor.paint(p.pixels,'RGB · '+(p.captured*.06).toFixed(2)+' s');
      if(state.reset||state.checkpoint)jump.disabled=false;
      jump.hidden=!!p.hooks.length||task==='normal'||!!p.result;
      const last=p.hooks.at(-1);
      flag.hidden=!last;
      if(last){
        flag.classList.toggle('hot',p.cycles-last[0]<16);
        flag.textContent='#'+last[0]+' '+hookLabel(last,t);
      }
      report.update(p);
    }
  };
}
