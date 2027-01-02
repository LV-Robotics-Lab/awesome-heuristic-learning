import {sourceTrace} from '../jepa2265/trace.js';
import {options as choices,parameter} from './settings.js?v=c2v2';
export {settings} from './settings.js?v=c2v2';

export function controls({panel,t,options,reload}){
  if(!document.getElementById('c2-style')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.id='c2-style';css.href=new URL('style.css?v=c2v2',import.meta.url);
    document.head.append(css);
  }
  const bench=panel.querySelector('.bench');
  bench.classList.add('c2-bench');
  const {skill,policy,world}=options,pen=skill==='pen',closed=policy==='closed_loop';
  const bulb=skill.startsWith('bulb'),cube=skill==='cube';
  const mark=sourceTrace(panel,t,policy+'.py');
  const make=(tag,cls,label='')=>{
    const node=document.createElement(tag);
    node.className='c2-'+cls;node.textContent=label;
    return node;
  };
  const toolbar=make('div','toolbar');
  const pick=(key,label,names)=>{
    const select=make('select',key);
    select.title=label;select.setAttribute('aria-label',label);
    choices[key].forEach((v,i)=>select.add(new Option(names[i],v)));
    select.value=options[key];
    if(cube&&key==='policy')select.disabled=true;
    select.onchange=()=>{
      const url=new URL(location.href);
      url.searchParams.set(parameter(key),select.value);
      if(key==='skill'&&select.value==='cube')url.searchParams.delete('c2Policy');
      history.replaceState(null,'',url);reload();
    };
    toolbar.append(select);
  };
  pick('skill',t('Dex5-S task','Dex5-S 任务'),[t('Pair 40 mm','双球 40 mm'),t('Pair 34 mm','双球 34 mm'),t('Pen','转笔'),
    t('Bulb','灯泡'),t('Thin bulb','细灯泡'),t('Thick bulb','粗灯泡'),t('Stiff thread','紧螺纹'),t('Cube','魔方')]);
  pick('policy',t('Controller','控制器'),[t('Feedback','闭环'),pen?t('One look','观测一次'):t('Clock','定时')]);
  pick('world',t('Test conditions','测试环境'),[t('Nominal','标称'),t('Mismatch','偏差'),t('Bias + lag','偏差和延迟')]);
  pick('seed',t('Release seed','释放种子'),choices.seed.map(i=>t('Seed ','种子 ')+i));
  const info=cube?
    t('One layer turns at a time. The hand rolls the cube to bring the next face up. Several minutes of computation may be needed as the policy tests alternative moves.',
      '一次只能转动一层，手需翻动魔方才能把下一面朝上。策略会在线试算备选动作，整局计算可能需要数分钟。'):
    bulb?(closed?t('The controller reads the thread angle and joint angles to time its grip. The red stripe shows the rotation.',
      '控制器根据螺纹角和手指关节角调整抓握时机。红线标记灯泡的转动。'):t('Each bulb has a fixed motion. The clock never checks whether the bulb has come loose.',
      '每种灯泡各有一段定时动作，程序不会检查灯泡是否已经脱离。')):closed?
    t('Every 20 ms the controller reads the joints and object poses. A separate simulator tests plans and estimates errors.',
      '控制器每 20 毫秒读取关节角与物体位姿，借助独立的模拟器试算计划并估计误差。'):
    pen?t('The controller measures the falling pen once and builds 3,000 commands from the release.',
      '控制器只在笔下落时观测一次，再根据释放位姿生成 3,000 条指令。'):
    t('The same 43 commands repeat after the approach. Switch ball size to see how this changes contact.',
      '入场后反复执行同一组 43 条指令。切换球的大小，观察接触如何变化。');
  panel.querySelector('.program-size').textContent='50 Hz';
  panel.querySelector('.blurb').textContent='Code2Control · Ropeway · '+info+' '+(cube?t('Solve the scramble and hold for a second.','还原后在手里保持一秒。'):
    bulb?t('Unscrew four turns, then hold the bulb for 10 s.','拧出四圈后再握持 10 秒。'):t(
    'Goal: 10 turns in 60 s without dropping or stalling.','目标是在 60 秒内转满 10 圈，不掉落且不停转。'));
  const status=make('span','status'),button=make('button','inspect',t('22 joints','22 个关节'));
  button.type='button';button.setAttribute('aria-expanded','false');
  const drawer=make('section','drawer');drawer.hidden=true;drawer.tabIndex=0;
  const note=make('p','summary');
  const header=make('h4','title',t('Joint angles · rad','关节角 · 弧度'));
  const table=document.createElement('table'),row=table.createTHead().insertRow();
  for(const name of [t('Joint','关节'),t('Policy','策略'),t('Applied','下发'),t('Actual','实际')]){
    const h=document.createElement('th');h.textContent=name;row.append(h);
  }
  const body=table.createTBody(),cells=[];
  for(const [name,n] of [[t('Index','食指'),4],[t('Little','小指'),5],[t('Middle','中指'),4],[t('Ring','无名指'),4],[t('Thumb','拇指'),5]]){
    for(let j=0;j<n;j++){
      const row=body.insertRow();row.insertCell().textContent=name+' '+(j+1);
      if(!j)row.className='section';
      cells.push([row.insertCell(),row.insertCell(),row.insertCell()]);
    }
  }
  drawer.append(header,note,table);
  let last,anchor;
  function draw(){
    if(!last||drawer.hidden)return;
    const f=x=>x==null?'—':x.toFixed(3);
    const {goal,command,joints,plans,steps}=last;
    note.textContent=bulb&&closed?t('Eight calibration runs before the first command.','第一步前先执行 8 次标定仿真。'):closed?
      t('Internal trials','内部试算')+' '+plans+t(' · physics steps ',' · 物理步 ')+steps:
      t('The plan does not use new observations.','已生成的计划不使用新观测。');
    cells.forEach(([a,b,c],i)=>{
      a.textContent=f(goal?.[i]);b.textContent=f(command[i]);c.textContent=f(joints[i]);
      b.classList.toggle('bias',!!goal&&Math.abs(goal[i]-command[i])>1e-5);
    });
  }
  button.onclick=()=>{
    drawer.hidden=!drawer.hidden;button.setAttribute('aria-expanded',String(!drawer.hidden));
    button.textContent=drawer.hidden?t('22 joints','22 个关节'):t('Close','关闭');
    if(!drawer.hidden){draw();drawer.focus({preventScroll:true})}
  };
  drawer.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();button.click();button.focus()}};
  return {liveSource:true,
    mount(){
      panel.querySelector('.viewport').append(toolbar,status,button,drawer);
      const menu=bench.querySelector('.hand-modes'),active=menu?.querySelector('[aria-pressed=true]');
      if(active)menu.scrollLeft=active.offsetLeft-menu.offsetLeft-(menu.clientWidth-active.offsetWidth)/2;
    },
    paint(s){
      const a=s.c2;
      if(!a)return;
      last=a;
      if(s.reset)anchor=null;
      if(a.visits.length)anchor=a.visits.at(-1);
      mark(a.visits,anchor);
      draw();
      const text=a.score?(a.score.success?t('Pass','通过'):a.dropped?t('Dropped','掉落'):a.stalled?t('Stalled','停转'):t('Failed','未通过')):
        world==='mismatch_late'?t('Offsets · friction · 20 ms lag · noise','关节偏差 · 摩擦 · 20 毫秒延迟 · 噪声'):
        world==='mismatch'?t('Joint offsets · friction','关节偏差 · 摩擦'):'';
      status.classList.toggle('outcome',!!a.score);
      status.hidden=!text;
      status.textContent=text;
      status.classList.toggle('warn',!!a.score&&!a.score.success);
    }};
}
