import {settings} from './timing.js';

// Show the constants used by the two live calls to decide().
export function timingGuide(id,t,path){
  const lines=[],notes=[];
  const add=(code,en,zh)=>{lines.push(code);notes.push(t(en,zh))};
  const conf=version=>{
    const {mask,gain,vx,band,flip}=settings(version);
    return '(0b'+mask.toString(2).padStart(4,'0')+', '+[gain,vx,band,flip].join(', ')+')';
  };
  add('for ship in active(A, B):',
    'A flies the published contact rule. B tests your change. Each lander has its own Box2D world, with the same terrain, launch and random draw sequence. A finished ship stops taking actions.',
    'A 使用原触地规则，B 使用所选改动。两个 Box2D 世界分别推进，地面、初始冲量和随机数序列相同。已结束的一侧停止操控。');
  add('    x,y,vx,vy,a,w,L,R = ship.obs',
    'Read position and velocity relative to the landing zone, tilt a in radians, rotation rate w and two leg contacts. Position and speed are scaled.',
    '读取相对降落区的位置、速度、倾角 a（弧度）、转速 w 和两条支腿的接触信号。位置和速度均已缩放。');
  add('    mask, gain, k, d, flip = '+conf(15)+(path?'':' if ship is A else '+conf(id)),
    'Read the bits from right to left. They switch on two-foot cut-off, a one-foot side jet, weaker turning near the pad and extra lift near the pad. gain sets height feedback, k sets horizontal braking, d is a firing threshold. flip is 0 for normal, 1 for once and 2 for every eligible side thrust.',
    '从右向左四位依次控制双脚停机、单脚侧推、低空减小转向、低空增加升力。gain 决定高度反馈，k 决定水平制动，d 是点火门槛。flip 的 0、1、2 分别表示原方向、仅首次反向、每次反向。');
  add('    target = clip(.5*x + k*vx, -.4, .4)',
    'The target tilt depends on horizontal error and speed. Clip it to ±0.4 radians.',
    '根据水平偏差和速度设定目标倾角，把它限制在正负 0.4 弧度以内。');
  add('    turn = .5*(target - a) - w',
    'Request a turn toward the target. Subtract spin to avoid overshooting.',
    '朝目标角转动，减去当前转速以免转过头。');
  add('    lift = gain*(.55*abs(x) - y) - .5*vy',
    'A high vehicle has a negative height error. With a smaller gain, that negative term matters less and braking can begin earlier. At start 72050 this changes decision 51.',
    '飞船较高时，高度误差为负。减小系数能减弱这项负值，让下落制动更早开始。开局 72050 的第 51 步因此改变。');
  add('    if L or R: turn, lift = -w, -.65*vy',
    'Both versions replace the approach targets as soon as either foot touches ground. This shared rule stays on even when all four switches are off.',
    '任意支腿碰地就改用角速度和下降速度制动。即使关掉四个开关，两边依然保留这条基础规则。');
  add('    both, one = L and R, L != R and abs(a) > .05',
    'Two feet can trigger shutdown. One foot can request a side jet when the body is leaning by more than 0.05 radians.',
    '两条支腿落地可以触发关机。单脚着地且倾角超过 0.05 弧度时可以触发侧推。');
  add('    u, low = None, y < .2 and abs(vx) < .08 and abs(a) < .1',
    'The two low-altitude edits need low height, low sideways speed and a nearly upright body. First rule pauses on A’s first eligible step, even when the action stays the same.',
    '两个低空改动要求高度低、水平速度小、姿态接近直立。「首次触发」停在 A 第一次满足任一规则条件的那一步，即使最后动作没变。');
  if(path){
    add('    if ship is B: options = allowed(ship.obs, range(16))',
      'B computes every legal switch combination on this exact state. Each unique engine command keeps the first mask that produces it. A continues to use all four switches.',
      'B 在此刻的真实状态下重新试算 16 种开关组合。每种动作只留第一组能产生它的开关。A 始终开着四个开关。');
    add("    if ship is B: mask = pick(options, '"+path+"')",
      'Each digit is one engine choice at a disagreement. The program reads a digit only if there are several possible commands. These choices were found offline by looking at later outcomes, so they carry information about this launch.',
      '候选动作不同才读一位数字，按它选择发动机指令，再找到能给出该指令的开关组合。数字来自事先查看终局的离线搜索，包含这个开局的未来信息。');
  }
  add('    if mask & 1 and both: u = 0',
    'With bit 1 on, cut power on both feet. This bypasses the normal jet selection.',
    '开关 1 启用时双脚着地就关机，跳过后面的推力选择。');
  add('    elif mask & 2 and one: u = 3 if a < 0 else 1',
    'With bit 2 on, the tilt sign selects a lateral jet. The two jet IDs point in opposite directions.',
    '开关 2 启用时，倾角符号决定侧推喷口。编号 1 和 3 对应两个相反方向。');
  add('    if u in (1,3) and reverse_now(flip): u = 4 - u',
    'Reversing the command swaps jets 1 and 3. The once setting consumes the first eligible command and then leaves later decisions alone.',
    '反向操作会交换 1 号和 3 号喷口。选择「反向一次」时，只有首个符合条件的命令会改变，之后仍按原规则运行。');
  add('    if u is None and low and mask & 4: turn *= .55',
    'With bit 4 on, weaken the steering request by 45% near the ground.',
    '开关 4 启用时，在满足低空条件的区域把转向请求减小 45%。');
  add('    if u is None and low and mask & 8: lift += .04',
    'With bit 8 on, add a small upward request before checking which engine wins.',
    '开关 8 启用时，在选择喷口前给升力请求加上 0.04。');
  add('    if u is None: u = 2 if lift > max(abs(turn), d) else 3 if turn < -d else 1 if turn > d else 0',
    'The main engine fires only when lift exceeds both turning demand and the deadband. Otherwise pick a side jet or coast.',
    '升力请求必须同时超过转向需求的绝对值和点火门槛才会开主发动机，否则选侧推或关机。');
  add('    ship.pending = u',
    'Store the selected command until both decisions are ready. No physics advances during this step.',
    '保存本侧指令，等待另一侧完成判断。此时物理世界还没有前进。');
  add('compare(A.pending, B.pending)',
    'Compare the two requests before physics. Steps count from zero. The first split is the first decision with distinct commands on the same history.',
    '在物理推进前比较两个指令。步数从 0 开始。「首次分歧」找到两边经历完全相同、首次给出不同指令的那一步。');
  add('advance_active_worlds(A, B)',
    'Each active lander takes a 20 ms physics step. Shaping and fuel affect total return. A final +100 means the simulator put the body to sleep. A return of at least 200 is a separate test.',
    '两边各自推进 20 毫秒。过程奖励和耗油影响累计回报。末步 +100 表示物体进入休眠。累计回报达到 200 是另一个判据。');
  return {lines,guide:{title:t('How early must a landing rule change?','要多早改变着陆动作？'),
    summary:path?t('All 16 fixed combinations fail on this start. B can change its switches at each step using a sequence chosen with hindsight. The simulator still computes every action and contact live.', '这个开局的 16 种固定组合全都失败。B 可以在出现分歧时根据离线挑好的序列改开关。每次动作和碰撞仍在浏览器里实时计算。'):t('On start 72050 the first edit triggers at step 117. All 16 combinations fly the same path. Set B to Gain 0.35, then choose First split and Step line to see B fire at step 51 while A coasts.',
    '开局 72050 在第 117 步才首次触发改动，16 种开关组合的轨迹都相同。把 B 的高度系数设为 0.35，点「首次分歧」，再按「逐行」看第 51 步 A 滑行、B 点火。'),notes}};
}
