const notes={
  'rs-Lift':['The positive finger joint controls descent. Step to the first two-pad contact, then watch the orange cube’s centre rise above 840 mm.',
    '正侧手指的位置控制升降。可定位两侧指垫首次同时接触的时刻，再看橙色方块中心能否超过 840 毫米。'],
  'rs-PickPlaceCan':['Above 960 mm the program aims at (150, 350) mm. A different test opens the fingers. Watch the can enter the green compartment and separate from the hand.',
    '罐子中心高于 960 毫米后改瞄准 (150, 350) 毫米。另一项判断让手指松开。看罐子能否进入绿色格子并离开夹爪。'],
  'rs-Stack':['Grip orange A, rise above 880 mm and switch to B. The judge checks height, contact and release on one decision. It does not require a stable stack.',
    '夹住橙色 A，升高到 880 毫米以上后改瞄准 B。判定只在当步检查高度、接触和松手，不要求叠好后持续稳定。'],
  'rs-NutAssemblySquare':['Watch the 970 mm switch between the handle and the square post. Compare #300000 with #300097. The program uses one cached pose and two different yaw rules.',
    '观察 970 毫米处从把手到方柱的切换。可对比 300000 和 300097。程序会用上一次缓存的位姿，还会切换两套转角规则。']
};
const node=(tag,cls,text='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
};
const button=(cls,text)=>{
  const el=node('button',cls,text);el.type='button';return el;
};
// Tiny nonzero values matter. In particular, any nonzero G moves a finger
// target until it clips, even when a two-decimal readout would show zero.
const round=(x,n=5)=>{
  const v=Number(x.toFixed(n));
  return v===0&&x!==0?x.toExponential(2):String(v);
};
const mm=x=>(1000*x).toFixed(2)+' mm';
const nums=(xs,n=5)=>xs?Array.from(xs,v=>typeof v==='boolean'?v?'True':'False':round(v,n)).join('  '):'—';
const xyz=xs=>xs?Array.from(xs,v=>round(v*1000,2)).join('  ')+' mm':'—';
const labels=['X','Y','Z','Rx','Ry','Rz','G'];

function output(t){
  const box=node('div','rs-output'),heading=node('strong',''),reading=node('div','rs-live'),
    bars=node('div','rs-bars');
  const cells=labels.map(label=>{
    const cell=node('div',''),name=node('span','',label),val=node('b',''),rail=node('i',''),bar=node('i','');
    rail.append(bar);cell.append(name,val,rail);bars.append(cell);return {val,bar};
  });
  box.append(heading,reading,bars);
  const lift=t('Finger joint span','双指关节差');
  function paint(s,source){
    const arr=s.action||s.raw;
    bars.hidden=!arr;reading.hidden=!!arr;
    if(!arr){
      const expr=s.at&&source.slice(...s.at.span);
      heading.textContent=expr&&expr.length<=25?expr:s.at?t('Python result','Python 计算值'):
        s.key==='flat'?t('Grip site xyz','夹持点 xyz'):lift;
      reading.textContent=s.active?nums(s.active,4):s.key==='flat'?xyz(s.input.slice(0,3)):mm(s.opening);
      return;
    }
    const moving=s.history.length;
    const label=s.action?t('Clipped action','限幅动作'):t('Raw action','原始动作');
    heading.textContent=moving?label+' · '+moving+'/25':label;
    for(const [i,{val,bar}] of cells.entries()){
      const x=arr[i],width=50*Math.min(1,Math.abs(x));
      val.textContent=x!==0&&Number(x.toFixed(2))===0?(x<0?'<0':'>0'):round(x,2);
      val.title=String(x);
      bar.style.width=width+'%';bar.style.left=(x<0?50-width:50)+'%';
      bar.dataset.side=x<0?'-':'+';
      val.classList.toggle('cut',s.raw[i]!==x);
    }
  }
  return {box,paint};
}

