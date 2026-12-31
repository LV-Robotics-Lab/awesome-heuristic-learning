// These rows index suspension points, including calls inside the pick loop.
// Policy text and per-expression source locations remain in Original.
export function script(t,rule){
  const rows=[
    ['sense','depth, _, f, eye, R = io.sense(camera)',t(
      'The wrist takes a 960 × 540 depth image in meters. The focal length f, eye and R calibrate the view. Only the scorer sees object identities. Click the inset to inspect the latest frame.',
      '腕部相机采一张 960 × 540 深度图，单位为米。焦距 f、eye、R 用于标定。只有评测器知道物体身份。点击小图查看最近一帧。')],
    ['patches','Z, count = ndimage.label(filtered)',t(
      'Back-project depth, reject the desk and bin, then connect neighboring pixels. The colored regions in the inset are the program’s own groups. One object may split into several groups.',
      '把深度反投影到桌面坐标系，去掉桌面和箱子，再连接相邻像素。小图中每个彩色区域都是程序算出的分组，一个物体可能分成几组。')],
    ['clouds','clouds = X(io, camera, hidden)',t(
      'Reject small groups and record the proposed drop target. The floor cutoff is derived from this frame. Double-check the points in the top view below.',
      '过滤小分组并更新投放目标。去除桌面的高度阈值来自这一帧。下方俯视图能查看参与计算的点。')],
    ['rank',rule===2?'s=lambda n,r:min(n)':'s=lambda n,r:min(r*r/~n)',rule===2?t(
      'Comparison with rule 2. The single changed line prefers the larger of the minimum point counts. It does not use distance. Values are from this run.',
      '规则 2 对照仅替换这一行。取两侧点数中的较小值，越大越好。距离不参与排名。数值来自本次实际计算。'):t(
      'Line 149 is the 24-byte score. n is a signed integer pair, so ~n equals −(n+1). For each finger divide squared distance by one plus support. The higher cost determines the pair. One pause groups the calls for this cloud and shows the top-ranked pair.',
      '第 149 行是 24 字节评分。n 是有符号整数对，~n 等于 −(n+1)。对每根手指，用距离平方除以支撑点数加一，较大值决定整对代价。一个停点汇总这一片点云的全部评分，显示第一名的两侧数值。')],
    ['offer','for grip in w(cloud):',t(
      'The generator tested 45 orientations and 17 offsets. It splits strips wherever a gap exceeds 12 mm. The loop tries up to the best 48 in ascending cost order.',
      '生成器试算 45 个朝向和 17 个偏移，遇到超过 12 毫米的间隔就分段。循环按代价从低到高，至多检查前 48 个方案。')],
    ['skip','continue  # rank, height or tilt',t(
      'This candidate has already been tried nearby, conflicts with a neighboring cloud, or needs too much tilt. The output names the executed branch.',
      '这个方案在附近已尝试过、与其他点云冲突，或需要过大的倾角。输出标明实际触发的分支。')],
    ['pose','pose = arm.F(xy, axis, tip, height, gap, q)',t(
      'Try a finger direction and opening from the cloud. Inverse kinematics searches for a grasp, an approach and a lifted pose. xy is the proposed pinch point on the desk.',
      '从点云提出夹取方向和开口，通过逆运动学寻找夹取、接近和抬升姿势。xy 是候选夹取中心的桌面坐标。')],
    ['clear_fingers','free = arm.G(others, pose, gap)',t(
      'Test whether either finger would hit a different group of depth points. A failed check returns to the next proposal.',
      '检查两指是否会扫到其他点云。未通过就尝试下一个方案。')],
    ['delivery','drop = arm.I(target, offset, up)',t(
      'Find a release pose over the bin. Account for how far the center is from the fingers and for the height of objects already inside.',
      '求箱子上方的松手姿势，同时考虑物体中心相对夹爪的偏移和箱内堆放高度。')],
    ['safe','safe = arm.E(path, gap)',t(
      'Reject paths that collide in the calibrated arm model. That model contains the bin and the arm, without the loose objects.',
      '在标定模型中检查路径是否碰撞。模型有手臂和箱子，没有桌上散放的物体。')],
    ['sweep','path = arm.H(xy, axis, distance)',t(
      'If no grip fits, a push can separate an object from the bin. This fallback runs only on that branch.',
      '找不到可行夹取时，尝试把物体推离箱壁。这一步只在该分支执行。')],
    ['start_attempt','io.start_attempt(group, grip)',t(
      'Register the pixels, opening and grasp rule. The object name in the viewer comes from an independent scorer and never goes back into the policy.',
      '登记像素、夹爪开口和抓取规则。画面中的物体名称由独立评测器给出，策略读不到它。')],
    ['phase','io.phase(name)',t(
      'The motion routine labels the move about to start. An approach leads to a second wrist measurement before the fingers descend.',
      '运动函数标记即将开始的动作。接近物体之后，夹爪下探之前，腕部相机会再测一次。')],
    ['target','ctrl = rest if holding else start + smooth(t) * delta',t(
      'v.K uses 10t³ − 15t⁴ + 6t⁵ to interpolate seven joints and the two fingers. v.J sends a constant target. q₀ is the base angle, gap is the requested opening.',
      'v.K 用 10t³ − 15t⁴ + 6t⁵ 插值七个关节和两根手指。v.J 保持目标不动。q₀ 是基座角度，gap 是目标开口。')],
    ['step','state = io.tick(ctrl, steps)',t(
      'MuJoCo advances at 1 ms per step and returns nine joint positions. Long holds are shown in batches of up to 20 steps. Contact and friction determine whether the object follows the gripper.',
      'MuJoCo 每步推进 1 毫秒，返回九个关节位置。长时间保持分成每批最多 20 步显示。物体是否跟随手臂由接触与摩擦决定。')],
    ['mismatch_mm','io.report(mismatch_mm=round(error * 1000, 2))',t(
      'Compare the proposed grip with the closer view. Project nearby points into the new camera and take the 55th percentile of the retained depth residuals. The test requires over 40 points.',
      '用近距离点云复核抓取点。把附近的点投影到新视角，保留深度残差大于 −6 毫米的点。有效点超过 40 个时取第 55 百分位。')],
    ['cancel','if error > .006: io.report(cancel="view changed")',t(
      'Above 6 mm the arm returns home to scan again. This counts as a replan before finger closure. Step once to see the retreat command.',
      '偏差超过 6 毫米时，手臂退回原位重扫。这是在闭爪前重新规划。单步查看下一条撤回指令。')],
    ['measured','io.report(measured=round(gap * 1000, 2))',t(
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
    title:t('Why choose this grip?','为什么夹在这里？'),
    summary:t('One Python function ranks two-finger grips from wrist depth. The planner then checks reach and collisions. The trace follows the compact controller at real calls and branch points. The final two rows belong to the evaluator.',
      '程序用腕部深度图为双指夹取方案排序，再检查能否到达以及是否碰撞。逐行执行跟随真实的调用和分支，原始代码同步定位紧凑版 Python 表达式。最后两行为评测器。'),
    notes:rows.map(x=>x[2])},emit};
}
