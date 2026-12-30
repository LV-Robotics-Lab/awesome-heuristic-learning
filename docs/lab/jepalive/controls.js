import {sourceTrace} from '../jepa2265/trace.js';
import {settings,seeds,conditions} from './trials.js';
export {settings};

const sizes={tracking:'3,767 B',jepa:'1,793 B',cube:'1,662 B',marker:'1,496 B'};
const policy='https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/4a611fdd5a1fe1f1a2d8d29bc0f31a300db659f5/policy.py';

export function controls({panel,options,t,reload}){
  const {task,seed,revision}=options,{reactive,recorded,index}=conditions(options);
  const q=s=>panel.querySelector(s),root=q('.bench'),header=q('.stage-head');
  const names={tracking:t('Restore J','复位 J'),jepa:t('Letters','拼字'),cube:t('Cube','转方块'),marker:t('Markers','笔入杯')};
  const modes={reactive:t('Vision','视觉触发'),scheduled:t('Timed','定时触发')};
  root.classList.add('tabletop','piper');
  header.querySelector('strong')?.remove();
  function change(key,value){
    const url=new URL(location.href),p=url.searchParams;
    p.set(key,value);p.delete('line');
    if(key==='task'){
      p.set('layout',seeds[value][index]);
      if(value==='tracking'&&index===2)p.set('revision','scheduled');
      else p.delete('revision');
    }else{
      // Explicitly preserve the scene when comparing the trigger rules.
      p.set('task',task);
      if(key==='revision')p.set('layout',seed);
    }
    history.replaceState(null,'',url);
    reload();
  }
  function select(name,key,choices,current){
    const el=document.createElement('select');
    el.className='table-'+key;
    el.title=name;el.setAttribute('aria-label',name);
    for(const [id,label] of choices){
      if(key==='layout'){
        const group=document.createElement('optgroup');group.label=label;
        group.append(new Option(id,id));el.append(group);
        if(id===current)el.title=name+' · '+label+' · '+id;
      }else el.add(new Option(label,id));
    }
    el.value=String(current);
    el.onchange=()=>change(key,el.value);
    header.insertBefore(el,q('.elapsed'));
  }
  select(t('Task','任务'),'task',Object.entries(names),task);
  if(task==='tracking')select(t('When to grasp','抓取时机'),'revision',Object.entries(modes),revision);
  const group=[t('Standard','标准'),t('Shifted','偏移'),t('INTACT','INTACT')];
  select(t('Layout seed','布局种子'),'layout',seeds[task].map((n,i)=>[n,group[i]]),seed);
  const size=q('.program-size');
  const intact=index===2&&!reactive||task==='tracking'&&!reactive;
  size.textContent=intact?'4,430 B':sizes[task];
  size.title=intact?t('Complete INTACT policy file.','INTACT 完整策略文件。'):
    t('Trinkle’s byte count for this task. Original shows the shared files.','Trinkle 报告的单任务代码字节数。原始代码页展示共享文件。');
  const note={
    tracking:reactive?t('Trinkle waits for five steady readings of J. Compare Timed on the same layout to see when INTACT takes each photo.',
      'Trinkle 等待 J 连续五次观测稳定。保持布局不变切换到定时触发，比较 INTACT 的拍照时机。'):
      t('INTACT looks four times on a fixed schedule. Compare Vision on the same layout to let Trinkle decide when J has stopped.',
      'INTACT 在四个固定时刻拍照。保持布局不变切换到视觉触发，改由 Trinkle 判断 J 是否已停稳。'),
    jepa:t('Both arms work from one photo. Watch the left arm place J and E, then the right arm place P and A.',
      '双臂共用一张照片。先看左臂摆好 J 和 E，再看右臂放置 P 和 A。'),
    marker:t('Both grippers use a single photo to find the markers. Can they lift both high enough and release them inside the cup?',
      '两只夹爪根据同一张照片定位笔。看它们能否举起两支笔并放进杯内。'),
    cube:t('The left gripper holds the base as the right turns the top layer. Watch for simultaneous contact during the turn.',
      '左爪握住底座，右爪旋转顶层。观察转动时两只夹爪是否同时接触。')
  }[task];
  q('.blurb').textContent=(recorded?'':t('New pairing. ','新组合。'))+note+
    t(' Select the inset for the last camera image.','点小窗可放大最近一帧相机图像。');
  if(reactive){
    const link=document.createElement('a');
    link.className='upstream';link.textContent=t('Planner','规划代码');
    link.href=policy;link.target='_blank';link.rel='noopener noreferrer';
    q('.references').append(link);
  }
  const inset=document.createElement('button');
  inset.type='button';inset.className='piper-camera';inset.hidden=true;
  const canvas=document.createElement('canvas'),caption=document.createElement('span');
  canvas.width=320;canvas.height=240;
  const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(320,240);
  const badge=document.createElement('span');badge.className='piper-push';badge.hidden=true;
  inset.append(canvas,caption);
  function expand(on){
    inset.setAttribute('aria-expanded',String(on));
    inset.title=on?t('Shrink camera image','缩小相机图像'):t('Last image used by the controller','策略最近读取的图像');
  }
  expand(false);
  inset.onclick=()=>expand(inset.getAttribute('aria-expanded')!=='true');
  inset.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();expand(false)}};
  const mark=sourceTrace(panel,t,'policy.py',reactive?'tracking.py':'');
  let last=-1;
  function mount(){q('.viewport').append(inset,badge)}
  function paint(s){
    const p=s.piper;
    mark(p.visits);
    if(s.reset||p.rgbAt<0){
      last=-1;inset.hidden=true;expand(false);
    }
    if(p.pixels&&p.frames!==last){
      const v=p.pixels,out=image.data;
      for(let j=0,k=0;j<v.length;){
        out[k++]=v[j++];out[k++]=v[j++];out[k++]=v[j++];out[k++]=255;
      }
      ctx.putImageData(image,0,0);last=p.frames;
      inset.hidden=false;caption.textContent='RGB · '+p.rgbAt.toFixed(2)+' s';
      inset.setAttribute('aria-label',t('Last head camera image at ','最近的头部相机图像，')+p.rgbAt.toFixed(2)+t(' seconds',' 秒'));
    }
    badge.hidden=!p.pressure;
    if(p.pressure)badge.textContent=t('Push ','外力 ')+p.pressure+' / 4';
  }
  return {liveSource:true,mount,paint,hide(){expand(false)}};
}
