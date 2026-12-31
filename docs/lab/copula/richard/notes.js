import {describe as evaluation} from '../notes.js?v=push1';

const words={
  ready:['Ready','准备'],approach:['Approach','接近'],align:['Align','对准'],grasp:['Grip','合爪'],
  center:['Center','居中'],turn:['Turn','转面'],return:['Return','回位'],recover:['Recover','中止重抓'],
  release:['Open','松爪'],retract:['Retract','撤离'],transfer:['Transfer','移送'],place:['Place','放置'],
  lower:['Lower','下降'],lift:['Lift','抬起'],done:['Settle','静置'],sweep:['Sweep inward','拨回'],
  drag:['Slide apart','按压分离'],flip:['Turn over','翻面重抓'],via:['Detour','绕行']
};
export function phase(k,t){return words[k]?t(...words[k]):k}
const mm=v=>(v*1000).toFixed(1)+' mm';
const pair=a=>a.map(v=>v.toFixed(3)).join(' ');
const moves={
  sweep:[
    'A letter has reached the edge of the table. Four targets incline the wrist, lower the pads beyond it, sweep toward the arms and withdraw. The next plan measures the new pose.',
    '字母被推到桌边。四个目标依次倾斜手腕、从外侧下探、向内拨回和抬手。下一轮重新测量位置。'],
  drag:[
    'Slide a crowded or edge-standing letter before attempting another pinch. Four targets press, shift and release it. A jam moves the contact point by 79 mm. Otherwise the shift is −64 mm.',
    '先按压滑动挤在一起或侧立的字母，再尝试夹取。四个目标引导夹爪按下、移动和离开。拥挤时沿 Y 移动 79 毫米，其他情况移动 −64 毫米。'],
  via:[
    'One extra waypoint redirects a pickup from the far side of the table to avoid a collision with the idle arm.',
    '从远侧抓回时多经一个中间点，避开静止的另一只手。'],
  flip:[
    'The gripper turns a face-down letter above a clear patch, opens and returns. The next pass checks its orientation again.',
    '在仿真中夹爪将反面的字母翻转、释放并返回。下一轮重查姿态。']
};
export function description(scene,t,raw){
  const baseline=scene.revision==='richard-base',cube=scene.task==='cube';
  const push=scene.task==='disturb',letter=push||scene.task==='jepa';
  const ref=evaluation({...scene,revision:'center'},t);
  const rows=raw.split('\n');
  const keys={},lines=[],notes=[],source=[],formats=[];
  const add=(key,code,note,line=0,fmt=null)=>{
    keys[key]=lines.length;lines.push(code);notes.push(note);source.push(line);formats.push(fmt);
  };
  const common=k=>add(k,ref.lines[ref.keys[k]],ref.guide.notes[ref.keys[k]]);
  const yes=b=>b?t('yes','是'):t('no','否');
  const choose=(r,b)=>baseline?b:r;
  const watch=(n,format,en,cn,count=1)=>{
    const code=rows.slice(n-1,n-1+count).map(x=>x.trim()).join(' ');
    if(!code||keys[n]!=null)throw Error('Source mapping L'+n);
    add(n,code,t(en,cn),n,format);
  };
  const detail=(n,name)=>{
    const note=moves[name]||[
      'This call adds a joint target to the motion queue. Duration is given in simulation ticks of 2 ms each. The feedback controller computes the actual motor command on every tick.',
      '实际调用 go 时加入关节目标，时长按每步 2 毫秒计算。控制器会逐步依据反馈求出电机指令。'];
    watch(n,([move,ticks,f])=>phase(move,t)+' · '+ticks*2+' ms · '+mm(f),...note);
  };
  const targets=(from,to)=>{
    for(let n=from;n<=to;n++){
      const match=rows[n-1].match(/go\('(\w+)'/);
      if(match&&(match[1]!=='align'||cube||scene.task==='pods'))detail(n,match[1]);
    }
  };
  if(push)common('push');
  if(letter){
    watch(choose(145,124),v=>mm(v)+(v>.013?' > ':' ≤ ')+'13 mm',
      'While approaching, lowering or gripping, compare the observed center with the initial pickup position. A shift beyond 13 mm can cancel the pickup.',
      '接近、下降和夹取期间，检查目标与规划抓取时的距离。超过 13 毫米会中止本次抓取。');
    watch(choose(146,125),ns=>ns.join(' + ')+t(' ticks',' 步'),
      'Replace the remaining targets. A gripper that already descended first withdraws upward.',
      '替换剩余抓取动作。已经下降的夹爪会先抬高再回位。');
    watch(choose(64,68),v=>'['+v.map(i=>'JEPA'[i]).join(', ')+']',
      baseline?'Revisit a letter when its position is more than 6 mm off, or its first axis is misaligned.':
        'Revisit a letter when its error exceeds 5 mm, its heading is wrong or it is no longer upright. The evaluator still uses its own 6 mm tolerance.',
      baseline?'与目标相差超过 6 毫米或第一根轴未对齐时重试。':
        '位置偏差超过 5 毫米、方向错误或朝向翻转时重试。评测器仍按自己的 6 毫米阈值判分。',2);
    watch(choose(68,72),v=>v<0?t('No letter left','已无待办'):'JEPA'[v],
      'Prefer a free target, avoid repeating the same item unless recovering, then count nearby objects. Empty work lists end the placing loop.',
      '先考虑目标是否空闲，再尽量避免重复抓取同一物体，最后比较邻近物体数量。没有待办时结束摆放。');
  }else if(!cube)watch(choose(69,73),v=>'i = '+v,
    'Advance in the order of the original task.','按照任务给定的顺序处理下一个目标。');
  if(!cube)watch(choose(74,78),a=>'LR'[a[0]]+' · '+a.slice(1).map(x=>(x*1000).toFixed(1)).join(' ')+' mm',
    'Read the current position in meters. A positive X coordinate chooses the right arm. The observation comes from the simulator, without an image.',
    '读取仿真物体的实时位置，X 为正时选右臂。这里使用位姿状态，不使用图像。');
  if(letter&&!baseline){
    watch(88,v=>yes(v),'A negative upright axis indicates a face-down letter. Reflect its pickup offset.',
      '竖轴分量为负说明字母反扣，抓取偏移需要镜像。');
    watch(90,v=>'Y '+mm(v)+(v<-.285?' < ':' ≥ ')+'−285 mm',
      'A vertical pinch cannot reach this far edge reliably. A sweep is selected when the measured Y coordinate is below −285 mm.',
      '垂直夹取在远端边缘不够可靠。测得 Y 小于 −285 毫米时先拨回。');
    targets(93,94);
    watch(102,([edge,near,jam])=>t('Edge ','侧立 ')+yes(edge)+t(' · near ',' · 过近 ')+yes(near)+t(' · jam ',' · 拥挤 ')+yes(jam),
      'Read the orientation and proximity tests. The drag branch handles an edge-standing letter, a pinch too near the arm or a crowded P or A.',
      '检查姿态和相邻距离。字母侧立、抓点距底座过近、P 或 A 受挤时会进入按压分离分支。');
    targets(106,107);
  }
  if(letter)watch(choose(115,101),([x,y,a])=>mm(x)+' · '+mm(y)+' · '+a.toFixed(3)+' rad',
    'Rotate the first-stroke grasp offset into world coordinates and add the wrist angle.',
    '按字母方向把首笔抓点转换到世界坐标，并加上腕部角度。');
  watch(22,a=>pair(a)+' rad',
    'Inverse kinematics returns joint targets. The readout shows joints 1, 2, 5 and 6. Wrist pitch can change the reachable contact point.',
    '逆运动学返回目标关节角。这里显示第 1、2、5、6 关节。腕部倾角改变可接触的位置。');
  if(cube){
    targets(choose(51,54),choose(53,56));
    watch(choose(54,58),a=>a.map(v=>(v*1000).toFixed(2)).join(' ')+' mm',
      'Grip at the measured center. Then share the placement error by moving halfway toward the goal.',
      '按实测中心夹取，然后向目标移动一半，兼顾夹持稳定和落点偏差。');
    targets(choose(55,59),choose(59,63));
  }else{
    targets(choose(121,107),choose(124,110));
    if(letter&&!baseline){
      watch(127,v=>t('Face down ','反面 ')+yes(v),
        'This branch runs after the lift. A face-down grasp takes the turn-over route before any transfer.',
        '抬起后才执行此判断。反面夹取的物体先进入翻面分支。');
      targets(129,131);
    }
    if(letter)watch(choose(133,113),yes,
      baseline?'After the lift, check again for a different letter within 75 mm of the goal.':
        'After the lift, check again for another letter within 73 mm of the goal. A temporary placement opens space.',
      baseline?'提起后重新查看目标周围 75 毫米内是否有其他字母。':
        '提起后重新查看目标周围 73 毫米内是否有其他字母，必要时临时放到一旁让出空间。');
    if(letter&&!baseline){
      watch(135,v=>mm(v)+(v>.17?' > ':' ≤ ')+'170 mm',
        'A high Y coordinate prompts an extra waypoint on the return path.','抓点 Y 超过 170 毫米时在回程增加避让点。');
      detail(136,'via');
    }
    targets(choose(137,115),choose(142,120));
  }
  watch(choose(162,141),([n,r],e)=>phase(e.move,t)+' · '+e.remaining+'/'+n+' · '+r.toFixed(3),
    'The controller decrements the remaining tick count and computes the fraction of the phase still to run.',
    '控制器递减剩余步数，再计算当前阶段的剩余比例。');
  watch(choose(163,142),a=>pair(a)+' rad',
    'Cubic interpolation smooths the joint targets. The readout shows the active arm’s first, second and sixth target. In a paired move it shows the left arm.',
    '三次插值平滑关节目标，显示活动臂的第 1、2、6 个目标角。双臂同时移动时显示左臂。');
  watch(choose(166,145),v=>phase(v,t),
    'Keep the last joint targets while the evaluator checks the released objects.','继续保持最后的关节目标，等待评测器检查松爪后的状态。');
  watch(choose(169,148),a=>pair(a)+' rad/s',
    'First-joint target velocities of both arms come from two successive targets at 500 Hz.',
    '用相邻两次目标计算两臂第一关节的期望速度，频率为 500 赫兹。');
  watch(choose(171,150),a=>pair(a),
    'The policy returns 14 controls, seven per arm. The readout shows the first joint and finger opening for each arm. The next step writes the full vector.',
    '程序返回 14 个控制量，每臂七个。此处显示每侧第一关节和手指开度。下一步写入完整指令。');
  for(const key of ['write','physics','contact','hold','judge'])common(key);
  const title=t('What does this Python policy observe?','原始 Python 策略看到了什么？');
  const summary=t('Only joint state and object poses enter each call. The selector preserves this layout when changing policy. The controller cannot see the push schedule or seed. L numbers refer to the original Python file. A queued move starts later, when the phase label changes.',
    '每次调用只传入关节状态和物体位姿。切换程序保留同一开局。策略不知道扰动时刻或随机种子。L 标注原始 Python 文件行号。动作入队后，等阶段标签改变才真正开始。');
  return {keys,lines,source,guide:{title,summary,notes},verdict:ref.verdict,
    format(ln,v,move,remaining){
      const line=keys[ln],fmt=formats[line];
      if(!fmt)throw Error('Missing source operation L'+ln);
      return {line,value:'L'+ln+' · '+fmt(v,{move,remaining})};
    }};
}
