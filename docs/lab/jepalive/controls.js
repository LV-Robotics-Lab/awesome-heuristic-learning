import {sourceTrace} from '../jepa2265/trace.js';
import {settings,seeds,conditions} from './trials.js?v=swap1';
import {blocks,permutations,example,variantFor,project} from './arms.js';
export {settings};

const sizes={tracking:'3,767 B',jepa:'1,793 B',cube:'1,662 B',marker:'1,496 B'};
const policy='https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/4a611fdd5a1fe1f1a2d8d29bc0f31a300db659f5/policy.py';

export function controls({panel,options,t,reload}){
  const {task,seed,revision}=options,{reactive,recorded,index,paired}=conditions(options);
  const q=s=>panel.querySelector(s),root=q('.bench'),header=q('.stage-head');
  const names={tracking:t('Restore J','复位 J'),jepa:t('Letters','拼字'),swap:t('Swap letters','换位拼字'),cube:t('Cube','转方块'),marker:t('Markers','笔入杯')};
  const modes={reactive:t('Vision','视觉触发'),scheduled:t('Timed','定时触发')};
  root.classList.add('tabletop','piper');
  header.querySelector('strong')?.remove();
  function change(key,value){
    const url=new URL(location.href),p=url.searchParams;
    p.set(key,value);p.delete('line');
    if(key==='task'&&value==='swap'){
      p.set('layout',example);p.set('revision','reset');
    }else if(key==='task'){
      p.set('layout',seeds[value][index]);
      if(value==='tracking'&&index===2)p.set('revision','scheduled');
      else p.delete('revision');
    }else{
      // Explicitly preserve the scene when comparing the trigger rules.
      p.set('task',paired?'swap':task);
      if(paired&&key!=='revision')p.set('revision',revision);
      if(key==='revision')p.set('layout',seed);
    }
    history.replaceState(null,'',url);
    reload();
  }
  function select(name,key,choices,current){
    const el=document.createElement('select');
    el.className='table-'+key;
    el.title=name;el.setAttribute('aria-label',name);
    if(paired&&key==='layout'){
      for(const n of blocks){
        const group=document.createElement('optgroup');
        group.label=t('Slot positions ','槽位组 ')+n;
        for(const order of permutations)group.append(new Option(n+' · '+order,n+'-'+order));
        el.append(group);
      }
    }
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
  select(t('Task','任务'),'task',Object.entries(names),paired?'swap':task);
  if(task==='tracking')select(t('When to grasp','抓取时机'),'revision',Object.entries(modes),revision);
  const group=[t('Standard','标准'),t('Shifted','偏移'),t('INTACT','INTACT')];
  if(paired)select(t('Layout and letter order','槽位组和字母顺序'),'layout',[],seed);
  else select(t('Layout seed','布局种子'),'layout',seeds[task].map((n,i)=>[n,group[i]]),seed);
  const size=q('.program-size');
  const intact=index===2&&!reactive||task==='tracking'&&!reactive;
  size.textContent=intact?'4,430 B':sizes[task];
  size.title=intact?t('Complete INTACT policy file.','INTACT 完整策略文件。'):
    t('Trinkle’s byte count for this task. Original shows the shared files.','Trinkle 报告的单任务代码字节数。原始代码页展示共享文件。');
  if(paired){
    root.classList.add('piper-paired');
    size.textContent=paired.bytes.toLocaleString('en-US')+' B';
    size.title=t('Full five-task Python program, including calibration and inverse kinematics.',
      '五项任务共用的完整 Python 程序，含标定和逆运动学。');
  }
  const note=paired?t(
    'Choose which hand to use and what it does after release. The two switches keep the same scene and the same camera image. The number selects a set of positions, the letters give their order from left to right.',
    '分别切换选臂方式和放开后的动作，保持同一开局和相机图像。编号代表槽位组，后面的字母是桌面上从左到右的排列。'):{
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
  if(paired){
    const link=document.createElement('a');
    link.className='upstream';link.textContent=t('All 384 starts','384 个开局');
    link.href=project+'ARMS.md';link.target='_blank';link.rel='noopener noreferrer';
    q('.references').append(link);
  }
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
  const bar=document.createElement('div');
  const moves=[t('Choose','选臂'),t('Approach','接近'),t('Lower','下降'),t('Grip','闭合'),
    t('Lift','抬起'),t('Carry','移动'),t('Lower','放下'),t('Release','松开'),
    paired?.retract?t('Return','回位'):t('Hover','悬停')];
  if(paired){
    bar.className='piper-methods';
    function switchPair(name,labels,isSecond,getMode){
      const group=document.createElement('div');
      group.setAttribute('role','group');group.setAttribute('aria-label',name);
      const title=document.createElement('span');title.textContent=name;
      group.append(title);
      labels.forEach((label,i)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=label;
        button.setAttribute('aria-pressed',String(!!i===isSecond));
        button.onclick=()=>{if(!!i!==isSecond)change('revision',getMode(!!i))};
        group.append(button);
      });
      bar.append(group);
    }
    switchPair(t('Assign by','按'),[t('Letter','字母'),t('Side','抓点')],paired.side,v=>variantFor(v,paired.retract));
    switchPair(t('After release','松手后'),[t('Hover','悬停'),t('Return','回位')],paired.retract,v=>variantFor(paired.side,v));
  }
  let last=-1;
  function mount(){
    q('.viewport').append(inset,badge);
    if(paired)q('.viewport').append(bar);
  }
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
      inset.hidden=false;caption.textContent=(paired?t('Input','原图'):'RGB')+' · '+p.rgbAt.toFixed(2)+' s';
      inset.setAttribute('aria-label',t('Last head camera image at ','最近的头部相机图像，')+p.rgbAt.toFixed(2)+t(' seconds',' 秒'));
    }
    if(paired){
      const h=p.hand;
      badge.hidden=!h;
      if(h)badge.textContent=h.letter+' · '+(h.side===1?t('Right','右臂'):t('Left','左臂'))+' · '+moves[h.segment];
      return;
    }
    badge.hidden=!p.pressure;
    if(p.pressure)badge.textContent=t('Push ','外力 ')+p.pressure+' / 4';
  }
  return {liveSource:true,mount,paint,hide(){expand(false)}};
}
