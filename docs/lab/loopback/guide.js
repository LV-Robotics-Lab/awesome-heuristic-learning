import {release} from './release.js';

export const upstream='https://github.com/StefanRohringer/loopback-hl/blob/'+release.commit+'/';
export const assembly=upstream+'benchmarks/verify_v11_proof.py#L85-L92';

export function labels(t){
  return {
    bench:{lander:t('Rocket lander','火箭着陆'),corridor:t('Submarine','潜艇居中'),
      navigation:t('Navigation','惯性避险'),rail:t('Stabilizer','振子调节')},
    controller:{anchor:t('Anchor','基础策略'),first:t('First update','第一次更新'),
      static:t('Compiled','编译策略'),dynamic:t('Dynamic','动态权重'),candidate:t('Rejected trial','被拒候选')},
    stress:{clean:t('Clean','常规'),round:t('Rounding','取整扰动'),noise:t('Sensor noise','观测噪声'),
      sticky:t('Sticky actions','动作黏滞'),shift:t('Seed shift','更换种子'),ood:t('Wide starts','宽起点')},
  };
}

function context(bench,t){
  return {
    lander:{
      goal:t('Steer toward the pad and stay near the descending target. Wind varies every step. From step 19 the engine delivers only 72–84% of nominal thrust. The benchmark runs all 40 steps, including after ground contact.',
        '向着陆台靠拢，跟随下降的目标高度。横风每步变化，第 19 步起发动机效率降至 72%–84%。即使触地，基准也会跑完 40 步。'),
      obs:t('Ten readings carry horizontal position, altitude, both velocities, tilt, spin, wind, edge pixel, engine efficiency and normalized time. The accepted correction leaves the pixel unused.',
        '十个输入依次是水平位置、高度、两轴速度、倾角、角速度、风、边缘像素、发动机效率和归一化时间。保留的修正项没有使用像素值。'),
      anchor:t('The baseline sets throttle from altitude and vertical speed. Its torque damps tilt and spin. It does not see horizontal drift in these equations.',
        '基础策略按高度和竖直速度调节油门，用力矩抑制倾斜和旋转。这两条公式没有利用水平偏移。'),
      delta:t('Subtract the original throttle and torque from the wind-aware target. The builder repeats its one available correction, so the two-step result uses it twice.',
        '从考虑横风的新指令里减去原来的油门和力矩。生成器仅有一条修正，两轮运行会使用它两次。'),
      coords:t('Throttle first, torque second. Positive torque tips the nose to the right.','第一维是油门，第二维是力矩，正力矩使火箭向右倾斜。'),
      score:t('The episode combines 65% mean tracking reward and 35% terminal accuracy, subtracts penalties and floors the result at zero. A high score alone does not imply contact.',
        '整局得分为 65% 的平均跟踪奖励加 35% 的终态精度，再减罚分，最低为零。高分也可能没有触地。'),
    },
    corridor:{
      goal:t('Hold the submarine at y = 0 for 30 steps as the current changes. The two lanes show the same corridor. Beyond ±0.55 the reward falls to one fifth. There is no hard wall at that mark.',
        '在变化的水流中保持 y = 0，共 30 步。两艘潜艇在同一条水道的独立副本中运行。超出 ±0.55 时奖励降到五分之一，该处没有硬碰撞。'),
      obs:t('Edge pixel, lateral position, speed, contrast, current and normalized time form the six measurements.',
        '六个观测量为边缘像素、横向位置、速度、对比度、水流和归一化时间。'),
      anchor:t('Outside ±0.36 favor the action back toward the center. Inside the dead band prioritize coasting.',
        '偏移超过 ±0.36 时优先回到中心，在这一区间内优先滑行。'),
      delta:t('The first correction combines position and speed through a smooth contrast gate. The rejected second proposal reverses its advice below pixel 162.',
        '第一项用对比度平滑调节位置和速度反馈。被拒的第二项在像素低于 162 时把控制方向反转。'),
      coords:t('Three scores vote for negative thrust, coast and positive thrust respectively.','三个分数依次对应反向推力、滑行和正向推力。'),
      score:t('Average all 30 rewards, including the soft boundary penalty.','求 30 步奖励的平均值，包含越界软惩罚。'),
    },
    navigation:{
      goal:t('Send a point vehicle to (0.78, 0) in 32 steps. The orange disk is a penalty zone of radius 0.36. The vehicle can enter and leave freely. Each jet shows one applied control component.',
        '用 32 步把质点送到 (0.78, 0)。橙色圆盘是半径 0.36 的扣分区，载具可以自由进出。喷流对应两轴实际控制量。'),
      obs:t('Read the vector toward the goal, velocity, position, hazard distance and step fraction.',
        '读取目标方向向量、速度、位置、距危险区中心的距离和已用步数占比。'),
      anchor:t('Follow the goal displacement and damp velocity. This baseline has no avoidance term.',
        '沿目标位移前进，同时抑制速度。基础策略没有避险项。'),
      delta:t('The first correction aims around the disk, then steers back. The rejected update adds a timetable of thrust pulses.',
        '第一项引导载具绕过圆盘再回到目标。被拒的更新另外叠加按时钟触发的推力脉冲。'),
      coords:t('The first control pushes horizontally, the second vertically in this overhead view.','俯视图中，第一维控制水平推力，第二维控制竖直推力。'),
      score:t('The end position and speed carry 80% of progress. The cumulative hazard penalty discounts that result exponentially.',
        '终点位置和速度占进度分的 80%，累计风险罚分会让总分按指数下降。'),
    },
    rail:{
      goal:t('Keep x near zero as the nonlinear gain changes on step 19. The two rail cars visualize independent copies of a 1D oscillator. Each arrow is the applied action.',
        '第 19 步非线性增益改变，目标是让 x 稳在零附近。两辆滑车展示两个独立的一维振子，箭头表示实际控制量。'),
      obs:t('Measure position, speed, gain, the nonlinear term, bias and a pixel close to the rounding threshold.',
        '观测位置、速度、增益、非线性项、偏置和临近取整边界的像素。'),
      anchor:t('Pull against displacement and lightly damp velocity.','施加与位移方向相反的控制，并轻微抑制速度。'),
      delta:t('The first update increases the position and velocity gains. The rejected update can push outward when its pixel or displacement check fails.',
        '第一项加大位置和速度的反馈增益。被拒更新在像素或位移检查失败时可能把振子向外推。'),
      coords:t('One signed command acts directly on velocity.','单个带符号的指令直接作用于速度。'),
      score:t('Take the mean of 36 rewards. Accuracy, speed and rapid command changes all affect this score.',
        '对 36 步奖励求平均，位置误差、速度和指令突变都会影响分数。'),
    }
  }[bench];
}

