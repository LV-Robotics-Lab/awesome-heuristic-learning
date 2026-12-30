import {sourceTrace} from '../jepa2265/trace.js';
import {menus,inset} from '../jepa2265/controls.js';
import {starts,settings} from './trials.js';
export {settings};

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,seed,index}=options;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');p.delete('revision');
    p.set('task',task);p.set(key,value);
    if(key==='task')p.set('layout',starts[value][0][1]);
    history.replaceState(null,'',url);reload();
  });
  const names={
    plain:t('Letters','拼字'),push:t('Push','推移'),late:t('Late push','晚推移'),
    cube:t('Cube','转方块'),marker:t('Markers','笔入杯'),buds:t('Earbuds','耳机入盒')
  };
  const faces=['Blue','Yellow','Red','Green','Orange','White'];
  const colors=['蓝','黄','红','绿','橙','白'];
  select('task',t('Task','任务'),Object.entries(names),task);
  const optionsList=starts[task].map(([id,n],j)=>[n,'#'+id+(task==='cube'?' · '+t(faces[j],colors[j]):'')]);
  const start=select('layout',t('Holdout row','测试样本'),optionsList,seed);
  start.title='#'+index+' · '+t('Seed ','种子 ')+seed;
  const size=panel.querySelector('.program-size');
  size.textContent='4,948 B';size.title='brain.py (4,226 B) + eye.py (722 B)';
  const note={
    plain:t('Both arms read the same moving camera. A closer look can change the next grasp.',
      '双臂共用一台移动相机。再次观察可以改变下一次抓取。'),
    push:t('A horizontal push lasts 140 ms. Watch for another photo before the grippers close.',
      '水平推力持续 140 毫秒。留意夹爪合拢前的下一次拍照。'),
    late:t('The push now comes later in the approach. Can the controller still detect the move?',
      '这次推力在接近物体的后段才出现。控制器还能发现移动吗？'),
    cube:t('Compare six starting faces. The left arm may reorient the cube before both grippers turn it.',
      '可比较六种起始朝向。左臂可能先调整方块朝向，再由双爪转动。'),
    marker:t('Each pen has its own cup. Both cup locations change with the selected start.',
      '每支笔各有一个杯子，杯子位置随起点改变。'),
    buds:t('The right gripper closes the lid once both earbuds are inside.',
      '两只耳机都进入盒中后，右夹爪负责合盖。')
  }[task];
  panel.querySelector('.blurb').textContent=note+t(
    ' Select the inset to inspect the last RGB image.','点小窗查看最近一张 RGB 图像。');
  const sensor=inset(panel,t,1280,840);
  const badge=document.createElement('span');badge.className='piper-push';badge.hidden=true;
  const mark=sourceTrace(panel,t,'brain.py','eye.py');
  return {
    liveSource:true,
    mount(){sensor.mount();panel.querySelector('.viewport').append(badge)},
    hide:sensor.hide,
    paint(s){
      const p=s.robot5;
      mark(p.visits);
      if(s.reset||p.at===null)sensor.clear();
      if(p.pixels)sensor.paint(p.pixels,'RGB · '+(p.at*.004).toFixed(2)+' s');
      badge.hidden=!p.pressure;
      if(p.pressure)badge.textContent=t('Pushing ','正在推移 ')+p.pressure;
    }
  };
}
