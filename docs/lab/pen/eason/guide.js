export function describe(t){
  const lines=[],keys={},notes=[];
  function add(name,code,en,cn){keys[name]=lines.length;lines.push(code);notes.push(t(en,cn))}
  add('p','p = load("selected.npz")["p"][0]',
    'The first number sets a 27-command period. The next 66 numbers specify a center, sine weight and cosine weight for each of 22 joints. Inspect a joint below.',
    '第一个数指定每周期 27 拍，其余 66 个数是 22 个关节各自的中心角、正弦和余弦系数。下方可逐个查看。');
  add('goal','ref = goal(hand, p)',
    'Simulate three cycles from a level, centered drop. Cycle two supplies 108 reference positions and shaft directions. Tiny contact differences here can change every later choice.',
    '从标称的水平姿态落笔，仿真三个周期。取第二周期的 108 个笔心位置和笔轴方向作参考。这一步的接触差异会影响后续选出的动作。');
  add('state','state = capture(hand)',
    'At the start of each 0.54 s cycle the planner reads the simulator, including the free pen pose, velocities and the constraint solver’s previous acceleration estimate.',
    '每隔 0.54 秒读取完整仿真状态，包括笔的位姿、速度，以及上一步约束求解得到的加速度。');
  add('pool','pool = [p, last, *perturb(p, rng, 16)]',
    'Slot 0 is the base wave and slot 1 repeats the last choice. For each of 16 more candidates NumPy draws a scale and 66 Gaussian offsets. The period stays fixed.',
    '0 号是基础波形，1 号复用上轮选择。其余 16 套各自抽取一个尺度和 66 个高斯扰动，周期固定。');
  add('predict','scores[i] = predict(state, pool[i], ref)',
    'A second hand tries two full cycles, 216 physics steps, per candidate. It rewards signed spin and penalizes drifting from the reference. The two tracking costs have weights 0.6 and 0.4. Ground strikes score below −99. The live hand waits.',
    '在独立的预测世界中逐个试跑两个周期，共 216 步。奖励有向旋转，按 0.6 和 0.4 的权重惩罚两个周期偏离参考的程度。触地的得分低于 −99。画面中的手此时静止。');
  add('best','last = pool[argmax(scores)]',
    'The highest score wins, with ties going to the first occurrence. The highlighted square marks its zero-based index.',
    '选得分最高的波形。并列时取最先出现的一个。高亮方格对应从 0 开始的候选编号。');
  add('wave','u = wave(last, bounds)',
    'For each joint, clip center + sine × sin(phase) + cosine × cos(phase) to its limits. Only one 27-command cycle is executed before the next choice.',
    '把中心角加上正弦项和余弦项，再按各关节限幅。只执行一个 27 拍周期就重新选择。');
  add('write','d.ctrl[:] = u[k % 27]',
    'Send one row of 22 target angles in radians. The hand holds that row for 20 ms.',
    '每次向手发送一行 22 个目标角，单位是弧度。每行保持 20 毫秒。');
  add('step','for _ in range(4): hand.step()',
    'Each call updates finger friction from the current speed and advances MuJoCo by 5 ms. Only this hand changes the visible pen.',
    '每次根据关节速度更新摩擦，再让 MuJoCo 前进 5 毫秒。只有这里会改变画面中的笔。');
  add('check','gap, spin = measure(path)',
    'Gap tracks the lowest pen edge. Effective turns accumulate the signed area swept by the shaft direction in horizontal projection. Reversals cancel. A floor strike ends the run at the cycle boundary.',
    '间隙取笔底离地高度的历史最小值。有效圈累计笔轴方向水平投影扫过的有向面积，反向会抵消。触地后在周期末停止。');
  add('verify','stats = replay(seed, choices, path)',
    'Reapply the chosen actions from release. Passing requires 60 s, at least 10 effective turns, over one in the last 10 s, hand contact, positive clearance, zero floor contacts, no warnings and maximum position-state error below 1e−7.',
    '从释放姿态重新执行所选动作。要求持续 60 秒，至少 10 个有效圈，最后 10 秒超过 1 圈，有手笔接触，离地间隙为正，无触地、无警告，位置状态最大误差小于 1e−7。');
  return {lines,keys,guide:{notes,title:t('Which wave keeps the pen moving?','哪组波形能让笔持续转动？'),
    summary:t('The controller tests 18 alternatives from the current hand and pen state. Watch which one wins and how the actual joint angle follows its target.',
      '控制器根据当前手与笔的状态试算 18 套波形。可以查看哪个候选获胜，以及各个关节如何跟随目标角。')}};
}
