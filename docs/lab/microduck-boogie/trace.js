import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';

export const project='https://github.com/Optimax14/heuristic-duck/blob/0559297c9b6017750df6134665d70e9fe6cfd5f9/';
const fixed=v=>v.toFixed(3);
const signed=v=>(v>0?'+':'')+fixed(v);
const radians=v=>signed(v)+' rad';
const pair=(l,r)=>fixed(l)+'  '+fixed(r);
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const peak=a=>Math.max(...a.map(Math.abs));
export const extract=source=>[...source.matchAll(/b"([^"]+)"/g)].map(m=>m[1]);

function lines(t,source){
  const [table,order]=extract(source),f='dance › f',act='dance › Duck.act';
  const same=(s,fmt,note)=>[s,f,'boogie.py',1,fmt,note];
  const servo=(s,name,fmt,note)=>[s,act+' › '+name,'sim.py',68,fmt,note];
  return {
    sense:['o = duck.sense()','dance › Duck.sense','sim.py',64,(i,o)=>'i = '+i+' · '+fixed(o[3]),
      t('At 50 Hz the simulator samples 61 numbers. This policy uses just three of them. The gyroscope reports roll and pitch rates in o[0] and o[1]. The forward component of the gravity direction is o[3].',
        '每秒采集 50 次观测，每次 61 个数。策略仅读取三项。o[0]、o[1] 分别为陀螺仪的横滚、俯仰角速度，o[3] 是重力方向在机身前向轴上的分量。')],
    blind:['if blind: o[:6] = [0.] * 6','dance','run.py',18,()=>t('IMU off','关闭 IMU'),
      t('With balance off, the original evaluation zeroes the first six values after reading the sensors. Gravity still acts on the robot. The same seed keeps the conditions of the normal run.',
        '关闭平衡反馈时，原评测程序在采样后将前六项清零。仿真仍受重力作用。同一种子保持与正常模式相同的环境条件。')],
    symbol:same('b = b"'+order+'"[i//12%32]',v=>String.fromCharCode(v)+' · '+v,
      t('Each symbol lasts 12 control ticks, or 0.24 s. i starts at zero. All 32 symbols repeat three times in 23.04 s. The green tile marks the byte being read.',
        '从第 0 步开始，每个符号持续 12 个控制步，即 0.24 秒。32 个符号循环三遍合计 23.04 秒。绿色格子标出当前读取的字节。')),
    column:same('p = b % 5',p=>'p = '+p,
      t('The byte value modulo five picks a column. Different symbols can point to the same leg pose. Columns are numbered 0 through 4.',
        '字节值对 5 取余得到 0 到 4 号列。不同符号也可以选中同一组腿部姿势。')),
    bytes:same('u = b"'+table+'"[p::5]',bytes=>String.fromCharCode(...bytes),
      t('The first string in the original program stores five sets of ten leg angles. Read every fifth byte from p. The ten orange tiles are the selected column.',
        '原程序的第一串字节存储 5 组姿势，每组 10 个腿部角度。从 p 开始每隔 5 个字节取一个，橙色标出选中的 10 个字节。')),
    pose:same('v = [b/25 - 3 for b in u]',v=>'v[0] '+radians(v[0]),
      t('Each byte becomes a joint offset in radians. The first five offsets move the left leg, the last five move the right. The reference pose is added later.',
        '每个字节解码为一个弧度偏移量。前 5 个控制左腿，后 5 个控制右腿。参考姿势在稍后叠加。')),
    ankle:same('a = 2.4*o[3] + .39*o[1]',radians,
      t('Tilt and pitch rate set an ankle correction. Watch a change from one tick to the next even when the pose byte stays the same.',
        '倾斜程度和俯仰角速度决定脚踝修正值。即使姿势字节没变，a 也会随每次观测改变。')),
    hip:same('s = .2*o[0]',radians,
      t('The hip correction follows roll rate. Disable balance to test the same 32-beat sequence with both corrections held at zero.',
        '髋部修正量取决于横滚角速度。关闭平衡后，两项修正都为零，可以测试同一段 32 拍的动作表。')),
    hipL:same('v[1] += s',v=>radians(v[1]),t('Shift left hip roll by s.','左髋的横滚角偏移加上 s。')),
    hipR:same('v[6] += s',v=>radians(v[6]),t('Apply the same correction to the right hip before inserting the four neck and head values.','在插入四个头颈数值前，右髋加上同样的修正。')),
    ankleL:same('v[4] += a',v=>radians(v[4]),t('Add a to the left ankle.','左踝偏移加上 a。')),
    ankleR:same('v[9] -= a',v=>radians(v[9]),t('The right ankle turns on the mirrored axis. Subtract a on this side.','右踝的轴向对称，因此减去 a。')),
    head:same('v[5:5] = .04,-.3,0,.6*(1j**(i/12)).imag',v=>radians(v[8]),
      t('Insert four offsets between the legs. Head roll follows a sine wave with amplitude 0.6 rad and period four beats. The ten leg offsets and four head and neck offsets now form one action.',
        '在两腿之间插入四个偏移。头部横滚是振幅 0.6 弧度、周期 4 拍的正弦波。10 个腿部和 4 个头颈偏移组成一次动作。')),
    command:same('return v',v=>v.length+t(' offsets',' 个偏移'),
      t('The function returns 14 offsets. The two ankles are now v[4] and v[13].','函数返回 14 个角度偏移量。左右脚踝现在位于 v[4] 和 v[13]。')),
    target:['command = self.targets(HOME + self.last)',act+' › Duck.targets','sim.py',67,(_,q)=>pair(q[4],q[14]),
      t('Duck.act limits the offsets to ±4 radians and adds the home angles. Duck.targets maps the result to 15 actuators. The mouth command stays at zero. The two values here are the ankle targets in radians.',
        'Duck.act 将偏移量截在 ±4 弧度内，再加上基准角。Duck.targets 映射到 15 个驱动器，嘴部指令为零。这里显示两侧脚踝的目标角，单位为弧度。')],
    delay:servo('self.delay.apply(self.servo)','BamCommandDelay.apply',(k,lag)=>k+'/4 · '+(lag*5)+' ms',
      t('At every physics step a seeded draw selects a command from 3 to 6 steps ago. A new target reaches the simulated servos after 15 to 30 ms.',
        '每个物理步按种子随机读取前 3 到 6 步的指令。舵机接收的指令会滞后 15 到 30 毫秒。')),
    torque:servo('self.servo.update()','MujocoController.update',(k,ctrl)=>k+'/4 · '+fixed(peak(ctrl))+' N·m',
      t('BAM models battery sag, motor current and friction. This value is the largest absolute torque command before MuJoCo enforces the actuator limits.',
        'BAM 模拟电池压降、电机电流和摩擦。这里显示 MuJoCo 施加驱动器限幅前的最大力矩指令绝对值。')),
    step:servo('mujoco.mj_step(self.M, self.d)','mujoco.mj_step',(k,time)=>k+'/4 · '+fixed(time)+' s',
      t('Each 20 ms action covers four 5 ms physics steps. Inspect a specific call to view the transforms stored by MuJoCo at that point.',
        '每次 20 毫秒控制包含四个 5 毫秒物理步。在调用列表选择某次执行即可查看当时 MuJoCo 保存的机身和关节姿态。')),
    fall:['return up < .6 or z < .05','dance › Duck.fallen','sim.py',71,(up,z,fall)=>(fall?t('Fell · ','跌倒 · '):'')+fixed(up)+' · '+fixed(z)+' m',
      t('up is the world vertical component of the torso’s local up axis. z is base height in metres. Crossing either limit ends the trial. The score only measures survival. It does not grade the choreography.',
        'up 是躯干竖直轴在世界竖直方向的分量，z 是底座高度，单位为米。任一数值低于阈值则试验结束。判分仅检查是否站稳，不评价舞姿。')]
  };
}

