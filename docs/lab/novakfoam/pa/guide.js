import {order,statements} from './source-map.js';
import {f,vec,leg,verdict} from '../guide.js';

const stage=(name,t)=>({
  rise:t('Raise','抬臂'),orient:t('Turn wrist','转动手腕'),above:t('Over the pick','对准抓点'),
  test_lift:t('Test lift','试提'),clear:t('Clear the mat','离开垫面'),return:t('Move back','移回'),
  unload:t('Unload','卸压'),open_in_place:t('Open here','原地松手')
})[name]||leg(name,t);

export function guide(t){
  const tips={
    model:[t('Set up the two letters','设置两个字母'),
      t('The seed sets the initial poses, foam density and friction. Simulation also varies mat height, camera alignment, glare, backlash and joint offsets.',
        '种子决定开局位姿、泡棉密度和摩擦。仿真同时扰动垫面高度、相机对齐、照明、齿隙和关节偏置。')],
    start:[t('Park the arm','停靠机械臂'),
      t('Start at the six calibrated angles. Let contacts settle for 200 steps of 2 ms before the first exposure.',
        '从标定的六个关节角出发，先执行 200 步，每步 2 毫秒，待接触稳定后再拍照。')],
    exposure:[t('Read the overhead camera','读取俯视相机'),
      t('The camera renders the current scene at 1280 × 720. The simulator shifts the image, varies light across the mat and changes white balance. The policy gets these pixels.',
        '用当前场景渲染 1280 × 720 像素图。仿真器扰动位置、明暗分布和白平衡，策略读取处理后的图像。')],
    colors:[t('Find colored regions','寻找颜色区域'),
      t('Rectify the mat at 1 mm per pixel. Threshold hue, saturation and brightness for red P and yellow A. Morphology removes specks and joins broken edges. Count connected regions before testing shape.',
        '按每像素 1 毫米校正垫面。用色相、饱和度和亮度分出红 P 与黄 A，去噪补边后统计连通域。')],
    fit:[t('Fit a letter template','套合字母模板'),
      t('Rotate a 144 × 144 binary template, then refine its angle, scale and position. White shows overlap with the observed mask. A score below 0.58 cannot be accepted.',
        '转动 144 × 144 二值模板，再细化角度、大小和位置。白色表示与实测掩膜重合的区域。重合率低于 0.58 时舍弃。')],
    letters:[t('Keep unambiguous detections','保留唯一匹配'),
      t('Each color must yield exactly one accepted hit. A detection holds the center in millimeters, yaw in degrees, overlap, scale and pixel count.',
        '每种颜色只能有一个合格候选。记录中心毫米坐标、角度、重合度、缩放比例和像素数。')],
    plan:[t('Choose a pick and destination','选择抓点与落点'),
      t('Session.next_move compares direct moves with temporary placements. It checks clearance, reach, joint limits and earlier failed picks. A missing letter, stalled progress or a solved layout can end the loop.',
        'Session.next_move 比较直接搬运和临时腾挪，检查间距、可达性、关节限位和失败过的抓点。漏检、无进展或已达标都可能停止规划。')],
    targets:[t('Read the joint targets','读取关节目标'),
      t('The selected move contains 14 named waypoints. Each specifies five arm angles and the jaw angle. The test lift checks the grip before the arm carries the foam across the mat.',
        '所选动作有 14 个路点，每个含五个臂关节角和一个夹爪角。先试提，确认夹持后才横移。')],
    fault:[t('Weaken the first grip','减弱第一次夹持'),
      t('A slip layout limits the first close to ±0.001 N·m. This perturbation belongs to the environment. The policy learns about failure through encoder position and motor load.',
        '滑脱开局把首次闭合力矩限制为 ±0.001 N·m。扰动由环境施加，策略通过编码器和负载感知失败。')],
    stage:[t('Prepare a motion segment','准备一段动作'),
      t('Select speed and hold time by stage. On each moving axis the direction determines which side of the simulated backlash applies.',
        '按阶段选速度与保持时长。每个活动轴的方向决定模拟齿隙偏差的正负。')],
    command:[t('Send a motor command','发送电机指令'),
      t('Interpolate the six angles with a cubic curve at 50 Hz. Convert the jaw command and apply bias, backlash and sag. Clip the result to joint limits. The Joints view shows target and measured angles.',
        '以 50 Hz 对六个角做三次插值。换算夹爪指令，叠加偏置、齿隙与下垂，再按关节限位截断。关节视图可比较目标与实测。')],
    motion:[t('Advance the rigid bodies','推进刚体仿真'),
      t('MuJoCo holds that command for ten steps of 2 ms. Friction and contacts determine how the letters move. The arm view uses the resulting body transforms.',
        'MuJoCo 保持该指令十个物理步，每步 2 毫秒。摩擦和接触决定字母如何移动，左侧显示算出的刚体位姿。')],
    trim:[t('Correct joint sag','补偿关节下垂'),
      t('Above the pick, use 92% of the measured tracking error on shoulder, elbow and wrist pitch. Limit each correction to ±0.022 radians and update the remaining waypoints.',
        '抓点上方按肩、肘、腕俯仰跟踪误差的 92% 修正后续路点，每轴限幅 ±0.022 弧度。')],
    relieve:[t('Check for excess pressure','检测过压'),
      t('Estimate tip height from the encoders on descent. A mismatch of 0.75 mm or more triggers a small upward correction, capped at 3.2 mm.',
        '下降时通过编码器估算指尖高度。偏差达到 0.75 毫米就上调，修正量最多 3.2 毫米。')],
    contact:[t('Test the grip','检验夹持'),
      t('Check both jaw position in encoder ticks and motor load. The opening must fit the selected stroke and the load must reach 50 units. A failed early test triggers a release and retreat.',
        '同时检查夹爪编码器刻度和电机负载。开口要符合选中笔画的宽度，负载至少 50。若早期失败，机械臂会卸力并退回。')],
    restore:[t('Restore the jaw limits','恢复夹爪力矩'),
      t('Restore ±0.48 N·m before the empty-release sequence. The next attempt can use another grasp without the artificial limit.',
        '在空抓回退前恢复 ±0.48 N·m，下一次可以正常尝试其他抓点。')],
    update:[t('Learn from the next photo','读下一张照片并更新'),
      t('Compare the before and after detections. Record failed picks and stalled attempts. A precise final placement can adjust the next target from the observed residual.',
        '比较搬运前后两次检测，记录失败的抓点和停滞次数。最终放置较准时，还能用观测残差为下次修正目标。')],
    rest:[t('Test stability','检查稳定性'),
      t('Advance another 0.1 seconds. Every fourth interval take a camera reading and an independent physical measurement. Five samples cover 1.6 seconds.',
        '再推进 0.1 秒，每四段记录图像和独立物理真值。五次采样共覆盖 1.6 秒。')],
    visual:[t('Score the five camera readings','检查五组视觉结果'),
      t('Each estimate must put P left of A, with positive clearance, centers within 25 mm and angles within 18°. Maximum drift must stay within 4 mm and 4°.',
        '每次都要 P 左 A 右、间距为正，中心误差不超过 25 毫米、角误差不超过 18°，全程漂移不超过 4 毫米和 4°。')],
    truth:[t('Check simulator poses separately','独立检查仿真位姿'),
      t('The evaluator applies the same test to actual body poses. The planner never reads those poses.',
        '评测器还用实际刚体位姿独立执行相同判据，规划器不会读取这些位姿。')],
    verify:[t('Combine the checks','合并验收结果'),
      t('The two tests must both pass. Every letter must lie flat and within 3 mm of the perturbed mat height at all five measurements.',
        '两套检查必须都通过。五次采样时每个字母都要平放，与扰动后的垫面高度相差小于 3 毫米。')],
    done:[t('Report this attempt','返回本局结果'),
      t('The record keeps every attempted move, measured grip and final error. The 20-run comparison includes failed layouts.',
        '保留每次搬运尝试、夹持读数与最终误差。20 局对照也包含失败开局。')]
  };
  return order.map((name,i)=>[i+1,...tips[name],statements[name][0]]);
}

