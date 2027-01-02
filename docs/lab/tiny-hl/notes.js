import {describe as evaluator} from '../copula/notes.js';

const phases=[
  ['Approach','接近'],['Lower','下降'],['Grip','夹住'],['Lift','抬起'],['Transfer','转移'],
  ['Align','对齐'],['Seat','放入'],['Release','松开'],['Pull back','撤回'],['Home','回位']
];
export function stage(k,t,phase,task){
  if(phase==='done')return t('Settle','静置');
  if(phase==='recover')return t('Recover','重新抓取');
  if(task==='cube'&&k===4)return t('Turn','转动');
  return t(...(phases[k]||['Ready','准备']));
}
export function faultName(f,t){
  if(!f)return '';
  return ({
    normal:t('Control','正常对照'),grip:t('Friction ×','摩擦 ×')+f.severity,
    delay:t('Delay ','延迟 ')+2*f.severity+' ms',mass:t('Mass ×','质量 ×')+f.severity,
    bias:t('Y bias ','Y 偏差 ')+f.severity+' mm'
  })[f.kind];
}
const mm=x=>(x*1000).toFixed(1);
export function format(key,a,t){
  switch(key){
    case 'target':return '#'+(a[0]+1)+' · ('+mm(a[1])+', '+mm(a[2])+') mm';
    case 'ik':return 'LR'[a[0]]+' '+a[1].map(x=>x.toFixed(2)).join(' ');
    case 'changed':return '#'+(a[0]+1)+' · '+(a[1]?t('Moved','已移动'):t('Still','未移动'));
    case 'adjust':return a[1].toFixed(3)+' rad · ('+mm(a[2])+', '+mm(a[3])+') mm';
    case 'segment':return 'k '+a[0]+' · '+a[3]*2+' ms · L '+mm(a[4])+' · R '+mm(a[5])+' mm';
    case 'home':
    case 'control':return 'L '+a[0].toFixed(3)+' · R '+a[1].toFixed(3)+' rad';
    default:throw Error('Unexpected operation '+key);
  }
}

export function describe({task,fault,seed},t,raw){
  const shared=evaluator({task,revision:'center'},t),source=raw.split('\n');
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=shared.keys[key];
    keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  }
  const push=task==='disturb',buds=task==='pods',cube=task==='cube';
  const title=fault?t('Can a patch rescue the same pickup?','同一次抓取，补丁能救回来吗？'):
    push?t('What triggers a retry?','什么时候会重新抓取？'):
    buds?t('How does the wrist aim for the case?','手腕如何对准盒子？'):
    cube?t('How do two arms turn one layer?','两臂如何转动一层？'):
    t('How does the arm pick a target?','机械臂如何选择目标？');
  const summary=fault?fault.session+' · '+faultName(fault,t)+' · '+t('Seed ','种子 ')+seed+'. '+
    t('Compare V3 and the frozen program on the same initial pose, physical pulse and sensor conditions. The author selected the patch from earlier trajectories. This run tests the resulting code on a held-out start.',
      '在同一物体初态、外力和传感条件下比较 V3 与冻结程序。作者用此前的轨迹选定补丁。这里运行最终代码，测试未参与修复的新开局。'):
    t('Two arms run V3 at 500 Hz. They read joint angles and simulated object poses. The program uses an analytic joint solver and a ten-stage motion, with pose updates as it moves.',
      '两臂以 500 赫兹运行 V3，读取关节角和仿真物体位姿。程序以解析法计算关节角，并将动作分成十段。')+
    (cube?t(' The right wrist turns the layer while the left supports the cube.',' 左爪稳住主体，右腕转动一层。'):
    t(' The arm can interrupt its descent if an object moves.',' 物体移动时，机械臂可以中断下降。'));
  if(push)add('push');
  if(fault?.kind==='bias')add('bias','p[0, 1] += bias_mm * .001',
    'The test harness shifts the measured Y coordinate. The physical earbud stays in place.',
    '评测器只改变测得的 Y 坐标。实际耳机的位置不变。');
  const bias=source[15].includes('@D-w');
  add('target',bias?'x = p[i] @ D - w':'x = p[i] @ D',
    'D = (1, i, 0) packs the horizontal coordinates into a complex number. Compare the center with the goal.'+
      (bias?' This patch subtracts an estimated sensor bias w.':''),
    'D 用实部和虚部保存水平坐标，供程序比较中心和目标。'+(bias?' 补丁减去估计的传感器偏差 w。':''));
  if(!cube)add('changed','abs(p[i] @ D'+(bias?' - w':'')+' - x) > .001 or abs(M[i, ::3] @ D - R) > .04',
    'The function U flags over 1 mm of horizontal movement or a change above 0.04 in the projected first rotation axis. A positive test can interrupt the descent.',
    'U 函数检查水平移动是否超过 1 毫米，或者旋转矩阵第一轴的水平投影是否变化超过 0.04。一旦超过阈值，可以中断下降。');
  if(buds)add('adjust',source[23].trim()+'\n'+source[24].trim(),
    'At stages four and five, correct the wrist using the measured earbud orientation. Read the new angle and horizontal target.'+
    (source[24].includes('1.8*')?' This patch also scales the measured position error by 1.8.':''),
    '在第 4、5 段，程序按实测耳机朝向修正手腕。显示修正后的角度和水平目标。'+
    (source[24].includes('1.8*')?' 补丁还把测得的位置偏差乘以 1.8 加到目标上。':''));
  add('ik','K(j, x, z, t, h)',
    'The geometric solver returns six angles in radians for the arm indexed by j. Inputs include a horizontal point, height, angle and reach.',
    '几何逆解用水平位置、高度、角度和伸出量求出第 j 条臂的六个关节角，单位为弧度。');
  add('segment',source[30].trim().replace(';','\n'),
    'k selects the segment. The generator takes 325 steps for ordinary motion, 650 for the transfer or turn and 475 for recovery. Read both finger targets in millimeters.',
    'k 选择动作段。普通动作 325 步，转移或旋转 650 步，恢复 475 步。两侧手指目标用毫米显示。');
  add('control',source[31].trim()+'\n    '+source[32].trim(),
    'Interpolate the joint references Q smoothly. Add a multiple of the position error and append each gripper target. The display samples the first command of each arm.',
    '平滑插值关节目标 Q，按比例叠加位置误差，再加上夹爪目标。显示两臂第一关节的指令。');
  add('home','yield ravel(c_[H, F])',
    'Hold the home pose while the evaluator checks that the object has settled.','保持初始姿态，等待评测器确认物体已静止。');
  if(fault?.kind==='delay')add('delay','queue.append(u.copy())\nu = queue.popleft()',
    'The actuator gets an earlier command. The queue starts with copies of the first command. The readout shows what actually reaches the two arms.',
    '执行器会收到先前的命令。队列在启动时填入首条命令的副本。这里显示实际到达两臂的命令。');
  add('write','d.ctrl[:] = command');
  if(fault)add('pulse','d.xfrc_applied[19, 1] = force',
    'The evaluator applies a 0.0261 N pulse along Y for 55 steps. Both controllers receive the same physical push.',
    '评测器沿 Y 轴施加 0.0261 牛的力，持续 55 步。两个版本承受相同的外力。');
  for(const key of ['physics','contact','hold','judge'])add(key);
  return {lines,keys,guide:{title,summary,notes},verdict:shared.verdict};
}
