export const fmt=(n,d=2)=>Number.isFinite(n)?Number(n).toFixed(d).replace(/^-0(?:\.0+)?$/,x=>x.slice(1)):'—';
export const vec=(v,d=1)=>v?Array.from(v,x=>fmt(x,d)).join('  '):'—';
export const verdict=(flag,t)=>flag==null?'—':flag?t('Pass','通过'):t('Fail','失败');
export const stage=(n,t)=>({
  ready:t('Ready','就位'),approach:t('Approach','接近'),lower:t('Lower','下降'),
  close:t('Close','合拢'),grip:t('Hold grip','夹紧保持'),lift:t('Lift','提起'),
  transfer:t('Transfer','移送'),insert:t('Lower to pad','落到垫面'),settle:t('Settle','停稳'),
  open:t('Release','松爪'),retreat:t('Retract','收回'),done:t('Hold still','静置')
})[n]||'—';

const mask=(p,t)=>({
  global:t('RGB threshold','全图阈值'),threshold:t('Row threshold','逐行阈值'),
  open:t('Open 3 × 3','开运算 3 × 3'),close:t('Close 29 × 29','闭运算 29 × 29')
})[p];

export function label(e,t){
  switch(e.kind){
    case 'setup':return t('Settle on desk','桌面静置');
    case 'images':return t('Read both RGB frames','读取两幅 RGB');
    case 'mask':return mask(e.phase,t);
    case 'box':return e.target==='part_area'?t('Locate part','定位零件'):t('Locate pad','定位垫面');
    case 'width':return t('Compare ends','比较两端');
    case 'flip':return t('Correct yaw','修正偏航');
    case 'estimate':return t('Record survey','记录定位');
    case 'pick':return t('Grasp point','抓点');
    case 'place':return t('Drop point','放置点');
    case 'split':return t('Plan','规划')+' · '+stage(e.stage,t);
    case 'path':return t('Check limits','轨迹限位');
    case 'touch':return t('Touching pad','触垫');
    case 'margin':return t('Edge clearance','边界余量');
    case 'judge':return t('Five tests','五项判定');
    case 'done':return t('Sim result','仿真结果');
    default:return stage(e.stage,t);
  }
}
export function describe(e,t){
  switch(e.kind){
    case 'setup':return t('Mass ×','质量 ×')+fmt(e.mass,4)+' · μ ×'+fmt(e.friction,4);
    case 'images':return '2 × 960 × 540 · σ '+fmt(e.std,1);
    case 'mask':return mask(e.phase,t)+' · '+e.count+' px';
    case 'box':return (e.target==='part_area'?t('Part ','零件 '):t('Pad ','垫面 '))+vec(e.center,2)+' mm';
    case 'width':return (e.direction>0?'+':'−')+'Y · '+fmt(e.width,2)+' mm';
    case 'flip':return t('Yaw ','偏航 ')+fmt(e.yaw)+'°';
    case 'estimate':return vec(e.estimate.slice(0,2))+' mm · '+fmt(e.estimate[2])+'°';
    case 'pick':return 'XY '+vec(e.pick,2)+' mm';
    case 'place':return 'XY '+vec(e.place,2)+' mm';
    case 'split':return stage(e.stage,t)+' · i '+e.i+' · '+t('segments ','分段 ')+Math.max(1,e.count);
    case 'path':return e.length+t(' commands',' 条指令');
    case 'command':return t('J1 ','关节 1 ')+fmt(e.command[0],4)+' · '+t('jaw ','夹爪 ')+fmt(e.command[5],4)+' rad';
    case 'step':return '#'+e.tick+' · '+fmt(e.time,3)+' s · Z '+fmt(e.z)+' mm';
    case 'peak':return t('Peak ','峰高 ')+fmt(e.peak)+' mm';
    case 'touch':return (e.touch?t('Yes','是'):t('No','否'))+' · ΔXY '+vec(e.offset.slice(0,2))+' mm';
    case 'margin':return vec(e.margin,3)+' mm';
    case 'judge':return verdict(e.passed,t)+' · Rzz '+fmt(e.upright,4)+' · ‖v‖ '+fmt(e.velocity,4);
    case 'done':return verdict(e.result.passed,t)+' · '+fmt(e.result.peak)+' mm · '+fmt(e.result.duration)+' s';
  }
}

