import {tracePanel} from '../trace-panel.js?v=survey4';
import {tree} from './assets.js';
import {operations,draft,stops} from './visits.js';
import {C,PY,fmt,profile,stepCount,stageLabel,txt} from './trial.js';

const base=s=>s.slice(s.lastIndexOf('/')+1);
const fileOf=s=>s==='tools/trig.c'?
  'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/microduck-zero/firmware.py#L59-L66':
  s.startsWith('tools/')?
  'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/microduck-zero/'+base(s):
  tree+s;
const node=(parent,name,cls,text)=>{
  const el=document.createElement(name);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  parent.append(el);return el;
};

function notes(t,op){
  const {file,sourceLine:n,action}=op;
  if(action==='native')return t('MuJoCo advances 5 ms. The same control target stays in force for all four solves in a tick.',
    'MuJoCo 将物理时间推进 5 毫秒。每拍中的四次积分共用同一组目标角。');
  if(file===C){
    if(n<=46)return t('Bound a scalar between lo and hi.','把标量限制到 lo 与 hi 之间。');
    if(n<=54)return t('Check each incoming number or computed angle for NaN and infinity.','逐项检查输入或计算出的角度是否是有限值。');
    if(n<67)return t('Save the home angles and clear the timer, heading filter and brake flag.','保存初始关节角，清零时钟、航向滤波器和刹车标志。');
    if(n<76)return t('Use the gravity vector to estimate lean. Steering responds to filtered yaw and sideways displacement. A commanded turn sets its own steering value.',
      '重力方向给出躯干倾斜程度。直行时根据滤波航向和横向偏移修正方向，转弯时使用固定转向量。');
    if(n<83)return t('The clock sets a phase. Sine and cosine shift the two legs half a stride apart. The squat uses a separate ramp.',
      '时钟决定步态相位。正弦和余弦使左右腿交替迈步，深蹲则有单独的起落过程。');
    if(n<94)return t('Build up support, shorten the stride near 2 m and keep alternating the legs while slowing down.',
      '先建立支撑，接近 2 米时缩短步幅，减速时仍让两腿交替支撑。');
    if(n<99)return t('Both legs get a shared spring term at twice the stepping frequency. The loop resets all targets to the home pose.',
      '两腿共享一个两倍步频的弹性项。循环先把 14 个目标角写回初始姿态。');
    if(n<123)return t('Compute each side separately. Bend flexes the knee. Sweep splits between the hip and ankle. The two sides have mirrored axes.',
      '每条腿分别计算折膝量 bend 和摆腿量 sweep。后者分到髋与踝，两侧旋转轴镜像。');
    if(n<128)return t('For each joint, add its trim and a gain times the error between the desired and measured angle. Balance corrections follow.',
      '每个关节的目标加上校准偏置和角度误差的反馈项。随后还会叠加平衡修正。');
    if(n<145)return t('Counter trunk pitch and pitch rate at the ankles and hips. A separate catch activates only above a configured lean threshold.',
      '脚踝和髋关节修正俯仰及角速度。只有设定了前倾阈值且超过阈值时才触发额外补偿。');
    if(n<163)return t('Select a gait and check the input packet. Sprint takes its constants from zero_sprint_gait. Search rounds supply their own table.',
      '选择步态并检查观测向量。冲刺使用 zero_sprint_gait，历史轮次直接传入各自参数表。');
    if(n<171)return t('Update the smoothed heading using the previous interval. At 50 Hz the new yaw contributes 8%.',
      '按上一时间间隔更新平滑后的航向角。50 Hz 时新测量值占 8%。');
    if(n<176)return t('Latch the first crossing time. Walking starts braking at x ≥ 2 m. Turning checks filtered yaw against 1.42 rad.',
      '首次到达阈值时记下刹车时间。直行检查 x 是否达到 2 米，转弯检查滤波航向是否达到 1.42 弧度。');
    if(n<184)return t('Ramp movement up after the first second and fade it after braking. Call control to write the 14 joint targets.',
      '一秒后逐渐增大步幅，刹车后逐渐减小。调用 control，写入 14 个关节目标。');
    return t('Commit the controller state and output. Two seconds after braking it asks the simulation to finish.',
      '写回控制器状态和输出。刹车两秒后请求仿真结束。');
  }
  if(file.endsWith('policy.py'))return t('The Python adapter copies 14 joint angles, gyro, projected gravity, x, y and yaw into the C input. Joint velocities are unused by Zero.',
    'Python 适配器将 14 个关节角、陀螺仪、重力投影、x、y 和航向传给 C。Zero 不使用关节速度。');
  if(file.endsWith('experiments.py'))return t('Compute the author’s score from the full trajectory. A crossing can still fail if the robot tips over or cannot settle.',
    '原作者的评分函数检查整条轨迹。过线后仍可能因跌倒或未能站稳而失败。');
  if(file===PY){
    if(n<73)return t('Load STAND, reset the robot and select the experiment.','加载 STAND，重置机器人，并选择实验。');
    if(n<81)return t('Read the simulated state, run the controller and copy its targets into the 14 MuJoCo position actuators.',
      '读取仿真状态，运行控制器，再把目标写入 14 个 MuJoCo 位置执行器。');
    if(n===81)return t('The test harness applies a horizontal 0.5 N force to the trunk for five control ticks when a push is scheduled.',
      '有推力的任务中，环境连续五拍给躯干施加 0.5 牛水平力。');
    if(n<=83)return t('Perform four 5 ms solves and refresh contact and orientation data.','求解四次，每次 5 毫秒，再刷新接触和朝向。');
    return t('Log posture and contact. Stop on a fall or the controller’s finish signal.','记录姿态与接触。摔倒或收到控制器结束信号时停止。');
  }
  return op.owner;
}

