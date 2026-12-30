import {sourceTrace} from '../jepa2265/trace.js';
import {menus,inset} from '../jepa2265/controls.js';
import {layouts} from './trials.js';
export {settings} from './trials.js';

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,layout}=options;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');p.delete('revision');
    p.set('task',task);p.set('layout',layout);
    if(key==='layout'&&value==='shuffle')value=String(crypto.getRandomValues(new Uint32Array(1))[0]);
    p.set(key,value);
    history.replaceState(null,'',url);reload();
  });
  const names={
    jepa:t('Letters','拼字'),cube:t('Cube','转方块'),
    marker:t('Marker','笔入筒'),airpods:t('Earbud','耳机入盒')
  };
  select('task',t('Task','任务'),Object.entries(names),task);
  const seeds=[[layouts[0],t('Default','默认')],[layouts[1],t('Seed 42','种子 42')],
    [layouts[2],t('README seed','作者示例')]];
  if(!layouts.includes(layout))seeds.push([layout,'#'+layout]);
  const start=select('layout',t('Starting positions','初始位置'),
    [...seeds,['shuffle',t('New seed','新种子')]],layout);
  start.title=layout==='default'?t('Unshifted scene','原始场景'):t('Seed ','种子 ')+layout;
  const size=panel.querySelector('.program-size');
  size.textContent='26,071 B';size.title=t('Size of policy.py alone','仅计 policy.py 的字节数');
  const note={
    jepa:t('Track each lift and the final spacing between letters.','观察每次抬升和最终字母间距。'),
    cube:t('Watch which gripper braces the cube as the other turns the slice.',
      '观察哪只夹爪稳住方块，哪只旋转单层。'),
    marker:t('The two pens in the cup must stay inside when the next marker goes in.',
      '放入新笔时，原有两支笔必须留在筒内。'),
    airpods:t('The gripper needs to touch the lid after seating the earbud.',
      '耳机放入后，夹爪还需接触盒盖。')
  }[task];
  const blurb=panel.querySelector('.blurb');
  blurb.textContent=note+t(
    ' New seed shifts each object group by up to 12 mm per axis. Select the inset for the controller’s latest image. ',
    '换种子后每组物体沿水平两轴各偏移最多 12 毫米。点击小窗查看控制器最近收到的图像。');
  const link=document.createElement('a');
  link.textContent=t('Drag objects in the author’s player ↗','在作者页面拖动物体 ↗');
  link.href='https://cheng-haha.github.io/DemoParty/#play';
  link.target='_blank';link.rel='noopener noreferrer';blurb.append(link);
  const sensor=inset(panel,t,1280,960);
  const mark=sourceTrace(panel,t,'policy.py','judge.py');
  return {
    liveSource:true,
    mount:sensor.mount,hide:sensor.hide,
    paint(s){
      const p=s.yam;
      mark(p.visits);
      if(s.reset||p.at===null)sensor.clear();
      if(p.pixels)sensor.paint(p.pixels,t('Top','顶视')+' · '+(p.at*.02).toFixed(2)+' s');
    }
  };
}