function inspector({panel,options,t,reload}){
  const {task,servo}=options;
  const lift=task==='rs-Lift',stack=task==='rs-Stack',can=task==='rs-PickPlaceCan';
  const b=panel.querySelector('.bench'),sheet=node('section','rs-sheet');
  sheet.hidden=true;sheet.setAttribute('aria-label',t('Live Panda signals','Panda 实时信号'));
  const toggle=button('rs-inspect',t('Signals','信号')),close=button('rs-close','×');
  toggle.setAttribute('aria-expanded','false');close.setAttribute('aria-label',t('Close','关闭'));
  const top=node('div','rs-sheet-head'),title=node('strong',''),tabs=node('div','rs-tabs'),
    rows=node('div','rs-rows'),hint=node('p',''),more=button('rs-servo','');
  top.append(title,close);sheet.append(top,tabs,rows,hint,more);
  more.textContent=servo?t('Restart with compact servo trace','合并伺服调用并重启本局'):
    t('Restart with all 25 servo steps','展开 25 个伺服步并重启本局');
  more.onclick=()=>{
    const url=new URL(location.href);
    if(servo)url.searchParams.delete('servo');else url.searchParams.set('servo','1');
    url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  };
  let tab=0,last;
  const choose=[t('Input','输入'),t('Commands','指令'),t('Joints','关节'),t('Judge','判定')].map((name,i)=>{
    const el=button('',name);tabs.append(el);
    el.onclick=()=>{tab=i;draw();sheet.scrollTop=0};return el;
  });
  const flag=x=>x?t('yes','是'):t('no','否');
  function draw(){
    if(!last||sheet.hidden)return;
    const {panda:s,time}=last;
    title.textContent='Panda · '+time+' · '+t('step ','步 ')+(s.clock+(s.key!=='reset'&&s.key!=='success'?1:0));
    choose.forEach((el,i)=>el.setAttribute('aria-pressed',String(tab===i)));
    const list=[];
    const line=(label,value,indices)=>list.push([label,value,indices]);
    if(tab===0){
      const o=s.input;
      const part=(i,j,label)=>{
        const active=s.reads.some(([a,b])=>a<j&&b>i);
        line('o['+i+':'+j+']  '+label,nums(o.slice(i,j),6),active?[i,j]:null);
      };
      part(0,3,t('Grip site · m','夹持点 · 米'));
      part(3,7,t('Wrist · xyzw','手腕 · xyzw'));
      part(7,9,t('Fingers · m','手指 · 米'));
      if(lift||stack){
        part(9,12,t('Cube A · m','方块 A · 米'));
        part(12,16,t('Cube A · xyzw','方块 A · xyzw'));
        if(stack){
          part(16,19,t('Cube B · m','方块 B · 米'));part(19,23,t('Cube B · xyzw','方块 B · xyzw'));
          part(23,26,'B − A · m');part(26,29,t('A − grip · m','A − 夹持点 · 米'));
          part(29,32,t('B − grip · m','B − 夹持点 · 米'));
        }else part(16,19,t('A − grip · m','A − 夹持点 · 米'));
      }else{
        part(9,12,t('Cached object in grip frame · m','缓存物体在夹爪系下的位置 · 米'));
        part(12,16,t('Relative · xyzw','相对姿态 · xyzw'));
        part(16,19,t('Object · m','物体 · 米'));part(19,23,t('Object · xyzw','物体 · xyzw'));
      }
      if(s.next){
        const i=lift||stack?9:16;
        line(t('Next grip site','下次夹持点'),xyz(s.next.slice(0,3)));
        line(t('Next centre · blue','最新中心 · 蓝点'),xyz(s.next.slice(i,i+3)));
      }
      hint.textContent=t('Highlighted numbers were read since the previous Python stop. Blue tracks the most recent object reading. Body sensors precede the last 2 ms of integration. Finger joints include it.',
        '高亮数字是 Python 自上个停点后实际读到的输入。蓝点跟随最新物体读数。刚体传感值取自最后一次 2 毫秒积分前，手指关节值已包含这一步。');
    }else if(tab===1){
      line(t('Python return','Python 返回值'),nums(s.raw));
      line(t('Clipped to [−1, 1]','限幅至 [−1, 1]'),nums(s.action));
      if(s.action){
        line('Δxyz',xyz(s.action.slice(0,3).map(x=>x*.05)));
        line(t('Rotation vector · rad','旋转向量 · 弧度'),nums(s.action.slice(3,6).map(x=>x*.5)));
      }
      line(t('Grip target · gold','夹持目标 · 金色'),xyz(s.goal));
      line(t('Finger targets','手指目标'),xyz(s.finger));
      line(t('Finger positions','手指位置'),xyz(s.q));
      line(t('Finger joint span','双指关节差'),mm(s.opening));
      hint.textContent=t('One pose goal every 50 ms. G uses only its sign. Positive closes by 4 mm per finger until it reaches the limit. The controller recomputes joint torques every 2 ms.',
        '每 50 毫秒设一次位姿目标。G 只取符号，正值让每指合拢 4 毫米，到边界即停。控制器每 2 毫秒重算关节力矩。');
    }else if(tab===2){
      line(t('Integrated angle · rad','已积分角度 · 弧度'),nums(s.angles));
      line(t('Velocity and gravity bias · N·m','速度和重力偏置 · N·m'),nums(s.bias));
      line(t('Null space · N·m','零空间力矩 · N·m'),nums(s.posture));
      line(t('Total before clipping · N·m','限幅前合力矩 · N·m'),nums(s.torque));
      line(t('Sent to MuJoCo · N·m','送入 MuJoCo · N·m'),nums(s.ctrl?.slice(0,7)));
      line(t('Peak |torque| this decision · N·m','本决策内力矩绝对值峰值 · N·m'),nums(s.peaks));
      line(t('Torque updates / integrations','重算力矩 / 完成积分'),s.history.length+' / '+s.sub);
      hint.textContent=t('Each row runs from joint 1 to 7. The OSC controller uses pose error, Jacobians and the mass matrix. Each torque is limited to the actuator’s control range.',
        '每行由关节 1 排到 7。OSC 控制器利用位姿误差、雅可比与质量矩阵求力矩，再按每个执行器的控制范围限幅。');
    }else{
      line(t('Centre xyz','中心坐标'),xyz(s.point));
      line(t('Two pads touching','两侧指垫接触'),s.touch.which.map(flag).join(' · '));
      const r=s.reading;
      if(lift)line(t('Pass above','严格高于'),'840 mm');
      if(stack){
        line(t('B centre xyz','B 中心坐标'),xyz(s.target));
        line(t('A ↔ B contact','A 与 B 接触'),flag(s.touch.stacked));
      }
      if(r&&!lift&&!stack){
        line(t('Inside target','进入目标'),flag(r.inside));
        line(t('Distance from grip','夹持点距离'),mm(r.distance));
        line('1 − tanh(10d) < .6',round(r.reach,7)+' · '+flag(r.reach<.6));
      }
      line(t('First bilateral pad contact','首次双侧指垫接触'),s.firstGrip||'—');
      if(!lift){
        line(t('First goal switch','首次瞄准目标'),s.firstHigh||'—');
        line(t('First release test true','首次满足松手条件'),s.firstRelease||'—');
      }
      line(t('Completed decisions','完成决策数'),s.clock+' / 500');
      line(t('Result','结果'),s.done?(s.reached?t('Pass','成功'):t('Time limit','超时')):t('Pending','待判定'));
      hint.textContent=lift?t('Only height counts. The green patch shows the height threshold below or above the current centre. Grasp is sampled at decision boundaries.',
        '仅考查高度。绿色方片随物体水平移动，表示高度阈值。双侧接触记录于每次决策结束时。'):
        stack?t('Pass when A is above 840 mm, touches B and is no longer touching both pads together. The small guide marks B. No dwell time is required.',
        'A 高于 840 毫米，碰到 B，且不再同时碰到两指垫就通过。小框标出 B 的位置。判定不要求保持时长。'):
        can?t('The centre must satisfy 100 < x < 295, 280 < y < 525 and 800 < z < 900, in mm. The green rim marks the top. The grip must also clear the object.',
        '中心坐标须严格位于 x 100–295、y 280–525、z 800–900 毫米内。绿色边框为上边界。还需让夹持点远离物体。'):
        t('Each horizontal error must be below 30 mm and z below 870 mm. Green shows the upper boundary. The grip must clear the nut. The judge does not test alignment.',
        '水平两轴误差各小于 30 毫米，z 低于 870 毫米。绿色框显示上边界。夹持点须离开螺母，判定不另查角度。');
    }
    for(const [i,[name,value,indices]] of list.entries()){
      if(!rows.children[i]){
        const cell=node('div','');cell.append(node('span',''),node('b',''));rows.append(cell);
      }
      const cell=rows.children[i];cell.firstChild.textContent=name;
      if(!indices)cell.lastChild.textContent=value;
      else{
        const [lo,hi]=indices;
        cell.lastChild.replaceChildren();
        for(let j=lo;j<hi;j++){
          if(j!==lo)cell.lastChild.append('  ');
          const chosen=s.reads.some(([a,b])=>a<=j&&j<b);
          const part=node('span',chosen?'rs-use':'',round(s.input[j],6));
          if(chosen)part.dataset.index=j;
          cell.lastChild.append(part);
        }
      }
    }
    while(rows.children.length>list.length)rows.lastChild.remove();
  }
  function show(on){
    sheet.hidden=!on;toggle.setAttribute('aria-expanded',String(on));
    b.classList.toggle('rs-inspecting',on);draw();
    (on?close:toggle).focus({preventScroll:true});
  }
  toggle.onclick=()=>show(true);close.onclick=()=>show(false);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();show(false)}};
  return {sheet,toggle,paint(frame){last=frame;draw()}};
}