function component(row,c,t){
  const name=row.code.split(' = ')[0];
  return ({
    throttle:t('Increase throttle during descent, reducing it as altitude rises.','下降时加大油门，海拔升高时减小油门。'),
    torque:t('Apply torque against both tilt and angular velocity.','同时抵消倾角和角速度。'),
    des_y:t('The reference altitude falls linearly over the horizon.','参考高度随进度线性下降。'),
    des_th:t('Aim into the wind using horizontal position and velocity. Limit the requested tilt to ±0.45 rad.','按横向偏移、速度和风修正姿态，期望倾角限于 ±0.45 弧度。'),
    thr:t('Combine vertical error and speed, then compensate for lost engine efficiency.','结合高度误差与竖直速度，补偿发动机效率的下降。'),
    trq:t('Reduce tilt error while damping angular speed.','减小倾角误差并抑制角速度。'),
    gate:t('A smooth hyperbolic tangent scales the contrast signal.','用平滑的双曲正切缩放对比度。'),
    ctrl:t('Mix lateral error with speed to anticipate drift.','结合横向误差和速度预判漂移。'),
    side:t('Pick the bypass side from the sign of the measured vertical coordinate.','根据纵坐标的符号选择绕行方向。'),
    ty:t('Aim for the waypoint until the vehicle clears the center, then aim for the goal.','先对准绕行点，越过中心后再瞄准目标。'),
    ey:t('Compute the signed error relative to the selected waypoint.','计算当前位置相对所选绕行点的带符号误差。'),
    tau:t('Read the normalized step clock used by the proposed schedule.','读取候选方案使用的归一化步数。'),
    ux:t('Choose the horizontal pulse from the clock.','依据时钟选择横向脉冲。'),
    uy:t('Only this time interval supplies the vertical pulse.','仅在当前时间区间执行这条纵向脉冲指令。'),
    cx:t('Offset the original horizontal control before adding the timed pulse.','叠加定时脉冲前先抵消原水平控制量。'),
    cy:t('Offset the original vertical control before adding the timed pulse.','叠加定时脉冲前先抵消原纵向控制量。'),
  })[name]||c.obs;
}

