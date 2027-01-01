export function program(mode,t){
  const balance=mode==='balance',inverted=mode==='handstand';
  const title=inverted?t('What keeps the hands moving?','双手如何交替前进？'):
    balance?t('How does the runner sense a push?','它能感受到推力吗？'):t('Why split a stride into two signals?','为什么把一步拆成两种信号？');
  const summary=inverted?t('The simulator starts in a supported handstand. A 17-step pattern moves the arms. Each step also corrects the pose using joint and torso feedback.',
    '仿真器从双手支撑的倒立姿势起步。17 步的周期序列驱动双臂，每一步还根据关节和躯干状态修正姿态。'):
    balance?t('The controller reads the runner’s motion and two torso force channels. Try the same seed and push with Score. Both policies have 17 outputs.',
      '控制器读取跑步姿态、速度和两路躯干受力。可切换到得分版，对同一开局施加相同侧推。两版都输出 17 个指令。'):
    t('One set of gains moves both sides together. Another moves them in opposite directions. Score reads motion but has no direct force input.',
      '一组增益让两侧同向移动，另一组让两侧反向移动。得分版读取运动状态，没有直接受力输入。');
  const controls=inverted?[
    ['phase','i = (i + 1) % 17',t('Count one tick before selecting a row. The first command uses row 1. At 15 ms per tick, the pattern repeats every 255 ms.',
      '先递增，再选择表格的一行。第一步使用第 1 行。每步 15 毫秒，17 步共 255 毫秒。')],
    ['feedback','linear = k @ x[:41]',t('Each row of k combines 22 pose entries with the first 19 velocities. Here and below, index 11 controls the right shoulder.',
      '矩阵 k 的每一行组合了 22 个姿态值和前 19 个速度值。这里用第 11 路右肩电机演示。')],
    ['offset','bias, wave = o, q[i]',t('o supplies one constant per motor. Row i of q contributes the changing part of the pattern. Inspect both terms under Gains.',
      'o 每个电机一个常量。q 的第 i 行给出本拍的周期项。可在「增益」里对比两项。')],
    ['command','u = clip(linear + bias + wave, -.4, .4)',t('Add the feedback term, bias and phase offset for every motor, then limit the result. The two readings are right and left shoulder commands.',
      '每个电机的反馈、偏置和相位项相加后限幅。显示的是右肩和左肩的指令。')]
  ]:[
    ['signals',balance?'same, diff = pair(x, x[273], x[274])':'same, diff = pair(x)',
      balance?t('Pair the legs and append the X and Y components of the torso’s external force. The two displayed values are these channels in newtons. They arrive after the force has acted.',
        '将两条腿的信号配对，再加入躯干外力的 X 和 Y 分量。显示这两路力的牛顿读数，力作用后才可观测。'):
        t('Add and subtract matching right and left joint angles and speeds. The values shown are the sum and difference for the first pair of hip angles.',
          '将左右同名关节的角度和速度相加、相减。这里显示第一对髋关节角度的和与差。')],
    ['common','a = g[:8] @ same',t('Eight rows combine torso signals, a constant 1 and the paired sums. The first output controls the abdomen. The other seven contribute to both sides.',
      '前八行使用躯干信号、常数 1 和两侧之和。第一个值控制腹部，其余七个值两侧共用。')],
    ['diff','b = g[8:] @ diff',t('The remaining nine rows use the differences. Two outputs drive the abdomen, seven allow the limbs to move differently.',
      '剩余九行使用两侧之差。两个分量控制腹部，其余七个分量让双侧肢体能独立动作。')],
    ['pair','r, l = merge_sides(a[1:], b[2:])',t('Add the two groups for the right side and subtract for the left. Reverse two left shoulder axes. The readings show both hip X values before clipping.',
      '右侧把两组相加，左侧相减。左肩两个轴的方向还要取反。这里是限幅前的左右髋关节 X 轴分量。')],
    ['command','u = (.4 * clip(order(a, b, r, l), -1, 1)).astype("f")',t('Place three abdomen commands first, then both legs and both arms. Clip and scale to ±0.4, then round to float32. The values shown are the two hip commands.',
      '先排三路腹部指令，再排双腿和双臂。限幅、缩放到 ±0.4，再转换为单精度。此处显示左右髋部指令。')]
  ];
  const rows=[
    ['payload',inverted?'packed = read_base95("handstand.py")':'packed, scales = read_bytes("'+(balance?'balance':'policy')+'.py")',
      inverted?t('Read the full printable byte string from the 998-byte source as a base-95 integer. Open Gains for the payload and Original for the complete file.',
        '将 998 字节源文件中的可打印字符串当作 95 进制整数读取。在「增益」里查看编码，在「原始代码」里查看完整文件。'):
        t('The file contains one byte string for integer pairs and another for their scales. Both are read once at the start of the run.',
          '源文件中有两串字节，分别存整数对和缩放因子。每次运行开始时只读取一次。')],
    ['table',inverted?'k, o, q = unpack(packed, [37, 263, 54, 11])':
      'g = decode_pairs(packed, scales, '+(balance?'92, 870':'91, 867')+')',
      inverted?t('Successive divisions recover 41 scale factors, 17 offsets, a 17 × 17 phase table and 697 quantized gains. The gains form the 17 × 41 matrix k.',
        '连续取余和整除恢复 41 个缩放因子、17 个偏置、17 × 17 相位表和 697 个量化增益。它们组成 17 × 41 矩阵 k。'):
        t('Each triple of characters stores two integers. Subtract 433 and divide by the column scale. Inspect all 17 rows under Gains.',
          '每三个字符编码两个整数。减去 433，再除以对应列的缩放因子。在「增益」中查看 17 行矩阵。')],
    ['observe','x = observe(d)',t('The observation has 348 values from the previous physics step. Position omits the absolute X and Y of the root. x[0] is torso height in metres.',
      '观测来自上一步物理状态，共有 348 个值，略去躯干的绝对 X、Y 坐标。x[0] 为躯干高度，单位米。')],
    ...controls,
    ['write','d.ctrl[:] = u',t('Send all 17 motor inputs together. The body stays still until the physics step. The readout shows the largest absolute input.',
      '一次写入 17 路电机指令，物理步执行后姿态才会改变。显示绝对值最大的指令。')],
    ['push','set_torso_force(0, force_y, 0)',t('The evaluator applies a lateral force for six control ticks starting at step 300. This line runs only while the push is active.',
      '评测器从第 300 步开始施加持续六步的侧向推力。这一行只在受推时执行。')],
    ['physics','mj_step(m, d, nstep=5)',t('Five 3 ms MuJoCo steps advance the body by 15 ms. The readout measures forward speed from the change in the centre of mass.',
      'MuJoCo 每个物理步为 3 毫秒，连续五步共 15 毫秒。根据质心的位移计算前进速度。')],
    ['result',inverted?'distance, done = check_handstand(d)':'reward, done = evaluate(d)',
      inverted?t('The run ends if head or foot clearance, torso height, orientation or a joint limit fails the handstand checks. Distance is the change in centre of mass along X.',
        '头部或脚部净空、躯干高度、朝向和关节限位中任一项不符合倒立要求即结束。位移取质心沿 X 轴的变化。'):
        t('Return sums forward speed × 1.25 and an upright bonus, less motor and contact costs. Torso height must remain strictly between one and two metres.',
          '奖励由 1.25 倍前进速度和直立奖励减去控制、接触开销得到。躯干高度必须严格保持在 1 至 2 米之间。')]
  ];
  return {ids:Object.fromEntries(rows.map(([key],i)=>[key,i])),lines:rows.map(r=>r[1]),
    guide:{title,summary,notes:rows.map(r=>r[2])}};
}
