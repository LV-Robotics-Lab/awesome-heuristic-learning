// Statement numbers refer to the digest-checked Ropeway closed/open policy.
export function extraRows(t,spec,cube,feedback){
  const n=String,r=v=>v.toFixed(4)+' rad',ms=v=>v*20+' ms',jobs=v=>v+t(' jobs',' 项任务');
  const hints=cube?{
    583:[r,t('Store the observed cube pose and joint angles. The value is the free layer angle.','保存魔方位姿和关节角。显示可转动层相对于底层的角度。')],
    585:[n,t('Advance the controller clock by one 20 ms tick.','控制器时钟前进一个 20 毫秒步。')],
    591:[jobs,t('Schedule the initial delay estimate from the falling cube.','用魔方掉落时的观测估计延迟，加入调度队列。')],
    594:[jobs,t('Start a search over the observed sticker pattern for a sequence of face turns.','用观察到的贴纸排列搜索一串转面动作。')],
    596:[jobs,t('Compare the resting grasp with a private simulation to estimate joint offsets.','比较初始抓握与内部仿真，估计关节偏差。')],
    600:[n,t('Count down the pause between skills. A negative value means the hand is still waiting to settle.','技能之间的停顿倒计时。负数表示仍在等待手稳定。')],
    624:[jobs,t('Recheck a running skill against the latest observations.','根据最新观测复查正在执行的动作。')],
    625:[n,t('Advance jobs on the virtual four-core schedule. The value counts 5 ms steps simulated inside the policy.','按虚拟四核时间表推进任务。显示策略内部累计试算的 5 毫秒物理步数。')],
    627:[n,t('Check for blocked motion. One indicates an active stop.','检查动作是否受阻。1 表示已触发暂停。')],
    629:[n,t('Keep the target at the current index during a stop.','遇阻暂停时保持当前索引处的目标。')],
    632:[n,t('Count down the hold while the hand is waiting.','等待过程中递减保持时间。')],
    636:[n,t('Read the next 22 targets in a selected turn, roll or recovery.','读取选定转面、翻滚或恢复动作的下一组 22 个目标。')],
    645:[jobs,t('After a skill, schedule an update of the motion estimates.','技能结束后，将估计更新加入队列。')],
    646:[r,t('Remember the target before subtracting joint bias. The display follows the first joint.','记录扣除偏差前的目标。显示第一个关节。')]
  }:{
    126:[r,t('Store the 22 joint angles. The value shown is the measured thread angle in the same observation.','保存 22 个关节角。显示同次观测中的螺纹角。')],
    161:[r,t('Angle still to unwind. The fraction already unwound sets the reach.','还需拧出的角度。根据已拧出的比例调整抓取位置。')],
    162:[r,t('Delay shifts the point where the hand starts its final grip.','按观测延迟调整开始最后一次抓握的角度。')],
    170:[ms,t('Time in the transition from twisting to holding the loose bulb.','从拧动过渡到握持已松开灯泡的时间。')],
    176:[n,t('Current position in the twist cycle. A blocked hand can wait on its last pose.','当前拧动周期内的步号。受阻时可保留上一姿态。')],
    179:[ms,t('Compare measured joints with eight calibration runs to update delay and bias.','将实测关节角与 8 次标定试算比较，更新延迟和偏差估计。')],
    182:[n,t('Increase grip if the last cycle turned the bulb too little.','上一周期转动太少时加大压力。')],
    185:[n,t('One selects a short final grip near the end of the thread.','1 表示螺纹接近末端，改用收尾动作。')],
    191:[n,t('Count joints that can move freely here, based on thin and thick bulb simulations.','根据粗细两种灯泡的模拟，统计此时能自由移动的关节数。')],
    202:[n,t('Save the current pose for early release and advance the cycle index.','保存当前姿态以便提前松手，并推进周期索引。')],
    205:[r,t('Interpolate the grasp for the current thread height. The value follows joint 1.','根据螺纹高度插值抓握姿态。显示第一个关节。')],
    127:[r,t('Return from the grip calculation with corrected targets.','从抓握计算返回修正后的目标。')],
    128:[r,t('Keep a copy of the requested pose before offset compensation.','记录补偿偏差前的目标姿态。')],
    129:feedback?[r,t('Predict how an unblocked finger would follow the target.','预测未受阻时手指跟踪目标的角度。')]:
      [n,t('Read the next tick of a preset sequence for this bulb type.','按灯泡型号读取预设序列的下一步。')]
  };
  return [
    ['observe',cube?'q, s = errors.see(w.q.copy(), *w.extra())':'q, = errors.see(w.q.copy())',
      v=>(v*1000).toFixed(1)+' mm',cube?t('Read joint angles, cube pose, layer angle and 54 sticker colors. The value is cube height.','读取关节角、魔方位姿、层角和 54 个色块。显示魔方高度。'):
        t('Read joint angles, thread angle and height, and bulb pose. The value is the observed bulb height.','读取关节角、螺纹角和高度、灯泡位姿。显示灯泡高度。')],
    ...spec.lines.map(([i,line])=>[i,line,...hints[i]]),
    ['reply',cube?'return self.u - self.bias':feedback?'return v':'return self.U[min(self.k, len(self.U)) - 1]',r,
      t('Return 22 joint targets in radians. Inspect all of them with the joint button.','返回 22 个关节目标角。可展开关节面板查看全部数值。')],
    ['send','ctrl = errors.send(u)',r,t('Add command offsets if selected, then write the position targets.','按环境配置加入控制偏差，再写入位置目标。')],
    ['step','    mj_step(m, d)',v=>v+' / 4 · '+v*5+' ms',cube?t('Update magnet torque and friction before each 5 ms physics step.','每个 5 毫秒物理步前更新磁力矩和摩擦。'):
      t('Integrate one 5 ms step with speed-dependent joint friction.','更新随速度变化的关节摩擦，再积分 5 毫秒。')],
    cube?['stickers','self.cube.one(self.d)',v=>v[0]+t(' turns · ',' 次转面 · ')+v[1]+t(' flips',' 次翻滚'),
      t('A completed quarter turn permutes the stickers. When a new face points up, it can become the free layer.','每完成一次四分之一转就更新贴纸位置。当另一面朝上时，它可以成为新的自由层。')]:
      ['release','self.after()',r,t('At minus eight pi radians the weld releases. After the release the carrier moves aside.','转至负 8π 弧度时解除焊接约束。脱离后螺纹载体移开。')],
    ['tick','over = g.tick(k)',v=>v[0].toFixed(cube?0:3),cube?t('Count physical quarter turns. Stop on a fall or after 50 solved ticks.','累计实际完成的四分之一转。掉落或连续 50 步还原时停止。'):
      t('Count only qualifying pinch-and-turn motions. Track the hold and reject leaning on the stand.','只累计符合节奏和接触条件的捏转动作。检查握持时间并排除倚靠支架。')],
    ['result','result = g.result()',x=>x.success?t('Pass','通过'):t('Fail','未通过'),cube?t('Solve all six faces and hold the solution for a second within 600 s.','600 秒内还原六面并保持一秒。'):
      t('Release within 60 s with at least three qualifying turns. Hold 10 s without leaning or excessive shaking.','60 秒内拧出，至少 3 圈有效捏转。独立握持 10 秒，不得借力或过度抖动。')]
  ];
}