const grip=(e,t)=>e.held?t('Gripped','已夹持'):t('Lost grip','未夹住');
const error=(d)=>d?f(d[0])+' mm / '+f(d[1])+'°':'—';
const score=(s,t)=>verdict(s.pass,t)+' · P '+error(s.errors_mm_deg?.P)+' · A '+error(s.errors_mm_deg?.A);

export function describe(e,t){
  switch(e.kind){
    case 'model':return 'μ P '+f(e.friction.P,3)+' · A '+f(e.friction.A,3);
    case 'start':return '200 × 2 ms';
    case 'exposure':return '#'+e.frame+' · '+e.size[1]+' × '+e.size[0];
    case 'colors':return e.letter+' · '+e.pixelsKept+' px';
    case 'fit':return e.letter+' · '+f(e.yaw)+'° · IoU '+f(e.overlap,3);
    case 'letters':return Object.entries(e.found).map(([k,x])=>k+' '+f(x.yaw)+'°').join(' · ')||t('No match','无匹配');
    case 'plan':return e.plan?e.plan.label+' #'+e.plan.slot+' → '+vec(e.plan.dst.slice(0,2),1)+' mm':t('Stop planning','结束规划');
    case 'targets':return e.targets.length+' × 6 · z '+f(e.z)+' mm';
    case 'fault':case 'restore':return '±'+f(e.limit[1],3)+' N·m';
    case 'stage':return stage(e.stage,t)+' · '+e.steps+' + '+e.hold;
    case 'command':return vec(e.ctrl,3);
    case 'motion':return vec(e.pose.q.slice(0,6),3);
    case 'trim':return vec(e.adjust,4)+' rad';
    case 'relieve':return 'Δz '+f(e.relief,2)+' mm';
    case 'contact':return grip(e,t)+' · '+e.ticks+' · '+t('load ','负载 ')+e.load;
    case 'update':return e.letter+' · '+(e.missed?t('Retry','需重试'):error([e.shift,e.turned]));
    case 'rest':return f(e.hold*.1)+' / 1.6 s';
    case 'visual':case 'truth':return score(e.score,t);
    case 'verify':return verdict(e.passed,t);
    case 'done':return verdict(e.result.pass,t)+' · '+e.result.moves+' '+t('moves','次搬运');
  }
  return '—';
}
export function labels({e,plan,stage:part},t){
  switch(e.kind){
    case 'model':return [t('P left · A right','P 左 A 右'),t('Mat height ','垫面高度 ')+f(e.mat,2)+' mm'];
    case 'start':return [t('Arm parked','机械臂就位'),t('Foam settles for 0.4 s','泡棉静置 0.4 秒')];
    case 'exposure':return [t('Take a photo','拍照观察'),t('Overhead camera','俯视相机')+' · 1280 × 720'];
    case 'colors':return [e.letter+' · '+t('Color mask','颜色掩膜'),e.pixelsKept+' px'];
    case 'fit':return [e.letter+' · '+f(e.yaw)+'°',t('Template overlap ','模板重合率 ')+f(e.overlap*100)+'%'];
    case 'letters':return [Object.keys(e.found).length+' / 2 · '+t('Detected','已识别'),describe(e,t)];
    case 'targets':return [e.targets.length+' '+t('waypoints','个路点'),t('Pick height ','抓取高度 ')+f(e.z)+' mm'];
    case 'fault':return [t('Force a slip','模拟滑脱'),t('Jaw limited to ','夹爪限幅 ')+describe(e,t)];
    case 'restore':return [t('Empty release','空抓回退'),t('Jaw restored to ','恢复力矩至 ')+describe(e,t)];
    case 'trim':return [t('Correct pitch','补偿俯仰'),describe(e,t)];
    case 'relieve':return [t('Relieve pressure','检查过压'),describe(e,t)];
    case 'contact':return [grip(e,t),e.ticks+' '+t('ticks · load ','刻度 · 负载 ')+e.load];
    case 'update':return [e.letter+' · '+(e.missed?t('Discard this pick','排除该抓点'):t('Check placement','检查放置')),
      e.missed?t('Missed picks ','已排除抓点 ')+e.tries:t('Travel ','位移 ')+error([e.shift,e.turned])];
    case 'rest':return [t('Check drift','检查漂移'),describe(e,t)];
    case 'visual':case 'truth':return [e.kind==='visual'?t('Vision','视觉判定'):t('Physics','真值判定'),describe(e,t)];
    case 'verify':return [t('Final checks','最终验收'),t('Vision ','视觉 ')+verdict(e.vision.pass,t)+' · '+t('Physics ','真值 ')+verdict(e.physical.pass,t)];
    case 'done':return [verdict(e.result.pass,t),e.result.moves+' '+t('moves','次搬运')+' · '+t('Flat ','平放 ')+verdict(e.result.flat,t)];
  }
  if(!plan)return [t('No next move','无下一步'),t('Check stability','检查稳定性')];
  return [plan.label+' · '+(part?stage(part,t):plan.stage?t('Make space','腾位置'):t('Align','对齐')),
    e.kind==='motion'?t('Jaw ','夹爪 ')+f(e.load,3)+' N·m':describe({kind:'plan',plan},t)];
}
