const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const trim=x=>typeof x==='number'&&!Number.isInteger(x)?x.toFixed(4):String(x);
export const show=x=>Array.isArray(x)?'['+x.map(trim).join(', ')+']':
  typeof x==='boolean'?(x?'True':'False'):trim(x);

export function script(dog,source,t,mode){
  const rows=[],indices=new Map();
  function add(key,line,hint){
    indices.set(key,rows.length);
    rows.push([line,hint]);
  }
  const src=source.split('\n');
  if(dog){
    add('init','agent = RestartJam(kind)',t(
      'Read all 20 trot and 48 roll parameters from gait.json. Generate the diagonal trot and four righting poses once at the start.',
      '开局读取 gait.json 中的 20 个小跑参数和 48 个翻身参数。生成对角步态和四组翻身姿势。'));
    add('gate','if t % hold == 0:',t(
      'One environment step takes 20 ms. The Python policy runs on even steps. The next step holds all 12 commands.',
      '环境每步 20 毫秒。偶数步调用 Python 策略，下一步保持全部 12 个电机指令。'));
    add('obs','o = { "torso_upright": up, "imu": imu }',t(
      'The policy uses torso alignment with vertical and two angular rates. All come from MuJoCo at the start of this decision.',
      '策略读取躯干与竖直方向的对齐程度和两个角速度。数值来自本次决策前的 MuJoCo 观测。'));
    const group=(name,lines,hint)=>{
      for(const line of lines)add(line,src[line-1].slice(8),
        name+'.action · restart.py '+line+'\n'+hint);
    };
    group('RestartJam',span(211,218),t(
      'At t = 500, Continue and Ease carry the current clock, phase and roll count into a new controller. Continue disables the response to later falls. Recover keeps the original controller.',
      '第 500 步，继续和缓启策略换用新控制器，沿用时钟、阶段和翻身次数。继续策略关闭后续防跌响应。恢复策略保留原控制器。'));
    group('Ready',span(89,98),t(
      'Before the override, the Ready controller shortens the wait when the torso is nearly vertical or inverted and spinning slowly. Recover uses this controller throughout.',
      '干扰前，躯干接近直立或倒立且旋转较慢时，Ready 会缩短等待。恢复策略全程使用这个控制器。'));
    group('Restart',span(183,192),t(
      'Continue and Ease use Restart after the switch. Its settling test uses the current vertical alignment and gyroscope readings.',
      '切换后，继续和缓启策略用 Restart 检查当前躯干朝向与陀螺仪读数。'));
    group('Dog',[...span(55,63),...span(65,66)],t(
      'Once settled, choose between trotting, another pause and a roll. The choice depends on the measured orientation and whether recovery is enabled.',
      '等待结束后，根据实测朝向和恢复开关，决定小跑、再等一会或翻身。'));
    group('Dog',span(67,75),t(
      'Count completed rolls. During a trot, low vertical alignment can trigger a return to settling. The clock counts decisions within the current phase.',
      '统计完成的翻身。小跑时躯干过度倾斜可触发重新等待。时钟记录当前阶段的决策次数。'));
    group('Dog',span(76,80),t(
      'The roll table has 26 rows. Trot amplitude grows over seven decisions. The settling command is zero. A caller can still change this vector.',
      '翻身表有 26 行。小跑幅度在七次决策内增大。静置时指令为零。上层调用者仍能修改指令。'));
    group('Ready',span(99,102),t(
      'Ready receives the value returned by Dog.action. Here fast is 1, so the optional constant slowdown is skipped.',
      'Ready 接收 Dog.action 的返回值。这里 fast 为 1，不执行可选的恒定减速。'));
    group('Restart',span(193,197),t(
      'Ease applies an extra gain at each trot start. It stays at 65% for 15 decisions and then rises to 100% over 25 decisions.',
      '缓启策略在每次开始小跑时额外调整幅度。前 15 次决策保持 65%，随后在 25 次决策中升至 100%。'));
    group('RestartJam',span(219,222),t(
      'During the 0.8 s override, faults()[30] replaces the computed vector. The underlying controller keeps running and still receives observations.',
      '在 0.8 秒干扰期间，faults()[30] 覆盖计算出的动作。底层控制器仍继续运行并接收观测。'));
    add(0,'a = agent.action(ts.observation)',t(
      'The full call has returned. These 12 motor targets will be held across two environment steps.',
      '本次调用已经返回。12 个电机目标将连续使用两个环境步。'));
    add('hold','a  # t % hold == 1',t(
      'Use the preceding command again. This step has no Python policy call or clock increment.',
      '沿用前一步的动作。本步没有策略调用，策略时钟也不增长。'));
    add('physics','ts = e.step(a)',t(
      'Advance four 5 ms MuJoCo Euler substeps. Control Suite finishes by updating the position and velocity sensors.',
      '运行四次 5 毫秒 MuJoCo 欧拉积分，按控制套件流程更新位置和速度传感器。'));
    add('score','score += upright_reward * move_reward',t(
      'The reward combines torso orientation and body-frame forward speed. The recovery test needs 46 of 50 samples over 0.8 upright and 1 m/s after release.',
      '回报结合躯干朝向与自身坐标系下的前进速度。解除干扰后，连续 50 个样本中至少 46 个需满足直立度大于 0.8 且速度大于 1 米每秒。'));
  }else{
    add('init',mode==='steer'?'gain  # policy.py':mode==='blind'?'gain[:, :1] = 0':'gain[:, :6] = 0',
      mode==='steer'?t('Use the two published rows of eight coefficients.','使用原始的两行八列系数。'):
      mode==='blind'?t('Remove only the direction coefficient from each row.','仅删除每行的朝向系数。'):
      t('Remove all six sensor coefficients. Only the two clock features affect each action.','去掉六个传感器系数。动作只由两个时钟特征决定。'));
    add('obs','obs = [*qpos[2:], *qvel]',t(
      'Read three angles and five velocities. The policy skips both linear velocities.','读取三个角度和五个速度。策略跳过两个平移速度。'));
    add(12,src[11].trim(),t(
      'One decision every 40 ms. Start the phase clock at zero decisions each episode.','每 40 毫秒决策一次。每轮决策计数从零开始。'));
    add(13,src[12].trim(),t(
      'Three angles, their angular rates and two clock signals form the eight features.','三个角度、三个角速度和两个时钟信号组成八维特征。'));
    add(14,src[13].trim(),t(
      'Multiply the eight features by each gain row, then clamp the two outputs to the motor limits.',
      '将八维特征分别与两行系数做内积，再把两个输出限制到电机允许的范围。'));
    add(0,'a = action(obs, t)',t('The unchanged Python return value goes to the simulator at double precision.','Python 返回的双精度动作直接送入仿真器。'));
    add('physics','do_simulation(a, 4)',t(
      'Four 10 ms MuJoCo steps integrate the swimmer with the original fluid parameters.',
      '按原任务的流体参数运行四次 10 毫秒 MuJoCo 积分。'));
    add('score','score += dx / dt - 0.0001 * (a @ a)',t(
      'Add forward speed and subtract motor effort. Peak drift tracks the largest sideways excursion from the starting point.',
      '累加前进速度并扣除动作代价。最大漂移记录相对起点的最大侧向偏移。'));
  }
  const title=dog?t('Restart after a motor fault','电机干扰后的恢复'):t('Steering with a travelling wave','用行波控制方向');
  const summary=dog?t(
    'Keep the drop orientation fixed and change the recovery rule. The override starts at 10 s. The trace follows the real Python branches and the browser’s own simulation.',
    '保持抛落方向不变，切换恢复规则。干扰于第 10 秒开始。逐行记录对应本次浏览器仿真实际执行的 Python 分支。'):t(
    'Keep the initial state fixed and remove feedback one group at a time. Compare the 1,000-step return and the largest drift.',
    '保持初始状态不变，逐组去掉反馈。比较 1,000 步的回报和最大漂移。');
  return {lines:rows.map(x=>x[0]),guide:{title,summary,notes:rows.map(x=>x[1])},
    emit:(key,value)=>({line:indices.get(key),value})};
}
