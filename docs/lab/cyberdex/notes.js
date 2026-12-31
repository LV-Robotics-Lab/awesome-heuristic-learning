export function describe(move,w,t){
  const lines=[],notes=[];
  function line(code,en,zh){lines.push(code);notes.push(t(en,zh))}
  line('b = bytes.fromhex(doc["bytes"])',
    'The selected JSON contains three rows of 21 bytes. Finger order runs from thumb to little finger. The thumb has five joints, the other fingers have four each.',
    '所选 JSON 含三行，每行 21 字节。顺序从拇指到小指，拇指有五个关节，其余四指各四个。');
  line('offset, a, b = from_bytes(scene, b)',
    'The first row covers each servo range, lo + byte/255 × (hi − lo). The other rows use (byte − 128)/127 × 0.5 rad. Open the 63 B table to inspect any cell and its live joint.',
    '第一行按各自伺服范围解码，lo + 字节/255 × (hi − lo)。另两行按 (字节 − 128)/127 × 0.5 弧度解码。打开 63 B 表格可查看任意参数和对应关节。');
  line('s, c = sin(ω * d.time), cos(ω * d.time)',
    'A shared oscillator runs at 8 rad/s, one cycle in π/4 seconds. Only simulator time enters the oscillator. Changing friction changes the motion while the wave keeps its phase.',
    '所有关节共享 8 弧度/秒的振荡信号，每 π/4 秒一圈。只有仿真时钟进入振荡器，改变摩擦会影响运动，但不会改变相位。');
  line('u = offset + a * s + b * c',
    'Every joint gets its own amplitude and phase from the two weighted waves. These are pending targets. No image, joint angle, force or object pose enters this calculation.',
    '两项加权波形使每个关节有独立振幅和相位。此时只有待发目标。图像、关节角、受力和物体姿态都不参与计算。');
  line('d.ctrl[:] = u',
    'Write all 21 raw targets in radians. During the physics step each position servo clips the requested angle to its range. Its local tracking is distinct from the open-loop target generator.',
    '一次写入 21 个未经限幅的目标角，单位为弧度。物理步内各位置伺服器按自身范围限幅并跟踪，生成目标的程序本身保持开环。');
  line('mj_step(m, d)',
    'Advance 2 ms. The wrist is welded to a stationary target and the hand has gravity compensation. Different fingers can collide, and outer links can touch the palm. Servo gains and force limits are model assumptions.',
    '物理推进 2 毫秒。手腕通过焊接约束跟随静止目标，手部有重力补偿。不同手指可碰撞，末段可接触手掌。伺服增益与力上限属于模型设定。');
  line('vel = object_velocity(piece, local)\nturn += vel[:3] * dt',
    'MuJoCo returns angular velocity in world coordinates for the sphere, cube and knob, or in the rod frame for the rod. Integrate signed rotation about Z. Either sign counts for the rod.',
    '球、方块与旋钮读取世界坐标系角速度，杆读取自身坐标系角速度。沿 Z 轴积分有向转角，滚杆任务两个方向都计入。');
  line('on_piece, depth = contacts(d, piece)',
    'Read the contact list just used by the solver. Only the solid piece counts. The coloured bands are visual markers. Record the deepest contact at each step and count steps with zero contacts.',
    '读取本步求解所用的接触列表，只统计物体的实体几何。色带只用于观察转动。每步记录最大穿透深度，并累计没有接触的步数。');
  line('drift, lean = assess(d)\nif drift > .06 or invalid(q): break',
    'Record servo saturation, peak displacement since release and maximum axis tilt. Stop above 60 mm displacement or a nonfinite joint position. These measurements never change the targets.',
    '记录伺服饱和、释放后的最大位移和最大轴倾角。位移超过 60 毫米或关节位置不是有限数时提前结束。这些量不会改变指令。');
  line('r = result(turn, time, contacts, lean)',
    'For a completed run this includes 10,000 steps over 20 seconds. Signed turns and the fraction of steps without contact come from the simulation just executed.',
    '完整运行对应 20 秒、10,000 步。圈数有正负号，失去接触的步数比例取自刚才的仿真。');
  line('passed = check_this_run(r)',
    'Keep the piece and make at least two turns. The cube and rod must stay within 20° tilt. The nominal test also requires mean maximum contact depth below 1.5 mm and, for free objects, less than 5% time without contact. The full entry test adds ten offsets and friction 0.9, 1.1 and 1.3.',
    '保持物体并至少转两圈。方块与杆的最大倾角不能超过 20°。标准测试还要求每步最大穿透的平均值小于 1.5 毫米，自由物体无接触时长低于 5%。完整入选测试另核对十个偏移和摩擦系数 0.9、1.1、1.3。');
  line('except RuntimeError: return lost_at_zero',
    'In a changed scene the object may leave during the one-second settling interval. The original test then records a loss at 0 s. No controller command is issued.',
    '改变场景后，物体可能在开始前的一秒静置期就脱手。原测试此时记录在第 0 秒丢失，控制器不会发出指令。');
  const about={
    spin:t('A 76 mm ball spins above the palm. Try friction 0.4 and see whether the same targets keep it in hand.',
      '球的标称直径为 76 毫米。试试把摩擦系数改到 0.4，观察相同指令能否留住小球。'),
    cube:t('A 50 mm cube should stay on one face. Too little rotation or more than 20° of tilt fails the test.',
      '方块标称边长为 50 毫米，应始终保持同一面朝上。旋转不足或倾角超过 20° 都不能通过。'),
    roll:t('A 110 mm rod turns about its own long axis. The fingers start 30% curled. Watch the signed turn count and peak tilt.',
      '长 110 毫米的杆绕自身长轴翻滚，手指从三成屈曲位置开始。注意有向圈数和最大倾角。'),
    knob:t('The panel holds the knob on a bearing with 0.03 N·m of dry friction. Random starts shift the wrist in the opposite direction. The knob cannot fall.',
      '旋钮固定在面板轴承上，干摩擦力矩为 0.03 牛·米。随机起点反向平移手腕。旋钮本身不会掉落。')
  };
  const title=t('What can 21 timed joint targets do?', '21 个定时关节目标能完成什么？');
  const summary=about[move]+' '+t(
    'CyberOrigin found these 63 coefficients with CMA-ES. The browser ports the original loop to JavaScript and runs MuJoCo 4.2.0. The 63 bytes exclude the controller code, joint ranges, frequency and simulator. Results apply to this model only.',
    'CyberOrigin 用 CMA-ES 搜索 63 个系数。浏览器执行原循环的 JavaScript 移植和 MuJoCo 4.2.0。63 字节不含控制代码、关节范围、频率和仿真器，结果仅适用于该模型。');
  return {lines,guide:{title,summary,notes}};
}
