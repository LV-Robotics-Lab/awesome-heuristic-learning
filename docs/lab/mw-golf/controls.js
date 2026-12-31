const notes={
  'mw-push':['Below 50 mm of opening, the hand starts steering toward the goal. Follow the orange cylinder into the green 50 mm sphere.','开度小于 50 毫米时，手部开始朝目标移动。看橙色圆柱能否进入绿色的 50 毫米目标球。'],
  'mw-pick-place':['The opening chooses the aim. Height error controls the fingers. Carry the cylinder within 70 mm of the raised goal.','开度决定瞄准点，高度差控制手指。把圆柱送到悬空目标 70 毫米以内。'],
  'mw-peg-insert-side':['The program tracks the grasp site. The judge tracks the peg tip and doubles y and z errors. The green ellipsoid shows the exact limit.','程序跟踪抓取点，判分跟踪销头，y 与 z 误差要加倍。绿色椭球显示达标范围。'],
  'mw-reach':['The program steers the hand toward the goal. The amber point between the fingertips must enter the green sphere within 500 calls.','程序控制手部靠近目标。两指尖之间的橙色判分点须在 500 次决策内进入绿色球体。'],
  'mw-button-press-topdown':['Watch the button height as Sawyer presses. Only vertical error matters. The green bracket marks ±24 mm.','观察 Sawyer 按压时按钮高度的变化。这里只看竖直误差，绿色区间为目标上下各 24 毫米。'],
  'mw-window-open':['A gain of 99 clips many commands at full speed. Move the handle along x into the green interval.','99 倍增益让很多指令达到上限。把手沿 x 滑入绿色区间即可达标。'],
  'mw-window-close':['The first MT1 observation precedes the final 200 mm slide at reset. Step through the blue input marker, then watch MT1 refresh it.','重置时，首帧观测还没有体现滑轨最后 200 毫米的位移。单步看蓝色观测点，下一帧会更新。'],
  'mw-drawer-open':['As the hand drops below 143 mm, the y command turns negative. Watch the fingers catch the handle and pull.','手部低于约 143 毫米时，y 指令转为负值。观察手指如何勾住把手并回拉。'],
  'mw-drawer-close':['Four adjacent readings minus one constant drive the whole arm. Compare #300094 and #300095 and watch the 65 mm threshold.','连续四项观测减去同一个常数就能控制手臂。对照 300094 和 300095，观察误差能否降到 65 毫米。'],
  'mw-door-open':['A height difference steers x. Find the first contact to see which part actually pulls the handle. Compare #300000 and #300020.','高度差控制横移。定位首次接触，看看究竟是哪一部位拉动把手。可对照 300000 和 300020。']
};
const node=(tag,cls,text='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
};

function meter(t,task){
  const box=node('div','mw-output');
  const title=node('strong','mw-output-title');
  const grid=node('div','mw-bars'),readings=node('output','mw-readings');
  const gauge=node('div','mw-width'),fill=node('i',''),threshold=node('b','');
  const cut=task==='mw-peg-insert-side'?44:50;
  threshold.style.left=cut+'%';
  gauge.append(fill,threshold);box.append(title,readings,gauge,grid);
  const items=['X','Y','Z',t('Grip','手指')].map(key=>{
    const block=node('div','mw-axis');
    const label=node('span','',key),value=node('b',''),rail=node('div','mw-rail'),bar=node('i','');
    rail.append(bar);block.append(label,value,rail);grid.append(block);return {value,bar};
  });
  const names={
    target:['Mocap target · mm','指令位置 · 毫米'],fingers:['Two finger controls','双指控制量'],
    sense:['New hand xyz + opening','最新手部 xyz 与开度'],
    o:['Hand xyz + opening','手部 xyz 与开度'],goal:['Goal xyz','目标 xyz'],hand:['Hand position','手部位置'],
    carry:['Opening test','开度判断'],offset:['First index','起始下标'],aim:['Aim point','瞄准点'],
    diff:['Difference','差值'],move:['Motion command','位移指令'],grip:['Close fingers','闭合手指'],
    approach:['Hand to peg','从手部到销'],insert:['Peg to goal','从销到目标'],x:['Handle x','把手 x'],
    height:['Height × 7','高度 × 7'],y:['Y command','Y 轴指令'],slice:['Read o[2:6]','读取 o[2:6]'],
    left:['First vector','第一个向量'],right:['Second vector','第二个向量'],ratio:['Component ratios','分量比值']
  };
  function num(v){
    if(typeof v==='boolean')return v?t('True','真'):t('False','假');
    return Number.isInteger(v)?String(v):Number(v.toFixed(4)).toString();
  }
  return {box,paint(s){
    const impact=s.key==='physics'&&s.contact;
    const special=s.key==='target'||s.key==='fingers'||s.key==='sense'||impact;
    const values=special?null:s.action||s.raw,ready=!!s.action;
    const isWidth=s.key==='carry';
    box.classList.toggle('reading',!values);
    grid.hidden=!values;readings.hidden=!!values;gauge.hidden=!isWidth;
    if(impact){
      title.textContent=t('Signed contact distance','接触有符号距离');
      readings.textContent=s.touched.map(c=>'#'+c.i+' '+(c.dist*1000).toFixed(3)+' mm').join('   ');
      return;
    }
    if(!values){
      title.textContent=t(...(names[s.key]||names.o));
      const v=s.key==='target'?Array.from(s.target,x=>Number((1000*x).toFixed(2))):
        s.key==='fingers'?Array.from(s.ctrl):s.sensed||s.intermediate||Array.from(s.input.slice(0,4));
      if(isWidth){
        const opening=s.input[3]*100;
        const digits=Math.abs(opening-cut)<.005?5:2;
        readings.textContent=opening.toFixed(digits)+' mm '+(v[0]?'<':'≥')+' '+cut+' mm';
        fill.style.width=opening+'%';
      }else readings.textContent=v.map(num).join('   ');
      return;
    }
    title.textContent=ready?t('Clipped command','裁剪后指令'):t('Raw command','程序输出');
    for(const [i,{value,bar}] of items.entries()){
      const x=values[i];
      value.textContent=x===0?'0':Math.abs(x)>=100?x.toPrecision(2):Math.abs(x)<.005?'≈0':x.toFixed(2);
      // Unscaled numbers remain visible before clipping. Bars represent
      // actuator range and only light up once clip() has executed.
      const p=ready?x*50:0;
      bar.style.left=(50+Math.min(p,0))+'%';bar.style.width=Math.abs(p)+'%';
      bar.classList.toggle('negative',p<0);
    }
  }};
}

