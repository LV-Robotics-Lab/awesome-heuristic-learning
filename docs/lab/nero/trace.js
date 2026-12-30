// These rows index suspension points, including calls inside the pick loop.
// Policy text and per-expression source locations remain in Original.
export function script(t){
  const rows=[
    ['sense','depth, K, eye, R = wrist.sense()',t(
      'The wrist takes one 960 × 540 depth image in meters. K, eye and R calibrate the view. Only the scorer sees object identities. Click the inset to inspect the latest frame.',
      '腕部相机采一张 960 × 540 深度图，单位为米。K、eye、R 用于标定。只有评测器知道物体身份。点击小图查看最近一帧。')],
    ['patches','groups = patches(depth, K, eye, R, bin)',t(
      'Back-project depth, reject the desk and bin, then connect neighboring pixels. The colored regions in the inset are the program’s own groups. One object may split into several groups.',
      '把深度反投影到桌面坐标系，去掉桌面和箱子，再连接相邻像素。小图中每个彩色区域都是程序算出的分组，一个物体可能分成几组。')],
    ['pose','pose = arm.pose(xy, axis, tip, height, gap, q)',t(
      'Try a finger direction and opening from the cloud. Inverse kinematics searches for a grasp, an approach and a lifted pose. xy is the proposed pinch point on the desk.',
      '从点云提出夹取方向和开口，通过逆运动学寻找夹取、接近和抬升姿势。xy 是候选夹取中心的桌面坐标。')],
    ['clear_fingers','free = arm.clear_fingers(others, pose, gap)',t(
      'Test whether either finger would hit a different group of depth points. A failed check returns to the next proposal.',
      '检查两指是否会扫到其他点云。未通过就尝试下一个方案。')],
    ['protected','drop = arm.protected(bin, offset, up, pick, cloud)',t(
      'For a large sideways offset at a lip, look for a guarded route past the edge of the bin.',
      '夹住边缘且横向偏移很大时，尝试避开箱沿的放置路径。')],
    ['delivery','drop = arm.delivery(bin, offset, crowded)',t(
      'Find a release pose over the bin. Account for how far the center is from the fingers and for the height of objects already inside.',
      '求箱子上方的松手姿势，同时考虑物体中心相对夹爪的偏移和箱内堆放高度。')],
    ['safe','safe = arm.safe(path, gap)',t(
      'Reject paths that collide in the calibrated arm model. That model contains the bin and the arm, without the loose objects.',
      '在标定模型中检查路径是否碰撞。模型有手臂和箱子，没有桌上散放的物体。')],
    ['sweep','path = arm.sweep(xy, axis, height)',t(
      'If no grip fits, a push can separate an object from the bin. This fallback runs only on that branch.',
      '找不到可行夹取时，尝试把物体推离箱壁。这一步只在该分支执行。')],
    ['start_attempt','io.start_attempt(group, grip)',t(
      'Register the pixels, opening and grasp rule. The object name in the viewer comes from an independent scorer and never goes back into the policy.',
      '登记像素、夹爪开口和抓取规则。画面中的物体名称由独立评测器给出，策略读不到它。')],
    ['phase','io.phase(name)',t(
      'The motion routine labels the move about to start. An approach leads to a second wrist measurement before the fingers descend.',
      '运动函数标记即将开始的动作。接近物体之后，夹爪下探之前，腕部相机会再测一次。')],
    ['target','ctrl = rest if holding else start + smooth(t) * delta',t(
      'Motor.move uses 10t³ − 15t⁴ + 6t⁵ to interpolate seven joints and the two fingers. Motor.hold sends a constant target. q₀ is the base angle, gap is the requested opening.',
      'Motor.move 用 10t³ − 15t⁴ + 6t⁵ 插值七个关节和两根手指。Motor.hold 保持目标不动。q₀ 是基座角度，gap 是目标开口。')],
    ['step','state = io.tick(ctrl, steps)',t(
      'MuJoCo advances at 1 ms per step and returns nine joint positions. Long holds are shown in batches of up to 20 steps. Contact and friction determine whether the object follows the gripper.',
      'MuJoCo 每步推进 1 毫秒，返回九个关节位置。长时间保持分成每批最多 20 步显示。物体是否跟随手臂由接触与摩擦决定。')],
    ['mismatch_mm','io.report(mismatch_mm=error)',t(
      'Compare the proposed grip with the closer view. The error is the 55th percentile of nearest-neighbor distances in meters, displayed in millimeters.',
      '用近距离点云复核抓取点。误差取最近邻距离的第 55 百分位，显示时把米换算成毫米。')],
    ['cancel','if error > .016: io.report(cancel="view changed")',t(
      'Above 16 mm the arm returns home to scan again. This counts as a replan before finger closure. Step once to see the retreat command.',
      '偏差超过 16 毫米时，手臂退回原位重扫。这是在闭爪前重新规划。单步查看下一条撤回指令。')],
    ['measured','io.report(measured=state[7] - state[8])',t(
      'After closing, subtract finger positions to get the actual opening. A solid object can keep the fingers apart even when the target gap is just 0.4 mm.',
      '闭爪后，两指位置之差是实际开口。即使目标开口只有 0.4 毫米，夹住的物体也会撑开手指。')],
    ['abort','if gap < .0012: io.report(abort="empty")',t(
      'After lifting, a gap below 1.2 mm triggers a return home instead of a transfer.',
      '抬起后若两指相距不足 1.2 毫米，程序判定空抓，直接回到原位。')],
    ['release','io.report(release=io.now)',t(
      'Record the release time. Both pads must support the object for at least 99% of the carry. A release over the opening alone cannot earn a successful score.',
      '记录松手时刻。搬运时两侧指垫同时接触物体的时间需达到 99%，在箱口上方松手只是成功条件之一。')],
    ['finish_attempt','io.finish_attempt()',t(
      'Close the record for this attempt. The next pass scans from the current physical scene, including any displaced objects.',
      '本次尝试记录结束。下一轮按桌面当前状态重新扫描，包括刚刚被撞开的物体。')],
    ['settle','world.step(last_target)',t(
      'The evaluator keeps the final commands for at least 2.5 seconds so objects can roll, settle or fall back out.',
      '程序返回后，评测器保持最后一条指令至少 2.5 秒，让物体滚动、静止，或掉出箱子。')],
    ['score','result = audit(carry, containment, drift)',t(
      'The independent evaluator checks each transport and samples the full geometry in the bin 26 times over the last half second. This is simulation evidence only.',
      '独立评测器核对搬运过程，并在最后半秒内对箱内物体的完整几何体采样 26 次，检查边界和漂移。结果仅针对仿真。')]
  ];
  const ids=new Map(rows.map(([id],n)=>[id,n]));
  function emit(key,value,hold=0){
    const line=ids.get(key);
    if(line==null)throw Error('Unknown NERO event '+key);
    return {line,value,hold};
  }
  return {lines:rows.map(x=>x[1]),guide:{
    title:t('What changed between scans?','两次扫描间发生了什么？'),
    summary:t('NERO clears a desk with a depth camera on its wrist. Watch the point groups, then the grip check. Live trace follows calls as they return. Original follows the corresponding expression in Python.',
      'NERO 用腕部深度相机收拾桌面。先看点云如何分组，再看夹取前的复核。逐行执行按真实调用返回顺序显示，原始代码同步定位 Python 表达式。'),
    notes:rows.map(x=>x[2])},emit};
}