export function pandaControls(ctx,pick,mark){
  const {panel,t,options,send}=ctx,{task,seed}=options,lift=task==='rs-Lift';
  if(!document.getElementById('rs-golf-style')){
    const css=node('link','');css.id='rs-golf-style';css.rel='stylesheet';
    css.href=new URL('./style.css',import.meta.url);document.head.append(css);
  }
  const bench=panel.querySelector('.bench');bench.classList.add('rs-golf');
  const choices=Array.from({length:500},(_,i)=>[300000+i,'#'+(300000+i)]);
  const menu=pick('layout',t('Held-out seed','测试种子'),choices,seed);
  if(task==='rs-NutAssemblySquare'){
    const group=document.createElement('optgroup');group.label=t('Compare starts','对照开局');
    group.append(menu.options[0],menu.options[97],menu.options[98],menu.options[99]);menu.prepend(group);menu.value=String(seed);
  }
  panel.querySelector('.blurb').textContent=t(...notes[task]);
  const badge=node('div','rs-badge'),status=node('strong',''),gap=node('span','');
  badge.append(status,gap);
  const jump=button('rs-jump',lift?t('First grip','定位夹住'):t('Find switch','定位切换'));
  jump.title=lift?t('First decision with contact on both finger pads','首次两侧指垫同时接触的决策步'):
    t('Run to the first true height test, or to the end','运行到高度条件首次成立，或本局结束');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  const monitor=output(t),read=inspector(ctx);
  const tools=node('div','rs-tools');tools.append(read.toggle,jump);
  let source='';
  return {liveSource:true,mount(){
    panel.querySelector('.viewport').append(badge,tools,monitor.box,read.sheet);
  },hide(){},paint(frame){
    const s=frame.panda;
    if(frame.raw)source=frame.raw;
    mark(s.at?s.path:[],s.at);
    if(frame.reset||frame.checkpoint)jump.disabled=false;
    jump.hidden=s.done||s.found;
    badge.dataset.operation=s.key;badge.dataset.reads=JSON.stringify(s.reads);badge.dataset.step=s.clock;badge.dataset.sub=s.sub;
    badge.dataset.grasp=+s.touch.grasp;badge.dataset.phase=s.phase;
    badge.classList.toggle('won',s.reached);badge.classList.toggle('lost',s.done&&!s.reached);
    status.textContent=s.done?s.reached?t('Pass','达标'):t('Time limit','超时'):
      s.key==='reset'?t('Ready','就绪'):
      s.measured.high?.[0]?t('Aim at goal','瞄准目标'):
      s.touch.grasp?t('Pad contact','双侧接触'):
      s.measured.high?t('Aim at object','瞄准物体'):s.at?t('Compute','计算中'):t('Panda','Panda');
    gap.textContent=t('q₁ − q₂   ','指位差 ')+mm(s.opening);
    monitor.paint(s,source);read.paint(frame);
  }};
}
