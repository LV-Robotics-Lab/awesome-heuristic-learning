import {wristViewer} from './wrist.js';
import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {featured} from './plans.js';
import {slot,settings,layoutsFor} from './trials.js?v=arm1';
export {settings};

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,layout,revision,arm}=options;
  const {plan}=slot(layout);
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('layout',layout);p.set('revision',revision);p.set('arm',arm);
    p.set(key,value);p.delete('line');
    if(key==='task')p.set('layout',featured[value].find(k=>slot(k).plan===plan)??layoutsFor(value,plan)[0]);
    history.replaceState(null,'',url);reload();
  });
  const names={jepa:t('Letters','拼字'),cube_turn:t('Cube','转方块'),
    marker_insertion:t('Markers','笔入杯'),airpods_insertion:t('Earbud','耳机入盒'),
    jepa_perturbation:t('Recovery','拼字恢复')};
  const branches={letters:names.jepa,cube:names.cube_turn,markers:names.marker_insertion,earbud:names.airpods_insertion};
  const group={orig:t('Original','常规'),wide:'±180°',plus:'±180° +5 mm',first:t('Color test A','涂装测试 A'),final:t('Color test B','涂装测试 B')};
  select('arm',t('Arm color','机械臂配色'),[
    ['original',t('Stock','原色')],['white',t('White','白色')],['red',t('Red','红色')],
    ['yellow',t('Yellow','黄色')],['green',t('Green','绿色')],['blue',t('Blue','蓝色')],
    ['light-grey',t('Gray','灰色')],['black',t('Black','黑色')]],arm);
  select('task',t('Task','任务'),Object.entries(names),task);
  select('revision',t('Program','程序'),[['small','Small'],['robust','Robust'],['masked',t('Masked','遮角版')]],revision);
  const start=select('layout',t('Frozen start by range and plan row','冻结开局与计划行号'),[],layout);
  function add(label,options){
    const section=document.createElement('optgroup');
    section.label=label;
    for(const id of options){
      const {index,plan}=slot(id);
      const suffix=plan==='orig'?'':plan==='wide'?' ±180°':plan==='plus'?' +5 mm':plan==='first'?' A':' B';
      const opt=new Option('#'+index+suffix,id);
      opt.title=group[plan]+' · #'+index;
      section.append(opt);
    }
    start.append(section);
  }
  const picks=[...featured[task],...['first','final'].map(k=>layoutsFor(task,k)[0])];
  add(t('Comparison starts','对照样本'),picks);
  for(const [key,label] of Object.entries(group)){
    const rest=layoutsFor(task,key).filter(i=>!picks.includes(i));
    add(label,rest);
  }
  start.value=String(layout);
  const small=revision==='small',masked=revision==='masked';
  const size=panel.querySelector('.program-size');
  size.textContent=small?'1,827 B':masked?'2,880 B':'2,862 B';
  size.title=t('Original packed bytes. Executed Python after decompression','原文件大小。解包后实际执行的 Python 大小')+' · '+(small?'3,711 B':masked?'6,606 B':'6,571 B');
  const note=plan==='first'||plan==='final'?t(
    'Color test '+(plan==='first'?'A':'B')+' uses the original ±0.65 rad range.',
    '涂装测试 '+(plan==='first'?'A':'B')+' 使用原始的 ±0.65 弧度范围。'):plan==='orig'?t('Original starts use ±0.65 rad.','原始开局的角度范围为 ±0.65 弧度。'):
    plan==='wide'?t('Starting angles span ±180°.','初始朝向覆盖 ±180°。'):
      t('Angles span ±180° and offsets extend 5 mm further.','初始朝向覆盖 ±180°，位置范围额外放宽 5 毫米。');
  const input=t(' Only camera images enter Python. Switch programs to repeat this start.','程序只看三路相机图像，自行判断任务。切换程序保留当前开局。');
  const scope=['wide','plus'].includes(plan)&&small?t(' The author reported only Robust on this range.','此范围作者只公布了 Robust 的成绩。'):'';
  const contrast=task==='airpods_insertion'&&!small?t(
    'Switch the arm from Stock to White. Robust can mistake bright fingers for the earbud. Masked excludes the lower corners of the wrist image. Keep the same start to compare.',
    '把机械臂从原色切到白色。Robust 可能把亮色指尖当成耳机，遮角版会忽略腕部图像的两个下角。切换程序保留同一开局。'):null;
  const blurb=panel.querySelector('.blurb'),info=contrast||note+input+scope;
  blurb.textContent=info;
  const sensor=inset(panel,t),wrist=contrast?wristViewer(panel,t):null;
  const camera={head:t('Head','头部'),wrist0:t('Left','左腕'),wrist1:t('Right','右腕')};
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
    mount(){sensor.mount();wrist?.mount()},
    hide(){sensor.hide()},
    paint(s){
      const p=s.paired;
      mark(p.visits,p.line);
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