export function program(c,t){
  const sim=c.geometry+'/sim_env.py',file=c.program+'/policy.py',now=c.program==='v2',lines=[];
  function row(path,pos,en,zh,a,b){
    lines.push([pos,t(en,zh)+' · '+path.split('/').at(-1),t(a,b),path]);
  }
  row(sim,43,'Settle the robot','随机化与静置',
    'The selected seed sets part and pad positions, part yaw, mass and friction. The browser verifies the regenerated XML and physical parameters against a compiled MuJoCo 3.15.0 scene and steps the parked arm for 150 × 2 ms.',
    '种子决定工件和垫面的位置、工件偏航、质量与摩擦系数。浏览器重新生成 XML 和物理参数，与 MuJoCo 3.15.0 编译的场景核对，再使机械臂在停放姿态下仿真 150 × 2 毫秒。');
  row(sim,50,'Read both cameras once','双相机各读一次',
    'Two full RGB images come from the native renderer after the 0.30 s settling period. The front view checks image shape and contrast. The overhead view supplies all target coordinates. The controller gets no object coordinates or contacts from the physics engine.',
    '两幅完整 RGB 图由原生渲染器在静置 0.30 秒后生成。正面图只用于检查尺寸和对比度。目标坐标来自顶视图，程序不会读到仿真里的物体坐标或接触信息。');
  if(now){
    row(file,26,'Reject desk highlights','抑制桌面反光',
      'In the calibrated crop, the darkest RGB channel must reach both the fixed floor of 158 and the median of its row plus 18. A uniform bright reflection can raise a single row’s cutoff.',
      '标定区域内，三个颜色通道的最小值要同时达到 158 和该行中位数加 18。某行普遍较亮时，阈值随之升高。');
    row(file,27,'Remove specks','去除亮点',
      'A 3 × 3 opening removes small isolated regions. Select Mask in RGB to inspect the actual OpenCV output.',
      '3 × 3 开运算去掉细小孤立区域。切到 RGB 里的掩膜，可以看到 OpenCV 实际返回的像素。');
    row(file,29,'Join contours','连接轮廓',
      'A 29 × 29 elliptical close bridges the dark bands on the part. The code pads the crop with 14 pixels on all sides first.',
      '程序先将裁剪图像四周填充 14 像素，再用 29 × 29 椭圆核做闭运算，接通阴影断开的区域。');
  }else{
    row(file,14,'Apply one global cutoff','全图固定阈值',
      'The original release keeps pixels with all three channels at least 158. Contour extraction then reads just the calibrated crop.',
      '初版保留三通道均至少为 158 的像素，再从标定区域提取轮廓。');
  }
  row(file,now?40:26,'Fit the part and pad','拟合工件和垫面',
    'Area gates select one contour at a time. The homography maps its vertices to millimetres. A minimum-area rectangle gives the midpoint and a long axis with two possible directions.',
    '用面积范围依次选出两个轮廓，经过平面标定投影到毫米坐标。最小外接矩形给出中心和长轴，轴的正反方向仍有歧义。');
  if(now){
    row(file,54,'Measure each end','比较长轴两端',
      'Intersect the convex hull with a band on one side of the centre, then the other. Each spans 22.5% to 42.5% of the long dimension. The cross-section widths identify the narrower tower end.',
      '在长轴两侧各取一条带，距中心为长轴全长的 22.5% 至 42.5%。与凸包相交后比较两端横向宽度，较窄的一端对应塔身。');
    row(file,57,'Resolve a half-turn','判断是否掉头',
      'Only a wider positive band triggers this 180° correction. Try a rotated start and compare the actual width readings in Calls.',
      '正向条带更宽时才会把偏航角加上 180°。选一个反向开局，在调用栏里对照两个实测宽度。');
  }
  row(sim,52,'Log the pose estimate','记录定位结果',
    'The evaluation logs a rounded estimate. The planner independently repeats locate on the same unrounded camera arrays, which explains the second visit to the vision lines.',
    '评测先记录四舍五入的估计值，规划器随后用同一对完整图像重新调用 locate。这就是视觉代码会执行两次的原因。');
  row(file,now?68:39,'Choose the grasp point','选择抓点',
    now?'The inner lug spans local Y from +2.9 to +14.1 mm. Move 8.5 mm toward its centre. The target height is 36 mm and closing slack is −7 mm.':
      'The initial program grasps 14 mm along negative local Y at a height of 34 mm. In the corrected upright model that point can lie inside the 33.7 mm opening.',
    now?'内耳在工件局部 Y 轴上从 +2.9 到 +14.1 毫米，抓点向其中心偏移 8.5 毫米。目标高度 36 毫米，闭合余量为 −7 毫米。':
      '初版沿局部 Y 轴负方向偏移 14 毫米，抓取高度 34 毫米。在正向双耳模型上，这个点可能落在宽 33.7 毫米的空槽内。');
  row(file,now?70:40,'Offset the release','补偿放置点',
    'The wrist returns to zero yaw over the pad. The program shifts its placement target so the centre of the part can land near the pad centre despite the off-centre grip.',
    '到垫面上方时腕转归零。由于夹持点不在零件中心，程序相应偏移放置目标，让零件中心落在垫心附近。');
  row('v2/control.py',64,'Subdivide joint motion','关节运动分段',
    'Cubic Cartesian samples are passed to the analytic two-link IK. Each interval is split until the largest command increment fits 210 ticks/s. Stops show the first sample and first extra subdivision per segment.',
    '程序对笛卡尔路径做三次插值，调用两连杆解析逆解，再细分关节运动，使最大指令增量符合每秒 210 刻度的上限。每段显示首个样本和首次额外分段。');
  if(now)row(file,96,'Check the entire route','整条轨迹限位',
    'The final program builds and checks every joint target before releasing the first command. During the lift it does not re-detect the object or retry.',
    '末版先生成全部目标并检查六轴限位，然后才发出第一条指令。提起时不再定位物体，也没有重试。');
  row(sim,72,'Write six motor targets','写入六轴目标',
    'The source enforces actuator limits and rejects command speeds above 220 ticks/s. Step here to compare the new target with the arm before the next 20 ms of motion.',
    '原评测限制执行器范围，并拒绝超过每秒 220 刻度的指令。单步停在这里，可以比较新目标和运动前的实际关节角。');
  row(sim,73,'Advance the real contact solver','接触动力学积分',
    'Ten 2 ms MuJoCo steps follow each 50 Hz command. The two jaw pads can transfer forces through contact and friction. The component is a free body throughout.',
    '每条 50 Hz 指令后执行十次 2 毫秒 MuJoCo 积分。两片夹爪通过接触和摩擦传力，工件始终是自由刚体。');
  row(sim,74,'Sample maximum height','采样最大高度',
    'The height is sampled from the part’s base frame after the ten substeps, without an extra forward pass. Its maximum must reach 45 mm.',
    '每十个子步后读取工件基座坐标系的高度，不额外做一次正向计算。峰值必须达到 45 毫米。');
  row(sim,79,'Check actual pad contact','检查垫面接触',
    'The final MuJoCo contact list must contain a pair linking any workpiece collision shape to the pad. Simply moving above it does not count.',
    '末帧的 MuJoCo 接触列表里，至少一对要连接工件碰撞体和垫面。停在垫面上方不满足此项。');
  row(sim,87,'Fit the whole footprint','计算完整投影余量',
    'Subtract the centre offset and the rotated half-extents from the pad half-size. Both residuals must be strictly positive.',
    '从垫面半尺寸中扣除中心偏差和旋转后的投影半尺寸，两个方向的余量都必须严格大于零。');
  row(sim,88,'Combine the five checks','合并五项判定',
    'Peak height, contact and footprint must pass. The part must also be upright (Rzz > 0.99) and sufficiently still (free-joint velocity norm < 0.05).',
    '除了峰高、接触、投影余量三项，还要求工件竖直（Rzz > 0.99），且自由关节速度范数低于 0.05。');
  row(sim,109,'Return this episode','返回本局结果',
    'Only the two matched releases have per-seed public records, 20 each. The crossed versions are extra simulation experiments. The author reports two failed hardware attempts before the final update.',
    '两版各公开了 20 条对应配置的逐局记录。交叉搭配是额外仿真实验。作者在末次修改之前报告了两次失败的真机尝试。');
  return {lines,file,size:now?'4,137 B':'2,081 B'};
}