function reveal(row,scroll){
  if(!row?.offsetHeight)return;
  const s=scroll.getBoundingClientRect(),r=row.getBoundingClientRect();
  if(r.top<s.top||r.bottom>s.bottom)scroll.scrollTop+=r.top-s.top-s.height*.35;
}

function render(source,code,pretty){
  const groups=[];
  let offset=0;
  for(const literal of source.matchAll(/b"([^"]+)"/g)){
    const at=literal.index+2;
    code.append(pretty(source.slice(offset,at-2)),document.createTextNode('b"'));
    const body=tag(code,'span','db-packed');
    const cells=[...literal[1]].map(ch=>tag(body,'span','',ch));
    groups.push(cells);
    code.append(document.createTextNode('"'));
    offset=at+cells.length+1;
  }
  code.append(pretty(source.slice(offset)));
  return (beat,col)=>{
    for(const cells of groups)cells.forEach((cell,i)=>{
      const active=cells.length===50?i%5===col:i===beat;
      const slot=active?(cells.length===50?'pose':'order'):'';
      if(cell.className!==slot)cell.className=slot;
    });
  };
}

export function editor({panel,tr:t,signal,pretty},files,pause,inspect){
  const $=s=>panel.querySelector(s),bench=$('.bench');
  const views=['.listing','.rv-guide','.rv-raw'].map($),[listing,guide]=views;
  const scroll=$('.scrollcode'),label=$('.watch span'),value=$('.watch output'),back=$('.rv-location');
  const tabs=[...panel.querySelectorAll('[data-version]')];
  const chooser=$('.rv-rawbar select'),link=$('.rv-rawbar a'),pre=$('.rv-raw pre');
  const defs=lines(t,files['boogie.py']),keys=Object.keys(defs),rows=[],sections=[],values=[],lights=[];
  const calls=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('Each visit records a value from this control tick. One Python decision drives four MuJoCo steps. Select a visit to see the pose when it ran.',
      '各行记录本次控制的实际数值。一次 Python 决策对应四个 MuJoCo 物理步。点选调用查看当时的姿态。')});
  $('.exec-button').addEventListener('click',pause,{signal});
  let packet,mode='trace',rawLight;
  for(const file of ['boogie.py','sim.py','run.py'])chooser.add(new Option(file,file));
  function read(file,line){
    chooser.value=file;
    rawLight=null;
    const f=document.createDocumentFragment();
    files[file].trimEnd().split('\n').forEach((s,i)=>{
      const r=tag(f,'span','rv-srcrow');
      tag(r,'i','',String(i+1));
      const code=tag(r,'code');
      if(file==='boogie.py')rawLight=render(s,code,pretty);
      else code.textContent=s;
      if(i+1===line)r.classList.add('rv-hot');
    });
    pre.replaceChildren(f);
    scroll.scrollTop=0;
    link.href=project+file+(line?'#L'+line:'');
    label.textContent=file;
    value.textContent=new TextEncoder().encode(files[file]).length+' B';
    rawLight?.(packet.beat,packet.col);
    if(line)reveal(pre.children[line-1],scroll);
  }
  chooser.onchange=()=>read(chooser.value);
  function show(next,line=packet?.line??-1,follow=false){
    if(next!=='trace')pause();
    calls.close();
    mode=next;bench.dataset.mode=mode;
    tabs.forEach((btn,i)=>{
      const active=btn.dataset.version===next;
      btn.setAttribute('aria-pressed',String(active));
      views[i].hidden=!active;
    });
    if(packet)calls.paint(packet,mode==='trace',rows,packet.line);
    scroll.scrollTop=0;
    back.textContent=mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行');
    if(mode==='raw'){
      if(follow&&line>=0){
        const [,,file,n]=defs[keys[line]];
        read(file,n);
      }else read('boogie.py');
    }else if(mode==='guide'){
      sections.forEach((r,i)=>r.classList.toggle('rv-hot',i===line));
      label.textContent=line<0?t('Inputs','输入'):'L'+(line+1);
      value.textContent=packet?.values[line]||'—';
      if(follow&&line>=0)reveal(sections[line],scroll);
    }else if(packet)paint();
  }
  back.onclick=()=>show(mode==='trace'?'guide':'trace',packet?.line,true);
  tabs.forEach(btn=>btn.onclick=()=>show(btn.dataset.version));
  const lead=tag(guide,'section');
  tag(lead,'h4','',t('Can a dance repeat while the robot corrects its balance?','重复跳同一支舞时，机器人如何保持平衡？'));
  tag(lead,'p','',t('The beat picks a leg pose. Three sensor readings adjust it before the command reaches the servos. Switch off balance on the same seed to see what the pose sequence can do alone.',
    '节拍选择腿部姿势。策略使用三个传感器读数微调姿势，再把指令送往舵机。保留种子并关闭平衡反馈，可以看出单靠动作表能站多久。'));
  tag(lead,'p','',t('Live trace expands the one-line Python function into its executed expressions. The floor shows the same program. Green marks the rhythm byte. Orange marks the ten pose bytes. At 0.01× you can follow every operation in order.',
    '逐行执行把一行 Python 函数拆解为实际求值的表达式。地板上是同一个程序，绿色标出当前节拍字节，橙色标出十个姿势字节。选 0.01× 可按顺序跟踪每一次求值。'));
  tag(lead,'p','',t('Normal and hard vary the battery, mass, center of mass, friction, sensor errors and control delay. Hard doubles the scale of most variations. Odd seeds use a joint model with mechanical play. Simulation only. Some targets exceed the joint limits.',
    '正常和高扰动模式随机化电压、质量、重心、摩擦、传感器误差和控制延迟。高扰动把多数变化幅度扩大一倍。奇数种子使用带机械间隙的关节模型。部分目标超出限位，仅限仿真。'));
  keys.forEach((key,i)=>{
    const [code,owner,file,n,,note]=defs[key];
    const row=tag(listing,'div','rv-row');
    row.dataset.event=key;
    rows.push(row);
    const button=tag(row,'button','statement');
    tag(button,'b','',String(i+1));
    const mid=tag(button,'span','rv-statement'),src=tag(mid,'code');
    if(key==='symbol'||key==='bytes')lights.push(render(code,src,pretty));
    else src.append(pretty(code));
    values.push(tag(button,'output'));
    button.title=owner+' · '+file+' L'+n+'\n'+code;
    button.onclick=()=>show('guide',i,true);
    const sec=tag(guide,'section');
    sections.push(sec);
    tag(sec,'h4','','L'+(i+1)+' · '+owner);
    tag(sec,'code').append(pretty(code));
    tag(sec,'p','',note);
    tag(sec,'button','',file+' L'+n).onclick=()=>show('raw',i,true);
    tag(sec,'button','',t('Back to trace','回到执行')).onclick=()=>show('trace');
  });
  function paint(){
    const {line,beat,col}=packet;
    calls.paint(packet,mode==='trace',rows,line);
    if(mode!=='trace')return;
    for(let i=0;i<rows.length;i++){
      rows[i].classList.toggle('on',i===line);
      text(values[i],packet.values[i]||'');
    }
    for(const f of lights)f(beat,col);
    text(label,line<0?t('Input','输入'):'L'+(line+1));
    text(value,line<0?'o[0], o[1], o[3], i':packet.values[line]);
    bench.dataset.op=keys[line]||'ready';
    if(!calls.expanded&&line>=0)reveal(rows[line],scroll);
    if(line<0)scroll.scrollTop=0;
  }
  function draw(state,cursor){
    const seq=state.tick,visited=[],values=[],events={};
    const visits=cursor<0?state.visits:state.visits.slice(0,cursor+1);
    const ops=visits.map(([op,pose,...args])=>{
      const [,owner,,,fmt]=defs[op],line=keys.indexOf(op),value=fmt(...args);
      events[op]=args;
      visited[line]=seq;values[line]=value;
      return {line,owner,value};
    });
    const line=ops.at(-1)?.line??-1;
    const beat=events.symbol?Math.floor((seq-1)/12)%32:-1;
    const col=events.bytes?events.column[0]:-1;
    const label='i = '+(seq-1),complete=visits.length===state.visits.length;
    packet={line,trace:{seq,ops,visited,label,complete},values,beat,col};
    paint();
    return {events,beat,col,pose:state.poses[visits.at(-1)?.[1]??0]};
  }
  const observer=new ResizeObserver(()=>{
    if(packet&&mode==='trace'&&!calls.expanded)reveal(rows[packet.line],scroll);
  });
  observer.observe(scroll);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  show('trace');
  draw({tick:0,visits:[],poses:[]},-1);
  return {draw,live(){if(mode!=='trace'||calls.expanded)show('trace')}};
}
