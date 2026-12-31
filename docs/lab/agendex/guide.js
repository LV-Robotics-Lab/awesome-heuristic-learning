export const motionSource='https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/dynamic_grasping/candidate4.py#L51-L304';

export const motionLines=[
  'cloud = scene.object_xyz()',
  'ready = policy.ready(cloud, env)',
  'scene.step()         # waiting',
  'points = scene.object_xyz()',
  'q = d.qpos[scene.addr]',
  'u = policy.step(t, points, env, q)',
  'lift = pos[2] - release_z',
  'touch = _touching(scene)',
  'count = consecutive(count, lift, touch)',
  'best = max(best, count)',
  'scene.step(u)        # t < 480',
  'passed = best >= 121',
  'return False         # 10 s timeout'
];

export function explainMotion(kind,t){
  const belt=kind==='belt';
  return {
    title:belt?t('Where will the cup be when the fingers close?','手指合拢时，杯子会在哪里？'):
      t('When is the mug still enough to grasp?','杯子何时停稳，可以抓取？'),
    summary:belt?t('Watch the mug travel down the conveyor. On control tick 30 the policy estimates its speed from the changing point cloud and plans an interception. Use Inspect speed to compare the estimate with the drive setting.',
      '杯子随传送带移动。第 30 拍，控制器用变化的点云估计杯速，规划拦截位置。点击“查看估速”，对照估值和传送带设定速度。'):
      t('The hand waits while the mug slides down the bowl. The controller checks the surface at 30 Hz. Once it judges the mug stable, it takes over at 120 Hz. Inspect alignment pauses when it compares the current mug with the planned grasp.',
        '杯子沿碗壁滑动时，手臂保持静止。控制器每秒检查 30 次点云，认为杯子停稳后改为每秒控制 120 次。点击“查看对齐”，停在对照当前点云与规划点云的位置。'),
    notes:[
      t('Transform the same 8,192 mug samples at its current pose, including hidden surfaces. The support contributes 32,768 points. The policy sees no object pose or simulator velocity.',
        '按杯子的当前位姿变换同一批 8,192 个采样点，包含遮挡部分。支撑面提供 32,768 个点。策略无法直接读取杯子位姿和仿真速度。'),
      belt?t('When at least 18% of support points are within 1 mm of its top, the controller recognizes the flat surface and starts immediately. It has no belt-speed input.',
        '支撑面最高点下方 1 mm 范围内的点占比达到 18% 时，控制器判定是平面，立即开始。输入不包含传送带速度。'):
      t('Ten scans span 300 ms. The controller samples every sixteenth point and tests translation, rotation and motion between scans. A failed test leaves the hand at home.',
        '十次扫描覆盖 300 毫秒。控制器每隔 16 个点取样一次，检查平移、旋转和相邻扫描间的位移。未停稳时手臂保持原位。'),
      t('Hold all joint targets while MuJoCo runs four 480 Hz steps. Four such intervals separate successive readiness checks.',
        '维持关节目标，MuJoCo 以 480 Hz 推进四小步。每隔四个这样的周期，重新判断杯子是否停稳。'),
      t('Begin a fresh measurement on control tick 0. The policy processes one new ordered point cloud per control tick.',
        '第 0 拍重新采样。控制器在每一拍读取一组新的有序点云。'),
      t('Read seven arm angles and twelve finger angles from the current physical configuration.',
        '从当前物理状态读取七个手臂关节角和十二个手指关节角。'),
      belt?t('At tick 30 the policy fits a velocity to the mug centres from ticks 10–30. It shifts the planned grasp along the belt and adjusts the reach from later observations. Its estimate is clipped to 90–150 mm/s.',
        '第 30 拍，策略拟合第 10–30 拍杯子中心的移动速度，限在 90–150 mm/s。它沿传送带方向移动预定抓取点，再根据每一拍的新观测修正手臂。'):
      t('At tick 12 the hand plans a steep approach over the rim. At tick 145 it aligns the current points with the plan. The shift can be tiny after the mug settles. A failed fit or joint check blocks the change.',
        '第 12 拍，控制器规划陡角接近路径以避开碗沿。第 145 拍对齐规划点云与当前点云，通过几何与关节检查后才应用修正。'),
      t('Measure the rise from the mug’s release height. The descent into the bowl counts against the required lift.',
        '从杯子释放时的高度起算举升量。杯子在碗内下滑的高度也要抬回来。'),
      t('Look for a contact force above 0.00001 N between the hand and mug. Support contacts never count. Only the evaluator can read them.',
        '检查手与杯子间的法向接触力是否超过 0.00001 N。支撑面的接触不计入，只有评测器读取接触力。'),
      t('Require at least 100 mm of lift and hand contact at this same instant. Reset the streak whenever either condition fails.',
        '同一时刻须满足举升至少 100 mm 且手与杯子接触。任一条件失效时，连续计数清零。'),
      t('Keep the longest uninterrupted hold. At 120 Hz, 121 measurements span one second.',
        '保留最长连续记录。120 Hz 下，连续 121 个采样点覆盖完整一秒。'),
      belt?t('Apply 19 targets. Before each of four physics steps, reset the sliding joint to zero and give it the original drive speed. The belt marks show the accumulated travel of that joint.',
        '施加 19 个关节目标。每一拍包含四次物理积分，每次先将滑动关节位置清零并设置原始带速。传送带标记显示关节累积移动的距离。'):
      t('Apply 19 targets for four physics steps, then refresh contacts and poses. The bowl has 20 rings of 64 collision pieces.',
        '施加 19 个关节目标，积分四小步后刷新接触与位姿。碗的每一圈由 64 块碰撞几何构成，共 20 圈。'),
      t('Tick 480 supplies the last measurement. The evaluator computes a final command but applies no further movement.',
        '第 480 拍是最后一次测量。评测器计算末次指令，随后停止推进。'),
      t('If the readiness test still fails after ten seconds, the episode ends before grasp planning.',
        '若等待十秒后仍未停稳，本局在抓取规划前结束。')
    ]
  };
}