export function explain(task,t){
  const {bench,controller,stress}=task.options;
  const c=context(bench,t);
  const general={
    wind:t('Evaluate the sinusoidal crosswind with this seed’s amplitude and phase. The wind vector uses this physical value.','按本局的振幅和相位计算正弦横风。风向箭头采用真实风力。'),
    health:t('After 18 full steps switch to the lower efficiency sampled at reset.','经过 18 步后切换到重置时抽取的较低效率。'),
    drift:t('A sinusoidal current adds signed lateral acceleration.','正弦变化的水流带来横向加速度。'),
    rho:t('Switch between the two sampled nonlinear gains at index 18.','索引到达 18 时，在两个采样的非线性增益间切换。'),
    raw_px:t('Start from 161.5. Sensor noise perturbs the reading before rounding.','像素原值是 161.5，传感器噪声在取整前加入。'),
    quantize:t('Test the rounding condition. It also changes continuous sensor resolution.','检查是否启用了取整扰动。它也会改变连续观测的分辨率。'),
    px:t('A clean half pixel rounds up. Under rounding stress the half pixel rounds down with probability 0.85.','标准条件下半像素向上取整。取整扰动下半像素有 85% 的概率向下取整。'),
    obs:c.obs,
    test:t('Evaluate this branch once. Only the chosen path runs.','此处分支只求值一次，仅执行所选路径。'),
    anchor_h0:c.anchor,
    base:t('Check the dimensionality of the anchor response before combining it.','合并前检查基础策略输出的维数。'),
    dyn_w:t('The content reader redistributes the same total weight from the observation. With a single delta, or two identical lander deltas, the result stays the same up to rounding.','根据观测在各修正项之间重分配总权重。只有一个修正项或两个相同的着陆器修正项时，除舍入误差外结果不变。'),
    delta:c.delta,
    weighted:t('Pair each correction vector with its coefficient. '+c.coords,'把每个修正向量与对应系数配对。'+c.coords),
    prod:t('Multiply one component of one correction by its weight. Calls shows every repeated visit.','取一个修正分量乘以其权重。在“调用”中可以查看每次执行。'),
    total:t('Sum the anchor component and all weighted corrections using accurate summation.','用精确求和合并基础分量和所有加权修正。'),
    predict_raw:c.coords,
    selected:bench==='corridor'?t('Choose the first action attaining the largest score.','取分数最大的动作，并列时选索引最小的。'):
      t('The task contract clamps each command to [−1, 1].','任务接口将每个指令限制在 [−1, 1] 内。'),
    sticky:t('After the first step, the sticky condition repeats the previous applied action with probability 0.25.','第一步后，在动作黏滞模式下有 25% 的概率重复上次实际动作。'),
    reuse:t('The simulator keeps the last applied command. The new decision was still computed.','模拟器沿用上次实际指令，这一轮策略仍完成了新决策。'),
    apply:t('Apply the freshly selected control.','执行刚选出的控制量。'),
    eff_thrust:t('Scale the throttle by engine efficiency. Flame length shows effective thrust. The task has no fuel state.','按发动机效率缩放油门。尾焰长度表示有效推力，任务没有燃料状态。'),
    ax:t('Resolve the thrust using tilt and add wind.','由倾角分解水平推力并叠加风力。'),
    ay:t('Subtract gravity from the vertical thrust component.','从竖直推力分量中减去重力。'),
    thrust:t('Map the chosen index to −0.095, 0 or +0.095 lateral thrust.','把所选索引转换为 −0.095、0 或 +0.095 的横向推力。'),
    vx:t('Update horizontal velocity after damping.','计入阻尼后更新水平速度。'),
    vy:t('Update vertical velocity after damping.','计入阻尼后更新竖直速度。'),
    x_pos:t('Integrate horizontal position and clamp to the simulator bounds.','积分更新水平位置并限制在仿真边界内。'),
    y_pos:t('Move by the updated velocity, subject to the position bounds.','按更新后的速度改变位置，并限制在边界内。'),
    y_alt:t('Advance altitude. A floor at zero permits later lift-off.','更新高度。下限为零，触地后仍可再次升高。'),
    omega:t('Combine damped spin, applied torque and wind.','综合有阻尼的旋转、实际力矩和风。'),
    theta:t('Advance the tilt angle in radians. This rotates the hull.','更新以弧度表示的倾角，改变舱体姿态。'),
    risk:bench==='lander'?t('Check for large tilt or horizontal deviation.','检查倾角或水平偏移是否过大。'):t('Check whether the point is inside the hazard disk.','检查质点是否处于风险圆盘内。'),
    crash_pen:t('Add a penalty for this step without terminating the flight.','本步追加罚分，飞行继续。'),
    target_y:t('Set the reference altitude for scoring. The turquoise marker uses the latest value.','更新计分所用的参考高度，青绿色标记显示最近一次计算值。'),
    err:t('Combine position, speed, attitude, spin and action costs.','合计位置、速度、姿态、旋转和控制代价。'),
    step_rewards:t('Accumulate the tracking reward after this integration step.','积分完成后，累加这一步的跟踪奖励。'),
    touchdown:t('Evaluate only the last position, fall speed and tilt. This value is continuous.','只按最后的位置、竖直速度和倾角计算连续终态分。'),
    ep_score:c.score,
    wall_factor:t('Beyond the marked margin multiply this step’s reward by 0.2.','越过标记的边界后，本步奖励乘以 0.2。'),
    reward_sum:bench==='rail'?t('Accumulate reward for keeping position, speed and action changes small.','按较小的位置、速度和控制变化累加奖励。'):
      t('Accumulate the centering reward after applying the boundary factor.','计入边界系数后累加居中奖励。'),
    vel:bench==='rail'?t('The nonlinear term amplifies displacement. The controller pushes against that drift.','非线性项会放大偏移，控制器负责抑制漂移。'):
      t('Combine momentum, thrust and current to get the new speed.','结合惯性、推力和水流得到新速度。'),
    du:t('The cost uses the change from the last applied action.','代价使用相邻两次实际控制量之差。'),
    d_goal:t('Measure distance from the true simulation point to the goal.','用仿真真实位置计算到目标的距离。'),
    d_haz:t('Measure distance from the hazard center at the origin.','测量到原点处风险区中心的距离。'),
    haz_pen:t('Accumulate penetration depth relative to the hazard radius.','按风险区半径归一化后累加进入深度。'),
    ep_sum:t('Reward proximity to the goal on each step.','每一步都根据离目标的远近累计奖励。'),
    final_speed:t('A fast arrival reduces the terminal score.','到达时速度过快会降低终态得分。'),
    raw_progress:t('Combine mean proximity and terminal precision before applying penalties.','扣除罚分前，先合并平均接近度和终态精度。'),
    score:c.score,
  };
  const mode=controller==='anchor'?t('Only the baseline runs in the foreground.','前景只运行基础策略。'):
    controller==='candidate'?t('This diagnostic runs the exact second proposal tested and rejected by the harness. Compare it with the retained program.',
      '这里实测的是原审查流程拒绝的第二个候选，可与保留的程序直接对照。'):
      t('The compiled program adds corrections to the original anchor.','编译程序把修正量加到原基础策略的输出上。');
  const title=labels(t).bench[bench]+' · '+labels(t).controller[controller];
  const notes=task.rows.map(row=>{
    const note=row.key==='component'?component(row,c,t):general[row.key];
    if(!note)throw Error('Missing explanation for '+row.key);
    const src=row.file+' · '+row.line+(row.end>row.line?'–'+row.end:'');
    return note+'  '+src;
  });
  const setting={
    clean:t('This trial uses the ordinary held-out starts.','本局使用标准留出集起点。'),
    shift:t('The alternate seeds 201–204 use the same clean sensor model.','替换为 201–204 组种子，保留标准传感器模型。'),
    noise:t('The yellow cross marks the latest noisy position sample sent to the policy. Its short line starts at the true position when sampled.',
      '黄色十字是最近一次送入策略的含噪位置，短线从采样时的真实位置指向观测值。'),
    round:t('Watch the quantized inputs. For the submarine and oscillator, try the rejected update to see its threshold branch.',
      '观察取整后的输入。在潜艇和振子里，可选择被拒候选，检查其阈值分支。'),
    sticky:t('A 25% chance of retaining the previous action applies after the first step. The repeat counter records actual holds.',
      '第一步后，每步有 25% 的概率沿用上次指令。沿用次数由实际走到的分支计数。'),
    ood:t('The reset function uses an out-of-distribution scale of 1.75.','重置时使用 1.75 倍的分布外参数。'),
  };
  return {title,summary:c.goal+' '+mode+' '+setting[stress],notes};
}
