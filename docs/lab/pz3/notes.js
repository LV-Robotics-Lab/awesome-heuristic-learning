import {describe as evaluator} from '../copula/notes.js';
const sections=[
 ['Approach','接近'],['Lower','下探'],['Close','合爪'],['Lift','抬升'],['Carry','转移'],
 ['Lower','下降'],['Seat','放好'],['Release','松开'],['Back away','退开'],['Return','回位'],['Settle','静置']
];
export function stage(k,t,cube=false){
  if(k<0)return t('Ready','就绪');
  if(cube&&k===4)return t('Turn','转面');
  if(cube&&k===3)return t('Hold','夹稳');
  return t(...sections[k]);
}
const xy=(x,y)=>(x*1000).toFixed(1)+', '+(y*1000).toFixed(1)+' mm';
const angle=v=>(v*180/Math.PI).toFixed(2)+'°';
export function format(key,a,t,cube){
  switch(key){
    case 'pixels':return a[0]+' px';
    case 'region':return 'n='+a[3]+' · '+xy(a[0],a[1])+' · '+angle(a[2]);
    case 'poses':return a[0].length+t(' poses',' 个位姿');
    case 'target':return '#'+(a[0]+1)+' · '+xy(a[1],a[2])+' · '+angle(a[3]);
    case 'ik':return 'LR'[a[0]]+' · '+a[1].slice(0,3).map(v=>v.toFixed(3)).join(' ')+' rad';
    case 'segment':return (a[1]<0?'L+R':'LR'[a[1]])+' · '+a[0]+' · '+
      (a[3]==='recover'?t('Retry','重试'):stage(a[0],t,cube));
    case 'home':case 'control':return 'L '+a[0].toFixed(3)+' · R '+a[1].toFixed(3)+' rad';
    default:throw Error(key);
  }
}
export function describe({task,revision,word,when},t){
  const shared=evaluator({task,revision:'center'},t);
  const rgb=revision!=='state',first=revision==='first',cube=task==='cube',pods=task==='pods';
  const keys={},lines=[],notes=[];
  const add=(key,code,en,cn)=>{
    const j=shared.keys[key];keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  };
  if(rgb)add('frame','if k % 25 == 0: rgb = overview(d)',
    'The overhead camera samples at 20 Hz. Each pixel covers 2 mm. The arm is hidden from this camera, so the gripper cannot obscure an object. The inset freezes the image actually read by the policy.',
    '俯视相机每秒采集 20 帧，每像素 2 毫米。相机隐藏了机械臂，夹爪不会遮挡物体。角落里保留策略实际读入的图像。');
  if(task==='disturb')add('push');
  if(when)add('move',cube?'if tick == 2: set_yaw(body=19, degrees=2)':
    'if tick == '+when+': d.qpos[16] += .016',
    (cube?'Set the cube body to an absolute yaw of 2°.':pods?'Move the loose earbud 16 mm to the right. The case stays fixed.':'Shift the left marker 16 mm to the right.')+
      ' The experiment moves body 19 just before control. The program receives no disturbance flag.',
    (cube?'把魔方主体偏航设为绝对角 2°。':pods?'把耳机向右平移 16 毫米，耳机盒保持不动。':'把左侧的笔向右平移 16 毫米。')+
      '评测程序在控制前改变 19 号刚体的位姿，策略收不到扰动通知。');
  if(rgb){
    add('pixels','if not wait: z = foreground(rgb)',
      'Take pixels whose red and blue values differ or whose green channel exceeds 204. Convert their coordinates to table positions x + iy. '+
      (first?'After the first estimate this test sets the countdown to infinity.':'The countdown expires every 325 control steps, or 650 ms.'),
      '选择红蓝通道不同或绿色通道超过 204 的像素，转成桌面坐标 x + iy。'+
      (first?'本对照在首轮估计后将等待时间设为无穷大。':'每过 325 个控制步重新测量一次，间隔 650 毫秒。'));
    add('region','    c, yaw = region(weights, n, offset)',
      'Color weights locate the center. Raising centered coordinates to power n pools equivalent axes. For the square, n = 4 makes the four edges vote together. The angle is divided by n.',
      '以颜色为权重求中心。把去中心后的复数坐标取 n 次方，就能合并等价方向。方形取 n = 4，让四条边的方向叠加，最后把相角除以 n。');
    add('poses','    p, R = measure(rgb)',
      'Each estimate stores an XY center and the first column of a rotation matrix. The controller reads the task name and joint angles. '+(pods?'It locates the socket and the earbud separately.':'Heights and pickup offsets come from the task setup.'),
      '每个估计给出平面中心和旋转矩阵的第一列。控制器还知道任务名和关节角。'+(pods?'耳机与插槽分别定位。':'高度和夹取偏移由任务预先规定。'));
  }
  add('target',rgb?'x, R = choose_pose(p, M, x0, R0, k)':'x, R = p[i] @ D, M[i, ::3] @ D',
    rgb?'During stages 1 to 3 the arm can update its pickup estimate. '+(cube?'The cube thresholds are 2 mm or 0.015 rad.':'A new estimate must differ by more than 5 mm or 0.10 rad.'):'The compact program has direct access to MuJoCo body positions and orientations. D = [1, i, 0] packs two planar components into a complex number.',
    rgb?'动作段 1 至 3 可以修正抓取位姿。'+(cube?'魔方的阈值是 2 毫米或 0.015 弧度。':'位置须变化超过 5 毫米，或方向变化超过 0.10 弧度。'):'精简版直接读取 MuJoCo 物体的位置和朝向。D = [1, i, 0] 将平面上的两个分量合成复数。');
  add('ik','angles = K(arm, xy, height, yaw, reach)',
    'Subtract the arm base, solve the elbow triangle and orient the wrist. Each call returns six joint angles for one arm. The first three appear below.',
    '减去臂座位置，用三角关系求肘角，再确定腕部朝向。每次为一条手臂计算六个关节角，下方显示前三个。');
  add('segment','target, gap = y, F[j]',
    'Select the joint target and finger opening for the current stage. Most stages last 325 steps. Stage 4 takes 650. Letters displaced by more than 13 mm at approach can trigger another try.',
    '选取该动作段的关节目标与夹爪开度。大部分段持续 325 步，第 4 段为 650 步。接近后若字母移动超过 13 毫米，可以退回重试。');
  add('control','out = pack(Q + 18 * (Q - q_arm), F)',
    'Smoothly interpolate both arm targets Q. Correct each target by 18 times its error from the measured joint angle. Pack 12 joint commands and two gripper openings.',
    '平滑插值得到双臂目标 Q，再加上目标与实测角度误差的 18 倍。最终是 12 个关节指令和两组夹爪开度。');
  add('home','out = pack(H, F)',
    'The generator now keeps both arms at home while the evaluator checks the objects for 175 steps.',
    '生成器保持两臂在起始位，评测程序再连续 175 步检查物体。');
  add('write','d.ctrl[:] = out','Write the command for both arms. The two values are finger openings in meters.',
    '写入双臂指令。这里显示左右爪的开度，单位为米。');
  for(const key of ['physics','contact','hold','judge'])add(key);
  if(pods&&rgb)notes[keys.judge]+=t(' The original test uses the estimated socket pose. The readout also shows the distance to the actual socket in the model.',' 原评测使用视觉估计的槽位。面板另列出耳机与仿真中真实槽位的距离。');
  const title=rgb?(first?t('Use the first frame','只看第一帧'):t('Look again every 650 ms','每 650 毫秒重看一次')):t('Control from simulator state','读取仿真状态控制');
  const summary=when?t('Use the same seed and the same intervention to compare the two sampling schedules. The inset shows exactly what the program saw.','固定初态和扰动，只改变策略看图的频率。小窗显示策略实际使用的图像。'):
    t('The task and arm mounts are supplied. The trace expands the Python generator into operations. Original follows the executed source lines.',
      '程序知道任务和臂座位置。逐行执行按操作展开 Python 生成器，原始代码页会跟随实际执行行。');
  return {keys,lines,guide:{title,summary,notes},verdict:shared.verdict};
}
