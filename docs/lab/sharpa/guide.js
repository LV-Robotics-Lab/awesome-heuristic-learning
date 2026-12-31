export function explanation(t,old,P){
  const common=[
    t('The policy reads just the simulation time in seconds. Rounding to the nearest millisecond keeps the schedule on the physics clock.','策略只读仿真时间，单位是秒。四舍五入到毫秒，与仿真时钟同步。')+(old?'':'  P = { '+pairs(P)+' }'),
    t('Start with 28 zeros. The first six specify linear and angular wrist velocity. The remaining 22 are finger targets in radians.','先将 28 个数清零。前六个指定腕部线速度和角速度，后 22 个指定手指目标角，单位是弧度。')
  ];
  const mid=t('The hand receives one command every 10 ms. Sample the velocity at the midpoint, 5 ms into the interval.','每 10 毫秒更新一次指令，取区间正中、也就是第五毫秒的速度。');
  const velocity=t('Move the wrist 120 mm across the table and 1 mm sideways, lowering it from 340 mm to '+P.z+' mm. The speed ramps up and down over 140 ms at each end.','手腕向前移动 120 毫米，侧移 1 毫米，从 340 毫米降至 '+P.z+' 毫米。起步和刹车各用 140 毫秒。');
  const smooth=t('The smooth function clamps its input to [0, 1], then returns x²(3 − 2x). The fingers accelerate and slow down across the 270 ms preparation.','smooth 将输入限制在 0 到 1 之间，再计算 x²(3 − 2x)。准备动作共 270 毫秒，两端的关节速度都趋于零。');
  const fold=t('Fold the middle and ring fingers toward the palm to leave room for the cube. Both target 0.95 rad.','中指和无名指向掌心收拢，给方块留空间。两个关节的目标都是 0.95 弧度。');
  const policy=old?[
    t('Use the fixed settings listed in P. They include time, wrist offsets and finger angles. '+pairs(P),'P 存有固定时间、腕部偏移和关节角。'+pairs(P)),
    ...common,
    t('q views the last 22 channels of u. Writing q[6] also changes u[12]. The preview shows the four finger targets used by both policies.','q 引用 u 的后 22 个数。写 q[6] 也会改变 u[12]。预览显示两个版本都用到的四个手指目标角。'),
    smooth,
    t('Close over 180 ms, starting at 480 ms when the approach ends.','手腕在第 480 毫秒到位后，手指用 180 毫秒合拢。'),
    fold,
    t('The index finger starts at −0.18 rad when spread and finishes at +0.005 rad.','食指展开至 −0.18 弧度，再合拢至 +0.005 弧度。'),
    t('The little finger follows the opposite target. The bias term is zero.','小指的目标角方向相反，偏置项为零。'),
    t('Two more finger targets are available. Both remain zero in this run.','另外两个手指目标角在这次运行中都保持为零。'),
    mid+' '+velocity,
    t('A negative settling interval starts the lift at 600 ms. The fingers are still closing.','等待时间为负值，手腕在第 600 毫秒开始上提，此时手指还未合拢。'),
    t('Accelerate toward 0.48 m/s over 140 ms. The controller adds this vertical speed to the approach.','在 140 毫秒内加速至每秒 0.48 米。将这个向上的速度叠加到靠近方块的动作上。')
  ]:[
    ...common,mid,
    t('For the first 140 ms the speed rises linearly to one, stays there for 200 ms, then falls to zero. This profile integrates to 0.34 seconds.','速度系数先用 140 毫秒线性升到 1，保持 200 毫秒，再用 140 毫秒降为零。曲线的面积为 0.34 秒。'),
    velocity,
    t('Measure time relative to the lift starting at 610 ms. Negative values mean the wrist is still waiting.','以第 610 毫秒开始上提的瞬间为零点，负值表示还在等待。'),
    t('Add a vertical velocity that ramps up to 0.5 m/s in 130 ms. The evaluator stops as soon as the supported lift reaches 200 mm.','竖直速度用 130 毫秒增至每秒 0.5 米。一旦有手指承托且举升达到 200 毫米，评测立即停止。'),
    smooth,fold,
    t('The index finger opens to −0.14 rad. At 300 ms it starts closing and ends at −0.006 rad. The squeeze setting changes that final angle.','食指展开至 −0.14 弧度。第 300 毫秒开始合拢，终点为 −0.006 弧度。squeeze 控制这个终点角。'),
    t('Mirror the index finger. This makes the little finger the second side of the pinch.','小指取食指目标角的相反数，从另一侧夹住方块。')
  ];
  return {
    title:t('Can a clock tell the fingers when to close?','只看时间，能知道何时收拢手指吗？'),
    summary:t('A 100 g cube starts in the same place every time. Both policies use time alone. Read the original finger targets below, then follow the wrist servo and MuJoCo. The force markers come from the evaluator. The policy never sees them.','每次都把 100 克的方块放在同一位置。两版策略都只读时间。先看手指目标角，再跟着腕部伺服和 MuJoCo 看实际动作。接触力来自评测器，策略读不到。'),
    notes:[...policy,
      t('Return one command. v lists the three commanded wrist velocities. q shows the index, middle, ring and little finger targets.','返回一次指令。v 表示三个方向的腕部线速度，q 依次列出食指、中指、无名指和小指的目标角。'),
      t('The environment checks speed and joint limits before setting the 22 actuator controls. A target angle and the current angle can differ.','环境检查速度与关节限位，然后将 22 个角度写入执行器。实际角度可以跟目标角不同。'),
      t('Repeat for up to ten 1 ms steps per command. The last command can finish early.','每条指令最多执行十次，每步 1 毫秒。达到目标可提前结束。'),
      t('The wrist servo limits acceleration and compares the reference with the actual wrist. The numbers show the updated reference position in metres.','腕部伺服限制加速度，并将目标与实际腕部位置作比较。这里显示更新后的目标位置，单位为米。'),
      t('MuJoCo integrates motion with gravity, friction and collisions for 1 ms. The new contacts are refreshed on the next line.','MuJoCo 结合重力、摩擦和碰撞推进 1 毫秒。下一行才刷新接触。'),
      t('Recompute the contacts at the new pose. z is the height of the cube centre above the table.','在新姿态下重算接触。z 是方块中心距桌面的高度。'),
      t('Lift is relative to the initial centre height. Fz sums the upward components of the forces applied by the hand. Support from the table is tracked separately.','举升量从初始质心高度算起。Fz 将手对方块作用力的竖直分量相加。桌面承托单独记录。'),
      t('The evaluator requests review when the cube has risen 200 mm, has left the table and receives a positive upward force. Check earlier steps for a loss of contact.','离开桌面、抬升达到 200 毫米且手向上施力后，评测器提交复核。还要回看途中是否曾失去接触。')
    ]
  };
}
function pairs(P){return Object.entries(P).map(([k,v])=>k+' = '+v).join(', ')}
