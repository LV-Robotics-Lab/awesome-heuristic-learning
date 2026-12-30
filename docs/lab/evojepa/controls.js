import {sourceTrace} from '../jepa2265/trace.js';
import {menus} from '../jepa2265/controls.js';
import {starts,settings} from './trials.js';
import {display} from './image.js';
export {settings};

export function controls(ctx){
  const {panel,t,options,reload,send}=ctx,{task,index,seed,revision}=options;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');p.set('task',task);p.set('revision',revision);p.set('layout',seed);
    p.set(key,value);
    if(key==='task')p.set('layout',starts[value][0][1]);
    history.replaceState(null,'',url);reload();
  });
  panel.querySelector('.bench').classList.add('evojepa');
  const names={plain:t('Plain','普通'),push:t('Push','推移'),late:t('Late push','晚推移')};
  select('task',t('Condition','条件'),Object.entries(names),task);
  select('revision',t('Version and second image cycle','版本及第二帧拍数'),
    [['v2','v2 · 207'],['v1','v1 · 201']],revision);
  const root=select('layout',t('Test row','测试样本'),starts[task].map(([i,n])=>[n,'#'+i]),seed);
  root.title='#'+index+' · '+t('Seed ','种子 ')+seed;
  const final=revision==='v2',file=final?'solution.py':'v1.py';
  const size=panel.querySelector('.program-size');
  size.textContent=final?'2,867 B':'2,673 B';
  size.title=file+t(' · controller only',' · 仅策略程序');
  panel.querySelector('.blurb').textContent=t(
    'J and A share the first image. E and P share the second, taken 120 ms later in v2. Open the inset for the original pixels and planned grasps.',
    '第一帧定位 J 和 A，第二帧定位 E 和 P。v2 的第二帧晚了 120 毫秒。点开小窗可查看原始像素和抓取规划。');
  const view=display(panel,t),mark=sourceTrace(panel,t,file,'eye.py');
  const jump=document.createElement('button'),badge=document.createElement('span');
  jump.type='button';jump.className='evo-jump';
  jump.title=t('Run from reset to the next camera call','从初始状态运行到对应相机调用');
  jump.onclick=()=>send('checkpoint');
  badge.className='piper-push';badge.hidden=true;
  let last;
  return {
    liveSource:true,
    mount(){
      const item=panel.querySelector('.table-source')?.selectedOptions[0];
      if(item?.value==='evojepa')item.textContent='zirui · '+size.textContent;
      view.mount();panel.querySelector('.viewport').append(jump,badge);
    },
    paint(s){
      const p=s.evo;
      mark(p.visits,p.active);
      if(p===last)return;
      last=p;
      if(s.reset||!p.frames)view.clear();
      view.paint(p.updates);
      jump.textContent=t('Go to image ','运行到第 ')+(p.frames===1?2:1)+t('',' 帧');
      badge.hidden=!p.pressure;
      if(p.pressure)badge.textContent=t('Pushing ','推移 ')+p.pressure;
    }
  };
}