export function mwControls({panel,t,options,send},pick,mark){
  const {task,seed}=options;
  if(!document.getElementById('mw-golf-style')){
    const sheet=document.createElement('link');
    sheet.rel='stylesheet';sheet.href=new URL('./style.css',import.meta.url);
    sheet.id='mw-golf-style';document.head.append(sheet);
  }
  panel.querySelector('.bench').classList.add('mw-golf');
  const drawer=task==='mw-drawer-close',door=task==='mw-door-open';
  const choices=Array.from({length:500},(_,i)=>[300000+i,'#'+(300000+i)]);
  const layout=pick('layout',t('Held-out seed','测试种子'),choices,seed);
  if(drawer||door){
    const group=document.createElement('optgroup');
    group.label=t('Compare two starts','对照两次开局');
    const focus=door?[layout.options[0],layout.options[20]]:[layout.options[94],layout.options[95]];
    group.append(...focus);layout.prepend(group);layout.value=String(seed);
  }
  panel.querySelector('.blurb').textContent=t(...notes[task]);
  const switchable=['mw-push','mw-pick-place','mw-peg-insert-side'].includes(task);
  const badge=node('div','mw-badge'),phase=node('strong',''),width=node('span','');
  badge.append(phase,width);
  const jump=node('button','mw-jump',switchable?t('Find switch','定位切换'):t('First contact','首次接触'));
  jump.type='button';
  jump.title=switchable?t('Run to the first width-based change of aim','从开局运行到第一次依开度改变瞄准点'):
    t('Stop at the first decision boundary with gripper contact, or at the end','停在首个测得夹爪接触的决策步，或本局结束');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  const output=meter(t,task);
  const labels={
    reset:['Ready','就绪'],o:['Observe','读取观测'],grip:['Finger test','判断手指'],
    action:['Return','程序返回'],clip:['Clip','裁剪'],target:['Move target','移动指令点'],fingers:['Finger command','手指指令'],
    physics:['Step physics','物理步进'],sense:['New frame','新观测']
  };
  return {liveSource:true,mount(){panel.querySelector('.viewport').append(badge,jump,output.box)},hide(){},
    paint(frame){
      const s=frame.sawyer;
      badge.dataset.operation=s.key;badge.dataset.step=s.clock;
      badge.dataset.touch=s.touched.map(x=>x.body).join(' ');
      badge.dataset.geoms=s.touched.map(x=>x.i).join(' ');
      const base=s.touched.some(x=>x.body==='right_hand');
      mark(s.path,s.at);
      if(frame.reset||frame.checkpoint)jump.disabled=false;
      jump.hidden=task==='mw-reach'||s.done||s.found;
      badge.classList.toggle('passed',s.reached);
      badge.classList.toggle('missed',s.done&&!s.reached);
      const state=s.done?(s.reached?t('Pass','达标'):t('Timeout','超时')):
        s.key==='physics'&&base?t('Base contact','夹爪底座接触'):
        s.key==='physics'&&s.contact?t('Gripper contact','夹爪接触'):
        labels[s.key]?t(...labels[s.key]):
        s.phase==='goal'?t('Aim at goal','瞄准目标'):
        s.phase==='object'?t('Aim at object','瞄准物体'):
        s.contact?t('Contact','接触中'):
        s.key==='success'?t('Moving','移动中'):t('Compute','计算中');
      phase.textContent=state;
      width.textContent=s.done&&s.firstContact<0&&task!=='mw-reach'?
        t('No sampled contact','未采到接触'):t('Opening ','开度 ')+(s.opening*100).toFixed(1)+' mm';
      output.paint(s);
    }
  };
}
