import {start} from './run.js';
import {settings} from './trials.js';

function guideFor({task,revision},t){
  const early=revision==='v1',pushed=task!=='plain',second=early?201:207;
  const title=t('Two images to spell JEPA','用两帧图像拼出 JEPA');
  const summary=t(
    'At cycle 51 the program looks for J and A. At cycle '+second+' it looks for E and P. It knows the possible push windows. Between images the arms follow queues without visual feedback. Switch versions on the same start to inspect the 120 ms timing change.',
    '程序在第 51 拍观察 J 和 A，在第 '+second+' 拍观察 E 和 P。程序预先知道可能发生推移的时间窗，两次观察之间双臂按队列执行。切换版本，可在同一起点比较 120 毫秒的时差。');
  const rows=[
    ['need','read = ctrl.need()',t(
      'At 50 Hz, Python t starts at 0 and the trace counts cycles from 1. Only t = 51 and '+second+' request RGB. The controller receives no task label, object poses or force measurements.',
      '每秒 50 拍。Python 的 t 从 0 开始，执行轮数从 1 开始。只有 t = 51 和 '+second+' 时请求图像。程序拿不到任务标签、物体位姿或外力读数。')],
    ['view','I = camera.view(d)',t(
      'eye.py moves the camera along a path chosen by the seed. Render the current scene at 1280 × 840. The numbers show the image number, azimuth and elevation. The inset can show the exact RGB input.',
      'eye.py 根据种子生成移动相机轨迹。以 1280 × 840 渲染当前场景。数值为图像序号、方位角和俯仰角，可在小窗查看原始 RGB 输入。')],
    ...(early?[
      ['init','queue = [previous] * 51',t('On the first call v1 queues 51 identical home positions.',
        'v1 首次调用时将初始关节位置重复放入队列 51 次。')]
    ]:[]),
    ['pair',early?'ids = (0,3) if t==51 else (1,2)':'ids = pairs[t]',t(
      'Policy.command chooses a pair from its own clock. The left arm takes the first letter of the pair. Both arms use the same image.',
      'Policy.command 依据自身时钟选定两个字母。左臂取第一个，右臂取第二个，双臂共用一帧图像。')],
    ['desk','m = (R>137) & (R<153) & (B>158)',t(
      'Inside observe, count all pixels that pass the red and blue tests. The inset samples this mask every third pixel for display. Fitting uses the full mask.',
      'observe 统计红蓝通道均满足条件的像素。小窗每隔三个像素显示一个采样点，程序使用完整掩膜拟合。')],
    ['extreme','q = four_extrema(m)',t(
      'Find the four extremes along the image diagonals. These rough corners identify edge neighborhoods. The trace shows the first corner in pixels.',
      '沿图像的两条对角线找四个极值点，大致定位桌边。读数是第一个角点的像素坐标。')],
    ['edge','l, h = polyfit(u[k], v[k], 1)',t(
      'Collect the outermost points within 3 px of the rough edge. Fit a straight line. Each of four calls reports the edge index and inlier count.',
      '取距初估边线 3 像素内的最外侧点并拟合直线。四次拟合逐次显示边号及参与拟合的像素数。')],
    ['corners','p = intersect(lines)',t(
      'Intersect adjacent lines in homogeneous coordinates. The fitted quadrilateral in the inset shows the measured corners.',
      '在齐次坐标中求相邻边线的交点。小窗中的四边形显示实测桌角。')],
    ['matrix','H = homography(A, p.ravel())',t(
      'Solve eight equations using the 1220 × 840 mm tabletop. The first row of the resulting planar projection appears here.',
      '利用 1220 × 840 毫米桌面建立八个方程，读数为求出的平面投影矩阵首行。')],
    ['top','H = raise_plane(H, 24)',t(
      'Use the cross product of the two table axes to shift the projection up to the top of each letter, 24 mm above the tabletop.',
      '由桌面两轴的叉积求法向，将投影平面升高 24 毫米，对准字母顶面。')],
    ...(!early?[
      ['inverse','inv = inv(H)',t(
        'Invert once per image. Both letters reuse this matrix. In v1 each letter triggers a separate inverse.',
        '每帧求逆一次，两个字母共用此矩阵。v1 会逐个字母求逆。')],
      ['groups','masks = classify(R, G, B)',t(
        'Apply the four RGB rules together. Counts follow J, E, P, A. Only the active pair is measured for motion.',
        '一次应用四条 RGB 阈值规则。数值顺序是 J、E、P、A，只有当前一对字母进入动作计算。')]
    ]:[]),
    ['mask','y, x = where(mask[i])',t(
      'Select the current letter by color. Each displayed point comes from the coordinates returned by NumPy.',
      '按颜色挑出当前字母。高亮点取自 NumPy 实际返回的像素坐标。')],
    ['project',early?'z = project(inv(H), x, y)':'z = project(inv, x, y)',t(
      'Map every selected pixel to the letter plane. The trace shows the mean position in millimeters, before the grasp correction.',
      '将所选像素投影到字母顶面。读数为应用抓取修正前的平均坐标，单位为毫米。')],
    ['box','a = angles[(w*h + penalty).argmin()]',t(
      'For E, P and A try 301 candidate angles at 0.01 rad intervals. Favor a small upright bounding box. Here the chosen angle is converted to degrees.',
      '对 E、P、A 以 0.01 弧度为步长尝试 301 个角度，偏好面积小而直立的包围框。读数为选出的角度。')],
    ['axis','a = principal_axis(z)',t(
      'For J use the direction of the second complex moment and the program’s fixed angular correction.',
      'J 的分支使用二阶复矩的方向和程序设定的固定角度修正。')],
    ['pose','yield grasp, a, goal_y',t(
      'Apply the letter-specific offset. The cross marks the resulting grasp, projected back to the image. Values give X, Y and yaw. The right arm’s pose is computed after planning the left arm.',
      '应用各字母的固定偏移。十字标出抓取点在图像上的投影。读数为 X、Y 和偏航角。左臂规划完毕才会计算右臂的抓取点。')],
    ['segment','path.append(joints(s, p))',t(
      'Each pause follows one segment of smooth interpolation and analytic inverse kinematics. The values show the letter, cumulative targets and final hand height. Calls counts each joints evaluation.',
      '每次暂停对应一段平滑插值和解析逆运动学求解。读数为字母、累计目标数和末端高度。调用图统计每次 joints 求解。')],
    ['queue',early?'queue = [l+r for l,r in zip(*arms)]':'queue = (l+r for l,r in zip(*arms))',t(
      'Combine the two 150-target paths in arm order. v1 builds a list. The final program generates each pair on demand.',
      '依次合并双臂各 150 个目标。v1 建立列表，最终版在取用时才拼接左右臂目标。')],
    ['target',early?'q = pop_or_hold(queue)':'q = next(queue, previous)',t(
      'Take the next target, or keep the previous pose if the queue is empty. The two numbers are base angles in radians.',
      '取出下一组目标。若队列已空，就保持上次的姿态。读数为双臂基座角，单位是弧度。')],
    ['batch','out = linspace(previous, q, 6)[1:]',t(
      'Interpolate five substeps up to the new goal. The values are the first pair of base angles.',
      '将动作线性插值成五个子步。显示第一子步的两个基座角。')],
    ['command','return out',t(
      'Policy.command returns 80 values. The source line points to the actual Python return.',
      'Policy.command 返回 80 个数。行号对应 Python 实际返回的位置。')],
    ['bounds','valid = in_range(out)',t(
      'Check all 80 joint commands against their limits. A violation affects the verdict. The judge sends the original values.',
      '检查全部 80 个指令是否越界。越界会影响评分，评测器仍发送原始数值。')],
    ...(pushed?[
      ['push','load[:2] = force',t('Apply the scheduled horizontal force at this exact substep. Values are in newtons.',
        '评测器在当前子步施加预定水平力，单位是牛顿。')],
      ['release','load[:2] = 0',t('Remove the force after 35 substeps, or 140 ms. Contacts and friction then govern the letter’s slide.',
        '35 个子步即 140 毫秒后撤力，随后由接触和摩擦决定字母的滑动。')]
    ]:[]),
    ['ctrl','d.ctrl[:] = row',t('Set all 16 actuators. Read the position within a five-row batch and both base angles in radians.',
      '写入 16 个执行器。显示这一行在五行指令中的位置和两个基座角的弧度值。')],
    ['step','mj_step(model, d)',t('Advance MuJoCo by exactly 4 ms. This is the only operation that advances physical time.',
      'MuJoCo 积分 4 毫秒。只有这一步推进物理时间。')],
    ['letter','sample_letters()',t(
      'The independent judge measures four peak heights in millimeters once per cycle, plus contacts, motion and final deviations.',
      '独立评测器每拍记录四个字母的高度峰值，单位为毫米，同时检测接触、位移及最终偏差。')],
    ['result','result = finish()',t(
      'Every letter must reach 42 mm. Throughout the last 16 cycles, horizontal error must stay within 5 mm, height error within 2 mm and rotation within 5°. Check release, stability, contacts, joint limits and simulator warnings.',
      '四个字母都须升至 42 毫米。最后 16 拍内平面误差须在 5 毫米内，高度误差在 2 毫米内，旋转偏差在 5° 内。另检查释放、稳定、接触、关节限位及仿真警告。')+
      (pushed?t(' The shove must displace its letter by at least 35 mm.','推力还须使字母移动至少 35 毫米。'):'')]
  ];
  return {guide:{title,summary,notes:rows.map(x=>x[2])},lines:rows.map(x=>x[1]),
    indices:Object.fromEntries(rows.map(([k],i)=>[k,i]))};
}

export async function load({mj,zh=false,options=settings(new URLSearchParams()),
    signal=new AbortController().signal,validation=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const run=await start(mj,options,signal,t,validation),{sim,code}=run;
  const {guide,lines,indices}=guideFor(options,t);
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:sim.visual,
    camera:{eye:[0,-.33,1.26],target:[0,-.115,.095],fit:1.08,fov:40},dt:.020,paceByEvent:true,
    raw:code.raw,language:'Python',source:code.source,versions:code.versions,lines,guide,indices,
    *tick(){
      for(const {kind,value,hold} of run.tick())yield {line:indices[kind],value,hold};
      return run.score.result!==null;
    },
    reset:run.reset,detail:run.detail,readout:run.readout,dispose:run.dispose,
    checkpoint:run.checkpoint,result:()=>run.score.result
  };
}
