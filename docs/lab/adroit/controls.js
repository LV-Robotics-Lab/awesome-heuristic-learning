import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {settings,tasks} from './settings.js';
export {settings};

export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,revision,layout}=options,ball=task==='relocate',def=tasks[task];
  const pulse=revision==='pulse';
  const mark=pulse?sourceTrace(panel,t,'f.py'):sourceTrace(panel,t,task+'.py','door.py');
  if(pulse)panel.querySelector('.program-size').textContent='286 B';
  const pick=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',task);u.searchParams.set('layout',String(layout));
    u.searchParams.set('revision',revision);u.searchParams.delete('line');
    if(key==='task'){u.searchParams.delete('revision');u.searchParams.delete('layout')}
    u.searchParams.set(key,value);
    const next=settings(u.searchParams);
    for(const [name,v] of Object.entries(next))u.searchParams.set(name,String(v));
    history.replaceState(null,'',u);
    reload();
  });
  pick('task',t('Adroit task','灵巧手任务'),Object.entries(tasks).map(([id,item])=>[id,t(...item.name)]),task);
  pick('revision',t('Policy','控制器'),Object.entries(def.versions).map(([id,item])=>[id,t(...item)]),revision);
  pick('layout',t('Initial seed','初始种子'),Array.from({length:64},(_,i)=>[i+1,'#'+(def.seed+i)]),layout);
  if(!document.getElementById('adroit-style')){
    const link=document.createElement('link');
    link.id='adroit-style';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  panel.querySelector('.bench').classList.add('adroit');
  panel.querySelector('.blurb').textContent=pulse?t(
    'Advay’s 286 B program reads the nail height and times the strike with five smooth switches. Try all three controllers on the same nail.',
    'Advay 的 286 B 程序读取钉高，用五个平滑开关控制挥锤时机。可以在同一根钉子上依次试三种控制器。'):ball?t(
    'Move the orange ball inside the green sphere. Step 200 decides the result. On seed 20006, compare the offset grasp with the lighter grip after lifting.',
    '把橙球移入绿色目标球。第 200 步决定结果。用种子 20006 对照偏置抓取与抬起后放松，观察球是否滑出目标。'):t(
    'Press the nail to within 10 mm of its goal by step 200. Try seed 10001 with Height, Fixed and Advay’s 286 B rule. Two of the three read the nail height.',
    '第 200 步时，钉子须距目标小于 10 毫米。用种子 10001 对照三种控制器，观察读取钉高如何改变挥锤方向。');
  const phase=document.createElement('span'),jump=document.createElement('button');
  phase.className='adroit-state';jump.className='adroit-jump';jump.type='button';
  jump.textContent=ball?t('Before lift','抬手前'):t('Before swing','挥锤前');
  jump.title=t('Run from reset to the selected decision','从初始状态运行到指定决策步');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  const names={reach:['Reach','接近'],lower:['Lower','下移'],close:['Grip','握紧'],lift:['Lift','抬起'],soften:['Light grip','放松'],swing:['Swing','挥动']};
  return {
    liveSource:true,
    mount(){panel.querySelector('.viewport').append(phase,jump)},
    hide(){},
    paint(s){
      const a=s.adroit;
      mark(a.path,a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=a.jumpReady;
      phase.classList.toggle('reached',a.ok);
      const label=a.clock===200?(a.ok?t('Success','成功'):t('Miss','未达标')):t(...names[a.stage]);
      phase.textContent=label+'  ·  '+a.hits+t(' hits',' 步达标');
    }
  };
}
