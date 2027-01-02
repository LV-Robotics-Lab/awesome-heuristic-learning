import {describe as evaluator} from '../copula/notes.js';

const stages={
  ready:['Ready','准备'],move:['Move','移动'],approach:['Approach','接近'],recover:['Retarget','重新定位'],
  pinch:['Grip','夹紧'],up:['Lift','抬起'],carry:['Carry','转移'],guide:['Guide','引导'],level:['Level','稳住'],
  insert:['Insert','插入'],down:['Lower','放下'],open:['Release','松开'],align:['Align','对准'],
  hold:['Hold','夹持'],shift:['Recenter','移向中心'],turn:['Turn','转动'],seat:['Seat','放回'],
  back:['Withdraw','后撤'],done:['Settle','静置']
};
export const stage=(key,t)=>t(...(stages[key]||stages.ready));

export function describe({task},t){
  const shared=evaluator({task,revision:'center'},t);
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=shared.keys[key];
    keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  }
  const push=task==='disturb',letters=push||task==='jepa',cube=task==='cube',marker=task==='marker';
  const title=push?t('How do the arms notice a push?','双臂怎么发现字母被推走？'):
    cube?t('When does the cube move back to center?','魔方什么时候回到中心？'):
    marker?t('How does a marker go from flat to upright?','平放的笔怎么竖直入杯？'):
    letters?t('Which letter should move next?','接下来该移动哪个字母？'):
    t('What if the earbud slips in the gripper?','耳机在夹爪里滑动怎么办？');
  const summary=(cube?t('The controller measures the initial cube center once, shifts toward the stand before the turn, then finishes centering after the wrist turns.',
    '程序只在开局测量一次魔方中心，转动前先向支架移动一点，右腕转完后再完全对齐。'):
    push?t('A push can move the next target or a letter already in place. The policy checks the approaching target first. After each drop it scans the entire row again.',
      '推力可能作用于正准备夹起的字母，也可能作用于已经归位的字母。程序会检查当前目标，并在每次放置后重新检查整排。'):
    letters?t('The arms grasp each letter along its first stroke. After every release the controller checks all four poses from the beginning.',
      '两臂沿每个字母的首笔夹取。每次放手后，程序从头检查四个字母的位姿。'):
    marker?t('Each arm picks up a flat marker from above. A side grasp at the destination brings it upright before it enters the cup.',
      '双臂依次从上方夹起平放的笔，移至杯口时改为水平持笔，让笔竖直入杯。'):
    t('The controller reads the held earbud again above the open case and corrects the horizontal target before insertion.',
      '夹爪到敞开的盒子上方时，程序再测量一次耳机位置，按水平偏差修正插入目标。'))+
    t(' The 3,887 B Python program reads joint and object state every 2 ms. Original follows the executed source lines.',
      ' 3,887 字节的 Python 程序每 2 毫秒接收关节与物体状态。「原始代码」跟踪实际执行的行。');
  if(push)add('push');
  add('sense','s.p, s.R = p, M',
    'Read the centers and rotation matrices supplied by MuJoCo. The displayed center is in millimeters. The controller also receives joint positions q and velocities v.',
    '读取 MuJoCo 给出的中心坐标和旋转矩阵。这里用毫米显示当前目标中心。程序还接收关节位置 q 和速度 v。');
  if(cube){
    add('shift','c += e * min(.6, .0033 / max(1e-7, abs(e)))',
      'e points from the initial cube center to the stand. Remove 60% of the error, up to 3.3 mm, before turning. The two numbers show the planned offset before and after this correction.',
      'e 从初始魔方中心指向支架。转动前消除 60% 的偏差，最多 3.3 毫米。显示修正前后的计划偏差。');
  }else{
    add('arm','j = int(c.real > 0)',
      'c stores x + iy in meters. An object to the right of x = 0 goes to the right arm. The angle is its measured yaw.',
      'c 用复数保存水平坐标 x + iy，单位米。x 大于零就由右臂抓取。角度是测得的偏航角。');
    if(letters)add('pick','c += b * rect(1, a)\na += t',
      'Rotate the first-stroke offset b by the observed yaw a. Choose the equivalent grasp angle closest to the two arm directions. The readout gives the grasp point and angle.',
      '将首笔偏移 b 按实测偏航角 a 旋转，再选择适合抓取和放下两端的等价夹角。显示夹取点和角度。');
    else add('pick','c += rect(.025 * pen, a)',
      'Move the grasp point 25 mm along a marker. An earbud uses its center. The side reach for placement is 218.6 mm for a marker and 219.5 mm for an earbud.',
      '抓取笔时沿笔轴移动 25 毫米，耳机则直接夹中心。放置时侧向伸出距离分别为 218.6 和 219.5 毫米。');
    if(letters){
      add('drift','norm(s.p[i] - p) > .003',
        'At the end of approach compare the current center to the saved pick pose. If the target moved over 3 mm, retract to home and measure it again.',
        '接近结束后比较当前中心与先前保存的坐标。移动超过 3 毫米时，先回到起始姿势，再重新测量。');
      add('scan','s.i = next(misplaced, len(s.g))',
        'After release find the first letter more than 5 mm from its goal or with R[0,0] below 0.998. This can send the arm back to an earlier letter.',
        '放置后从头寻找第一个位置偏差超过 5 毫米或旋转矩阵首项低于 0.998 的字母。可能回头重夹前面的字母。');
    }else if(!marker)add('correct','C += C - complex(*s.p[i, :2])',
      'The case center C is fixed. Offset the commanded destination by the observed error of the held earbud. Read the corrected x and y in millimeters.',
      '盒子中心固定。把夹住的耳机相对中心的偏差反向加到目标上。显示修正后的横纵坐标，单位毫米。');
  }
  add('solve','arm(B, c, z, a, L)',
    'Solve six joint angles in radians from the mount B, point c, height z, grasp angle a and side reach L. The geometric solution selects the high elbow.',
    '根据底座 B、水平位置 c、高度 z、抓取角 a 与侧向伸出量 L，几何求解六个关节角（弧度），选择高肘姿态。');
  add('segment','s.phase = tag',
    'Start a motion for the selected arm or both arms. Read the phase, duration and finger opening target from the actual generator arguments.',
    '开始单臂或双臂动作。显示实际传给生成器的阶段名、时长和手指张开目标。');
  add('glide','s.Y[j] = a + d * (.5 - .5*cos(w))\ns.V[j] = d * (250*pi/N*sin(w))',
    'Move from start a by displacement d over N steps. The phase w runs to π. The readout shows step number, desired angle and velocity for joint one of the moving arm, or the right arm in paired moves.',
    '从起点 a 经 N 步移动位移 d，相位 w 增至 π。显示步号和动作臂第一关节的目标角、目标速度。双臂同时动作时显示右臂。');
  add('done',"s.phase = 'done'",'The generator has finished. Hold the final targets while the objects settle.','动作生成器已结束。保持最后的目标，等待物体静止。');
  add('pd','s.out[:, :6] = s.Y + e*s.kp + h*s.kd + s.V*s.ff',
    'e and h are joint angle and velocity errors. Scale them by the gains in lines 27–29 and add the reference velocity term. Read the first command for each arm.',
    'e、h 为关节角和速度误差。按原程序第 27 至 29 行的系数加权，再加目标速度前馈。这里显示每臂第一关节的指令。');
  add('write','d.ctrl[:] = command');
  for(const key of ['physics','contact','hold','judge'])add(key);
  return {lines,keys,guide:{title,summary,notes},verdict:shared.verdict};
}
