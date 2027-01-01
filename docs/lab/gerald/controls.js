import {lookViewer} from './masks.js';
import {wristViewer} from './wrist.js';
import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {featured} from './plans.js';
import {slot,settings,layoutsFor,isLook,firstLook} from './trials.js?v=look1';
export {settings};

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,layout,revision,arm}=options;
  const {plan}=slot(layout);
  const look=isLook(plan),adaptive=revision==='adapt';
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('layout',layout);p.set('revision',revision);p.set('arm',arm);
    p.set(key,value);p.delete('line');
    if(key==='task')p.set('layout',look?firstLook(value,plan):featured[value].find(k=>slot(k).plan===plan)??layoutsFor(value,plan)[0]);
    if(key==='arm'&&isLook(value)&&(!look||plan==='table'&&value==='all')){
      p.set('layout',firstLook(task,value));p.set('revision','adapt');
    }
    if(key==='layout'&&slot(value).plan!==plan){
      const group=slot(value).plan;
      if(isLook(group)){p.set('arm',group);if(!look)p.set('revision','adapt')}
      else if(look)p.set('arm','original');
    }
    history.replaceState(null,'',url);reload();
  });
  const names={jepa:t('Letters','拼字'),cube_turn:t('Cube','转方块'),
    marker_insertion:t('Markers','笔入杯'),airpods_insertion:t('Earbud','耳机入盒'),
    jepa_perturbation:t('Recovery','拼字恢复')};
  const branches={letters:names.jepa,cube:names.cube_turn,markers:names.marker_insertion,earbud:names.airpods_insertion};
  const group={orig:t('Original','常规'),wide:'±180°',plus:'±180° +5 mm',first:t('Color test A','涂装测试 A'),final:t('Color test B','涂装测试 B'),
    table:t('Table only · ±180°','只换桌面 · ±180°'),all:t('Room & light · ±180°','联合换色 · ±180°')};
  const table=t('Table only','只换桌面'),room=t('All changes','全部换色');
  const coat=select('arm',t('Scene colors','场景配色'),look?[
    ['original',t('Stock','全部还原')],['table',table],...(plan==='all'?[
      ['other',t('Stock desk','只还原桌面')],['all',room]]:[])]:[
    ['original',t('Stock','原色')],['white',t('White','白色')],['red',t('Red','红色')],
    ['yellow',t('Yellow','黄色')],['green',t('Green','绿色')],['blue',t('Blue','蓝色')],
    ['light-grey',t('Gray','灰色')],['black',t('Black','黑色')]],arm);
  if(plan!=='all'){
    const more=document.createElement('optgroup');
    more.label=t('New starts · 2,974 B','新开局 · 2,974 B');
    if(!look)more.append(new Option(t('Table test','桌面挑战'),'table'));
    more.append(new Option(t('Room test','联合换色挑战'),'all'));coat.append(more);
  }
  select('task',t('Task','任务'),Object.entries(names),task);
  select('revision',t('Program','程序'),[['small','Small'],['robust','Robust'],['masked',t('Masked','遮角版')],['adapt',t('Adapt','换色版')]],revision);
  const start=select('layout',t('Frozen start by range and plan row','冻结开局与计划行号'),[],layout);
  function add(label,options){
    const section=document.createElement('optgroup');
    section.label=label;
    for(const id of options){
      const {index,plan}=slot(id);
      const suffix=plan==='orig'?'':plan==='wide'?' ±180°':plan==='plus'?' +5 mm':plan==='first'?' A':plan==='final'?' B':plan==='table'?t(' Desk',' 桌'):t(' Room',' 室');
      const opt=new Option('#'+index+suffix,id);
      opt.title=group[plan]+' · #'+index;
      section.append(opt);
    }
    start.append(section);
  }
  const picks=[...featured[task],...['first','final'].map(k=>layoutsFor(task,k)[0])];
  picks.push(firstLook(task,'table'),firstLook(task,'all'));
  if(task==='jepa')picks.push('all-570','all-0','table-252');
  add(t('Comparison starts','对照样本'),picks);
  for(const [key,label] of Object.entries(group)){
    const rest=layoutsFor(task,key).filter(i=>!picks.includes(i));
    add(label,rest);
  }
  start.value=String(layout);
  const small=revision==='small',masked=revision==='masked';
  const size=panel.querySelector('.program-size');
  size.textContent=adaptive?'2,974 B':small?'1,827 B':masked?'2,880 B':'2,862 B';
  size.title=t('Original packed bytes. Executed Python after decompression','原文件大小。解包后实际执行的 Python 大小')+' · '+(adaptive?'6,696 B':small?'3,711 B':masked?'6,606 B':'6,571 B');
  const note=plan==='first'||plan==='final'?t(
    'Color test '+(plan==='first'?'A':'B')+' uses the original ±0.65 rad range.',
    '涂装测试 '+(plan==='first'?'A':'B')+' 使用原始的 ±0.65 弧度范围。'):plan==='orig'?t('Original starts use ±0.65 rad.','原始开局的角度范围为 ±0.65 弧度。'):
    plan==='wide'||look?t('Starting angles span ±180°.','初始朝向覆盖 ±180°。'):
      t('Angles span ±180° and offsets extend 5 mm further.','初始朝向覆盖 ±180°，位置范围额外放宽 5 毫米。');
  const input=t(' Only camera images enter Python. Switch programs to repeat this start.','程序只看三路相机图像，自行判断任务。切换程序保留当前开局。');
  const scope=['wide','plus'].includes(plan)&&small?t(' The author reported only Robust on this range.','此范围作者只公布了 Robust 的成绩。'):'';
  const contrast=task==='airpods_insertion'&&!small&&!adaptive&&!look?t(
    'Switch the arm from Stock to White. Robust can mistake bright fingers for the earbud. Masked excludes the lower corners of the wrist image. Keep the same start to compare.',
    '把机械臂从原色切到白色。Robust 可能把亮色指尖当成耳机，遮角版会忽略腕部图像的两个下角。切换程序保留同一开局。'):null;
  const comparison=look?(plan==='table'?t(
    'Keep the start fixed. Switch Stock ↔ Table only, then compare Masked (2,880 B) with Adapt (2,974 B). The five task types share one RGB program.',
    '固定开局，在「全部还原」和「只换桌面」间切换。再对照遮角版（2,880 B）和换色版（2,974 B）。五种任务共用同一份 RGB 程序。'):t(
    'Keep one start. Stock desk restores the table alone. In letters, use To wrist A. Adapt pauses if its wrist target disappears. Step once to see what the program does next.',
    '同一开局有四种配色。「只还原桌面」保留双臂、墙面和灯光变化。拼字可选「到黄 A 腕图」。换色版丢失腕部目标时自动暂停，点「单步」查看后续。')):null;
  const blurb=panel.querySelector('.blurb'),info=comparison||contrast||note+input+scope;
  blurb.textContent=info;
  if(!look){
    const jump=document.createElement('a'),url=new URL(location.href);
    url.searchParams.set('layout','table-2');url.searchParams.set('revision','adapt');
    url.searchParams.set('task','jepa');url.searchParams.set('arm','table');url.searchParams.delete('line');
    jump.href=url.href;jump.className='desk-jump';jump.textContent=t('Try new table colors ↗','试换桌面颜色 ↗');
    jump.onclick=event=>{
      if(event.button||event.metaKey||event.ctrlKey||event.shiftKey)return;
      event.preventDefault();history.replaceState(null,'',url);reload();
    };
    blurb.after(document.createTextNode(' '),jump);
  }
  const sensor=inset(panel,t),wrist=contrast?wristViewer(panel,t):null;
  const camera={head:t('Head','头部'),wrist0:t('Left','左腕'),wrist1:t('Right','右腕')};
  const lens=look||adaptive?lookViewer(ctx,camera,look):null;
  const mark=sourceTrace(panel,t,small?'small.py':'robust.py');
  let last='',reported=false;
  return {
    originals(raw){
      const file=document.createElement('a');
      file.href=new URL(revision+'.bin',import.meta.url);
      file.download=revision+'.py';
      file.textContent=t('Download packed Python','下载压缩的 Python 原件')+' · '+size.textContent;
      raw.append(document.createElement('br'),file);
    },
    liveSource:true,
    mount(){sensor.mount();wrist?.mount();lens?.mount()},
    hide(){sensor.hide()},
    paint(s){
      const p=s.paired;
      mark(p.visits,p.line);
      lens?.paint(p,s);
      if(arm==='original'&&layout===757&&revision==='robust'&&reported!==(p.pass!=null)){
        reported=p.pass!=null;
        blurb.textContent=p.pass==null?info:t(
          'The author recorded a miss for Robust on this start. The live score uses the current objects and contacts. Switch to Small to repeat the same seed.',
          '作者记录中 Robust 在这一局失手。此处按当前物体姿态与接触状态独立判分，切换 Small 可用同一开局对照。');
      }
      if(s.reset||p.at===null){sensor.clear();wrist?.clear();last=''}
      if(p.wrist)wrist?.paint(p.wrist);
      if(p.pixels)last=camera[p.which]+' · '+(p.at*.002).toFixed(3)+' s';
      const where=p.branch?t(' · Ran ',' · 执行')+branches[p.branch.name]+' L'+p.branch.line:'';
      if(p.pixels)sensor.paint(p.pixels,last+where);
      else if(last){
        const button=panel.querySelector('.piper-camera');
        if(button&&button.lastElementChild.textContent!==last+where){
          button.lastElementChild.textContent=last+where;
          button.setAttribute('aria-label',t('Last camera image, ','最近相机图像，')+last+where);
        }
      }
      if(p.seed)start.title=group[plan]+' · #'+slot(layout).index+' · '+t('Seed ','种子 ')+p.seed;
    }
  };
}
