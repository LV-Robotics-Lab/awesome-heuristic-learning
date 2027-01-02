export function guide(t){
  return {
    title:t('Which way should the fingers close?','手指该沿哪个方向合拢？'),
    summary:t(
      'At the start the hand gets the object pose, center of mass and convex collision meshes. It measures width along 180 directions and chooses a narrow grasp that needs little wrist rotation. Every 10 ms it commands six wrist velocities and 22 finger targets. The finger limits use measured angles when the hand closes.',
      '开始时控制器获得物体位姿、质心和凸碰撞网格。它比较 180 个方向的宽度，选择较窄且手腕转动较少的抓取方向。随后每 10 毫秒输出腕部六维速度和 22 个手指目标角。闭合时会按实测角度限制手指动作。'),
    notes:[
      t('Stack vertices from all the convex pieces of the object. These are coordinates in the object frame. The number counts vertices.','合并物体所有凸块的顶点，坐标以物体为原点。读数为顶点数。'),
      t('Rotate and translate the vertices into the world frame. The readout is the first vertex in millimeters.','把顶点旋转并平移到世界坐标系，读数为第一个顶点的毫米坐标。'),
      t('Read the center of mass for the initial reach. Moving the object before reset changes this point.','读取初始质心作为伸手目标的参考点。改变开局位置会改变这个点。'),
      t('Project onto axes from −90° to +89°. For each axis, subtract the minimum projection from the maximum. The smallest width is shown.','把顶点投影到 −90° 到 +89° 的各条轴上，每个方向取最大投影减最小投影。读数为其中最小宽度。'),
      t('Choose the lowest width plus 1.5 times the squared angle in radians. A small turn can win over a slightly narrower grasp.','按照宽度加上弧度角平方的 1.5 倍选择最小项。稍宽但所需旋转更小的方向也可能入选。'),
      t('Index j gives the closing direction. The readout converts radians to degrees.','索引 j 给出手指合拢方向。这里把弧度转换为角度显示。'),
      t('Read the width along this direction. The policy uses it to set the grip aperture.','读取选定方向的宽度，供手指调整张开程度。'),
      t('Combine yaw with the fixed palm tilt. The three numbers form a rotation vector.','把偏航和固定的掌心倾角合成一个旋转向量。'),
      t('Convert the wrist target to meters. It accounts for the horizontal offset and the top of the object.','将腕部目标转成米。这个位置考虑了水平偏移及物体顶部高度。'),
      t('Construct 22 target angles from the shared parameters and width. Four finger flexion targets appear in the readout.','用共享参数和物体宽度生成 22 个目标角。读数展示四指的弯曲目标。'),
      t('Reserve at least a second for approach. A larger change in orientation requires more time.','靠近物体至少花一秒，姿态变化较大时预留更多时间。'),
      t('The wrist aims 320 mm above the grasp. The evaluator requires 200 mm of object lift.','手腕目标在抓取点上方 320 毫米。评测要求物体质心升高 200 毫米。'),
      t('The remaining lines repeat each decision. t is the time at the end of this 10 ms command.','从这里开始每次决策都会执行。t 取本条 10 毫秒指令结束时的时间。'),
      t('Smoothly vary the approach fraction from zero to one using a cubic curve.','用三次曲线将靠近进度从零平滑地过渡到一。'),
      t('Start to close 620 ms after the approach. Increase closure over 280 ms.','靠近结束后再过 620 毫秒开始合拢，用 280 毫秒逐渐闭合。'),
      t('Blend approach, descent and lift to obtain the current wrist target in meters.','组合靠近、下探和上提三个阶段，得到当前腕部目标位置，单位为米。'),
      t('Compare the target with the wrist reference. Limit linear speed to 0.497 m/s.','比较目标与腕部参考位置，把线速度限制到 0.497 米每秒。'),
      t('Use the orientation error to command a wrist rotation of at most 2.98 rad/s.','根据姿态差给出腕部角速度，最高为 2.98 弧度每秒。'),
      t('Interpolate from the opening pose to the grip. The targets may change again if a finger is blocked.','从张开的姿势插值到抓紧姿势。若手指受到阻挡，下一步会修正目标。'),
      t('Only while closing, select two thumb joints and the four main flexion joints.','仅在闭合阶段选取两个拇指关节和四个主要弯曲关节。'),
      t('Limit each selected target using the current joint angle plus a margin. This caps squeezing against an obstacle.','将目标限制在实测关节角加一定余量以内，避免受阻时继续过度挤压。'),
      t('Return three linear and three angular velocities and 22 finger targets. The first three values are shown.','输出三维线速度、三维角速度和 22 个手指目标。这里显示前三项。'),
      t('The environment checks the command limits and sets all finger targets.','环境检查指令限幅，再写入全部手指目标角。'),
      t('One command lasts up to ten physics steps of 1 ms each.','一条指令最多持续十个物理步，每步 1 毫秒。'),
      t('The wrist servo limits acceleration, force and torque. The readout is its reference position.','腕部伺服限制加速度、力和力矩。读数为参考位置。'),
      t('Integrate a millisecond of motion and collision response.','积分一毫秒的运动和接触响应。'),
      t('Refresh contacts at the new pose. z is the center of mass height above the table.','在新姿态刷新接触。z 为物体质心距桌面的高度。'),
      t('Measure lift relative to reset, the summed vertical force from the hand and whether the object still touches the table.','测量相对初始位置的抬升高度、手施加的竖向合力和物体是否仍接触桌面。'),
      t('The numerical test requests review at 200 mm if the object is off the table and the hand supplies positive upward force. The time limit is 15 s.','物体升高至少 200 毫米、离桌且手提供向上的力时，数值评测进入待复核状态。超时上限为 15 秒。')
    ]
  };
}