export function programPane({panel,signal,tr:t,pretty},texts,meta,rounds,actions){
  const $=k=>panel.querySelector(k);
  const lines=Object.fromEntries(Object.entries(texts).map(([k,data])=>[k,data.split('\n')]));
  const executable=stops(meta);
  const scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),pre=$('.rv-raw pre'),menu=$('.rv-rawbar select'),link=$('.rv-rawbar a');
  const output=$('.watch output'),loc=$('.rv-location'),status=$('.watch span');
  const tabs=Array.from(panel.querySelectorAll('[data-version]'));
  let f,ops=[],keep=[],version='trace',joint=3,history=null;
  const last=()=>ops.at(-1);
  const calls=tracePanel(scroll,t,(_,i)=>visit(i),{signal,python:true});
  const cache=new Map();
  function visit(i){
    const op=ops[i];if(!op)return;
    actions.pause();
    if(f.stage==='ready')show('raw',op);
    else actions.visit(i,f);
  }
  function styleCode(k){
    if(!cache.has(k))cache.set(k,pretty(k));
    return cache.get(k).cloneNode(true);
  }
  function source(name,line){
    menu.value=name;link.href=fileOf(name)+(line?'#L'+line:'');
    link.textContent=name==='tools/trig.c'?t('Build script','构建脚本')+' ↗':name.startsWith('tools/')?t('Browser bridge','浏览器接口')+' ↗':t('Open source','打开源码')+' ↗';
    pre.replaceChildren();scroll.scrollTop=0;
    const breaks=executable.get(name);
    let found;
    for(const [i,code] of lines[name].entries()){
      const num=i+1,can=breaks?.has(num);
      const row=node(pre,can?'button':'span','rv-srcrow');
      if(can){
        row.title=t('Run to line ','运行到第 ')+num+t('',' 行');
        row.onclick=()=>{show('trace');actions.until(name,breaks.get(num))};
      }
      if(num===line){row.classList.add('dz-active');found=row}
      node(row,'b','',num);
      const body=node(row,'code');
      if(name.endsWith('.c')||name.endsWith('.py')||name.endsWith('.h'))body.append(styleCode(code));
      else body.textContent=code||' ';
    }
    if(found)scroll.scrollTop=Math.max(0,found.offsetTop-pre.offsetTop-scroll.clientHeight*.28);
  }
  [C,'lab/policy.py',PY,'lab/experiments.py',...Object.keys(lines)].filter((x,i,a)=>
    a.indexOf(x)===i).forEach(name=>menu.add(new Option(name,name)));
  menu.onchange=()=>source(menu.value);

  function explain(){
    if(!f)return;
    const op=last(),p=profile(f.trial),info=draft(f,meta);
    const section=(title,body)=>{
      const el=node(guide,'section');
      node(el,'h4','',title);node(el,'p','',body);return el;
    };
    const table=(el,head,rows)=>{
      const tbl=node(el,'table','dz-table');
      const h=node(tbl,'thead').insertRow();head.forEach(k=>node(h,'th','',k));
      const tbody=node(tbl,'tbody');
      rows.forEach(row=>{const r=tbody.insertRow();row.forEach(k=>node(r,'td','',k))});
    };
    guide.replaceChildren();
    if(op){
      const top=section(base(op.file)+' · L'+op.sourceLine,notes(t,op));
      node(top,'code','dz-call-path',op.owner);
      node(top,'code','dz-call-value',op.value);
      const open=node(top,'button','dz-link',t('See this line','查看该行'));
      open.onclick=()=>show('raw',op);
    }
    const intro=section(t('What does the duck see?','小鸭能看到什么？'),
      t('Every 20 ms Zero reads measured angles, body motion and pose. The simulator supplies position and orientation. The robot has no camera input here. The four 5 ms solves use one set of targets.',
        'Zero 每 20 毫秒读一次关节角、躯干运动和姿态。位置与朝向由仿真器提供，控制器没有相机输入。随后四次 5 毫秒物理求解共用同一组目标角。'));
    if(f.tape.length&&f.stage!=='ready')table(intro,[t('C input','C 输入'),'x','y','z'],[
      ['gyro · rad/s',...f.obs.slice(14,17)],['gravity',...f.obs.slice(17,20)],
      ['x, y, yaw',...f.obs.slice(20,23)]
    ].map(([k,...a])=>[k,...a.map(x=>fmt(x,5))]));
    const joints=section(t('From measurement to motor','从测量到电机'),
      t('q is the measured angle now. The draft column shows writes in the current C call. ctrl is the target already applied by Python. Angles are in radians.',
        'q 是当前实际角度，草稿列显示本次 C 调用已写入的目标。ctrl 是 Python 已经下发的角度。单位均为弧度。'));
    table(joints,[t('Joint','关节'),'q',t('Draft','草稿'),'ctrl'],meta.joints.map((name,j)=>[
      name,fmt(f.q[7+j]),Number.isFinite(info.target[j])?fmt(info.target[j]):'—',fmt(f.ctrl[j])]));
    const tableValues=p.turn?meta.turn:p.round>=0?rounds[p.round].values:meta.walk;
    const tuning=section(t('Gait constants','步态常量')+(p.round>=0?' · R'+p.round:''),
      p.round>=0?stageLabel(t,rounds[p.round])+' · '+t('One row from the released history. The same C loop reads these constants throughout a trial.',
      '使用公开搜索记录中该轮的参数。同一份 C 循环在整次测试中读取这组常量。'):
      t('The selected mode also gates the equations in control. Only active branches affect motion.',
        '模式会选择 control 函数中的不同分支，只有运行到的分支参与控制。'));
    table(tuning,[t('Field','字段'),t('Value','值')],meta.fields.map((k,j)=>[k,String(tableValues[j])]));
    section(t('How to inspect a call','如何检查调用'),t('Live trace shows key visits in their execution order. Calls lists every instrumented visit, including loop iterations. Select one to re-run to that exact stop. In Original, choose a highlighted line to run to its next visit.',
      '逐行执行按真实顺序列出关键步骤。调用列表保留所有检测到的访问，包括循环中的重复执行。点击某次访问即可重跑到该处。在原始代码中点击可执行行可以停到下次运行该行的位置。'));
  }

  function compact(){
    let used=0;
    for(let i=0;i<ops.length;i++){
      if(!keep[i])continue;
      const op=ops[i];
      let row=listing.children[used++];
      if(!row){
        row=node(listing,'button','dz-row');
        node(row,'b');node(row,'code');node(row,'output');
        row.onclick=()=>visit(+row.dataset.op);
      }
      row.dataset.op=i;
      const key=op.file+':'+op.sourceLine;
      if(row.dataset.source!==key){
        row.dataset.source=key;
        txt(row.children[0],String(op.sourceLine));
        row.children[1].replaceChildren(styleCode(op.code));
      }
      const data=Object.fromEntries(op.fields);
      const value=op.action==='native'?data.t.toFixed(3)+' s · '+['–','L','R','LR'][data.contact]:
        op.joint>=0?'['+op.joint+'] '+fmt(op.fields[1][1]):
        op.file===PY&&op.sourceLine===80?'['+joint+'] '+fmt(f.ctrl[joint]):
        op.file===PY&&op.sourceLine===81?fmt(f.force[0])+', '+fmt(f.force[1])+' N':
        op.file===C&&typeof op.fields[0]?.[1]==='number'?fmt(data.bend??data.sweep??op.fields[0][1]):
        op.fields.length?op.value:'';
      txt(row.children[2],value);
      row.dataset.highlight=String(op.action==='native'&&!data.contact||
        op.file===PY&&op.sourceLine===81&&f.force.some(Boolean)||
        op.file===C&&[136,174].includes(op.sourceLine));
      row.title=base(op.file)+' L'+op.sourceLine+' · '+op.owner+'\n'+op.code+'\n'+op.value;
      row.classList.toggle('on',i===ops.length-1);
    }
    while(listing.children.length>used)listing.lastChild.remove();
    if(used&&history!==false)scroll.scrollTop=scroll.scrollHeight;
  }

  function show(mode,where){
    version=mode;
    for(const tab of tabs){
      const active=tab.dataset.version===mode;
      tab.classList.toggle('active',active);tab.classList.toggle('on',active);
      tab.setAttribute('aria-pressed',String(active));
    }
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    if(mode!=='trace'){actions.pause();scroll.scrollTop=0}
    history=true;
    display();
    if(mode==='raw')source(where?.file||C,where?.sourceLine);
    if(mode==='guide')explain();
  }
  function display(){
    const op=last();if(!f||!op)return;
    const seq=stepCount(f)||1;
    const trace={seq,ops,visited:ops.map(()=>seq),complete:f.stage==='beat'||f.done,
      label:f.stage==='ready'?t('Reset','初始化'):'#'+seq+' · '+ops.length};
    calls.paint({trace},version==='trace',[],-1);
    if(version==='trace'&&!calls.expanded)compact();
    txt(status,op.name);
    txt(output,op.value);output.title=op.value;
    txt(loc,base(op.file)+' · L'+op.sourceLine);loc.title=op.owner+'\n'+op.code;
    txt($('.program-size'),f.stage==='ready'?'C · Python':(profile(f.trial).round>=0?
      'R'+profile(f.trial).round:'Zero')+' · 50 Hz');
  }
  function paint(frame,selected){
    f=frame;joint=selected;
    const steps=operations(f,meta,lines,t,joint);
    ops=steps.result;keep=steps.keep;
    display();
    if(version==='guide')explain();
  }
  function follow(){
    history=true;
    if(version!=='trace')show('trace');
  }
  scroll.addEventListener('wheel',()=>{history=false},{passive:true,signal});
  scroll.addEventListener('touchstart',()=>{history=false},{passive:true,signal});
  $('.exec-button').addEventListener('click',()=>{
    actions.pause();
    if(!calls.expanded)compact();
  },{signal});
  tabs.forEach(tab=>tab.onclick=()=>show(tab.dataset.version));
  loc.onclick=()=>show('raw',last());
  show('trace');
  return {paint,follow,show,count:()=>ops.length,mode:()=>version,last};
}
