import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {settings,panels,methods,trial} from './settings.js';
import {names} from './trace.js';
export {settings};

export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,layout,revision,shift}=options;
  const {seed,index,mass}=trial(options),probe=shift==='mass',team=revision==='hold';
  const mark=sourceTrace(panel,t,team?'policy.py':'transport.py');
  function change(key,value){
    const u=new URL(location.href),p=u.searchParams;
    for(const name of ['task','layout','revision','shift'])p.set(name,options[name]);
    if(key==='task'){p.delete('layout');p.delete('shift')}
    p.set(key,value);p.delete('line');
    const next=settings(p);
    for(const name of ['task','layout','revision'])p.set(name,next[name]);
    if(next.shift==='study')p.delete('shift');
    history.replaceState(null,'',u);reload();
  }
  const pick=menus(ctx,change);
  pick('task',t('Published panel by box mass','原实验按箱重分组'),
    Object.keys(panels).map(x=>[x,t('Mass ','箱重 ')+x]),task);
  pick('revision',t('Controller','控制器'),
    Object.entries(methods).map(([key,label])=>[key,t(...label)]),revision);
  const starts=panels[task].seeds.flatMap((seed,j)=>Array.from({length:128},(_,i)=>
    [j*128+i+1,seed+' · '+String(i).padStart(3,'0')]));
  pick('layout',t('Batch seed and episode','批次种子与局号'),starts,layout);
  if(!document.getElementById('transport-style')){
    const link=document.createElement('link');
    link.id='transport-style';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  const bench=panel.querySelector('.bench');
  bench.classList.add('vmas-transport');
  const speed=bench.querySelector('.speed select');
  for(const x of [5,10,20])speed.add(new Option(x+'×',String(x)),speed.length-1);
  speed.value='5';
  if(!team)bench.querySelector('.program-size').textContent='VMAS 1.5.2';
  const blurb=panel.querySelector('.blurb');
  const intro=probe?t(
    'Local test on '+seed+' · '+index+'. The same four disks and box start in the same places. Only box mass changes from '+task+' to '+mass+'. ',
    '本地对照 '+seed+' · '+index+'。保持圆盘、箱子和目标的初始位置，仅把箱重从 '+task+' 改为 '+mass+'。'):
    team?t('Every 50 steps the team compares 24 ways to split the work. Switch to VMAS on this start to see four disks aim for one point. ',
      '团队每 50 步比较 24 种分工。切换到同一开局的 VMAS，可看四个圆盘各自瞄准同一点。'):
    t('VMAS guides each disk toward the same point. Switch to Team on this start to see how assigning different sides changes delivery time. ',
      'VMAS 让每个圆盘朝同一点前进。切换到同一开局的团队策略，观察分配不同推箱面如何影响送达时间。');
  blurb.textContent=intro+t('Crosses mark targets and arrows mark commands. Touching the green circle ends the run. Return tracks center progress.',
    '十字表示目标，箭头表示动作。箱子碰到绿色圆圈即送达，回报按中心距离的缩短量计算。');
  function button(cls,label,title,click){
    const b=document.createElement('button');b.className='transport-'+cls;b.type='button';
    b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=click;return b;
  }
  const jump=button('jump',t('First contact','首次接触'),
    t('Run from reset to the first disk–box contact','从初始状态运行到首次圆盘与箱子接触'),
    ()=>{jump.disabled=true;send('checkpoint')});
  const swap=button('swap',probe?t('Restore ','恢复 ')+task:t('Try mass ','试箱重 ')+(120-mass),
    probe?t('Restore the published mass on this start','在同一开局恢复原实验箱重'):
    t('Local test with the same start and a different mass','本地对照，保持开局不变，切换箱重'),
    ()=>change('shift',probe?'study':'mass'));
  swap.setAttribute('aria-pressed',String(probe));
  const status=document.createElement('span');
  status.className='transport-state';
  const massLabel=(probe?t('Test ','对照 '):t('Mass ','箱重 '))+mass;
  return {
    liveSource:true,
    mount(){panel.querySelector('.viewport').append(status,jump,swap)},
    hide(){},
    paint(s){
      const a=s.transport;
      mark(a.path,a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=a.first!==null||a.delivered||a.clock===1900;
      status.classList.toggle('reached',a.delivered);
      status.classList.toggle('expired',!a.delivered&&a.clock>=1900);
      const label=a.delivered?t('Delivered','已送达'):a.clock>=1900?t('Time limit','超时'):
        a.contact?t('Hit ','接触 ')+names(a.contact):a.replan&&!a.command?t('Assign','分配站位'):
        a.clock||a.command?t('Approach','接近'):t('Ready','就绪');
      status.textContent=massLabel+'  ·  '+label;
    }
  };
}
