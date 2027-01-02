const lineNumbers=[30,4,15,6,7,8,9,10,11,12,100,102,106,108,109,110,89,91];
export const sourceLine=pos=>lineNumbers[pos-1];
export function guide(t,policy){
  const cols=policy==='bookfix.py'?'169':'168';
  const rows=[
    ['Use one RGB frame','只看首帧',
      'I is the same noisy 256 × 256 image for all 520 actions. Matched layout 15 uses the author’s published input. Other runs start with a native render of that layout. The orbit view never feeds the policy.',
      '全部 520 步复用同一张含噪的 256 × 256 图像 I。配对布局 15 直接读取作者公开的输入，其余读取对应布局的原生渲染并加噪。左侧自由视角不参与控制。','run.py'],
    ['Unpack the table','解压动作表',
      'D holds timing, target and image lookup bytes for several instructions. Open D to inspect the entire table. The original Python file is Latin-1. The viewer escapes control characters for display.',
      'D 同时存储多种指令的时长、目标和像素查表参数。点 D 可查完整字节。Python 直接读取原版 Latin-1 文件，界面转义显示控制字符。'],
    ['Read seven joints','读取七个关节',
      'p starts as seven Panda encoder angles. Each has one bias per episode and new Gaussian noise every 50 ms. Neither object pose nor gripper width enters f.',
      'p 起初是七个关节角。每个角都有整局不变的偏差，每隔 50 毫秒再叠加新的高斯噪声。f 看不到物体位姿和夹爪开度。','sensors.py'],
    ['Start at the tool','从工具端开始',
      'The real and imaginary parts of c hold two coordinates in millimetres. h tracks the other axis. These initial values encode the gripper offset.',
      'c 的实部和虚部保存两个方向的毫米数，h 保存另一轴。初值表示夹爪的几何偏移。'],
    ['Estimate the hand position','估算手部位置',
      'Six rotations and link offsets map the first six joint angles back toward the base. The wrist’s last rotation is irrelevant to this position estimate.',
      '将前六个角从末端往基座方向依次旋转并叠加连杆偏移，估算手的位置。末轴自转不影响这个位置估计。'],
    ['Match the instruction','匹配指令',
      'The input s asks the robot to pick up the book and put it in the back of the caddy. A substring test selects the first byte of its schedule.',
      '输入 s 要求把书放进收纳盒后格。程序通过短字符串匹配找到对应时间表的起始字节。'],
    ['Find the active interval','查找当前动作段',
      't counts 50 ms ticks from zero. Subtract each stored duration until the remaining count goes negative. j is the active byte index.',
      't 从零开始，每拍 50 毫秒。逐段减去表内的时长，直到剩余值为负。此时 j 就是本段的字节索引。'],
    ['Read seven bytes','读取七个字节',
      'Taking every '+cols+'th byte reads duration, orientation, grip and position codes. A zero x selects a pixel lookup. The two policy versions store these fields in different orders.',
      '每隔 '+cols+' 字节读取一项，得到时长、朝向、开合和位置编码。x 为零时从图像定位。两版程序的字段顺序不同。'],
    ['Locate a target in RGB','用 RGB 定位目标',
      'The five bytes at y specify a crop, offsets and threshold. A single colour channel selects pixels with unsigned byte arithmetic. Their mean row and column determine the target. Click RGB for the actual pixels.',
      '从 y 处取五个字节，确定裁框、偏移和阈值。对单个颜色通道按无符号字节规则筛选，取平均行列计算目标。点 RGB 可查看实际像素。'],
    ['Return the action','输出动作',
      'XYZ errors saturate at ±58.5 mm and are divided by 65. Next are three rotation commands and a gripper sign. These seven values enter the operational-space controller.',
      'XYZ 误差限制在 ±58.5 毫米后除以 65，接着是三个旋转指令和一个夹爪符号。这七个数传入操作空间控制器。'],
    ['Set a Cartesian goal','设置末端目标',
      'robosuite scales the first six normalized commands and adds them to the current end-effector pose once per control interval.',
      '每拍开始时，robosuite 将前六个归一化指令按比例转换，在当前末端位姿上设置新目标。','sim.py'],
    ['Compute joint torques','计算关节力矩',
      'At 500 Hz the controller reads robot dynamics and tracks the goal. This row groups its 25 calls for one action and shows the final clipped torque on joint 1.',
      '控制器以 500 Hz 读取动力学信息并追踪目标。此处合并同一拍的 25 次调用，显示最后一次限幅后的第一个关节力矩。','sim.py'],
    ['Advance contacts','推进接触仿真',
      'Each torque update is followed by one 2 ms MuJoCo step. The scene advances once for the group of 25. The simulation clock includes 0.5 s of settling.',
      '每次更新力矩后，MuJoCo 推进 2 毫秒。画面显示本拍 25 次交替计算后的状态。仿真计时包含起始的 0.5 秒静置。','sim.py'],
    ['Test the book origin','判定书的参考点',
      'LIBERO tests the book body origin against a box. The lower face sits 70.46 mm below the target centre. A vertical book can rest on the floor with its origin below this limit. The dot marks that origin.',
      'LIBERO 判断书本刚体原点是否在目标框中。下界比目标中心低 70.46 毫米。直立的书可能落在格底，参考点却低于下界。圆点标出该参考点。','sim.py'],
    ['Measure the fingers','测量夹爪开度',
      'Subtract the two finger coordinates. A gap strictly greater than 70 mm counts as open.',
      '两侧手指的坐标相减得开度，必须严格大于 70 毫米才满足松开条件。','sim.py'],
    ['Inspect physical support','查看物理接触',
      'A separate contact check asks whether the book touches the caddy floor and nothing outside the caddy. It helps explain differences with the point test.',
      '额外检查书是否碰到收纳盒底板，且没有接触盒外物体。这个独立指标用来解释实际落位和点判定的差别。','sim.py'],
    ['Count recent passes','统计最近通过数',
      'Count ticks in the trailing window that satisfy both containment and release. Only the final ten ticks decide the trial.',
      '统计最近十拍同时满足入框和松开的次数。只有最后十拍决定本局结果。','run.py'],
    ['Score all 520 actions','完整判分',
      'Pass requires the book origin inside the slot and the fingers open throughout the final 0.5 seconds. This is the sustained score from the upstream shifted-layout test.',
      '最后 0.5 秒书的参考点必须始终在格内，且夹爪保持张开。这是上游随机布局实验的持续成功标准。','run.py']
  ];
  return rows.map(([en,zh,a,b,file],k)=>[k+1,t(en,zh),t(a,b),file||policy]);
}
const vector=(v,n)=>v.map(x=>x.toFixed(n)).join(' ');
export const margin=r=>r.ref[2]+70.46;
export const signed=x=>(x>=0?'+':'')+x.toFixed(2);
export function label(k,t,version){
  const phases=[[33,'Reach for the book','移向书本'],[65,'Descend','下降'],[85,'Close fingers','合拢夹爪'],
    [version===990?112:110,'Lift the book','提书'],[157,'Move to the caddy','移向收纳盒'],[185,'Lower the book','放入后格'],
    [205,'Open fingers','张开夹爪'],[250,'Withdraw','抬起夹爪'],[510,'Let the book settle','等待静置'],[520,'Check the last 10 ticks','检查最后十拍']];
  const [,en,zh]=phases.find(a=>a[0]>k);return t(en,zh);
}
export function value({pos,row:r,capture,bytes},t,version){
  switch(pos){
    case 1:return capture.author?t('Published RGB','作者原帧'):t('Native RGB + noise','原生 RGB + 噪声');
    case 2:return bytes+' B';
    case 3:return 'q₁ '+r.joints[0].toFixed(4)+' rad';
    case 4:return '88 − 203.5j';
    case 5:return vector(r.tool,1)+' mm';
    case 6:return 'j = '+r.first;
    case 7:return 't = '+r.k+' → j = '+r.j;
    case 8:return (version===994?[0,1,2,4,5,6,3].map(i=>r.slot[i]):r.slot).join(' ');
    case 9:return vector(r.xy,1)+' mm';
    case 10:return vector(r.action,2);
    case 11:return vector(r.goal.map(x=>x*1000),1)+' mm';
    case 12:return 'τ₁ '+r.tau[0].toFixed(2)+' N·m';
    case 13:return r.time.toFixed(3)+' s';
    case 14:return (r.hit?t('Inside','框内'):t('Outside','框外'))+' · '+signed(margin(r))+' mm';
    case 15:return r.gap.toFixed(2)+' mm';
    case 16:return (r.outline&1)&&!(r.outline&4)?t('On floor','触底'):t('Unsupported','未独立触底');
    case 17:return r.held+' / '+Math.min(r.k+1,10);
    case 18:return r.passed?t('Pass','通过'):t('Miss','未过');
  }
}
