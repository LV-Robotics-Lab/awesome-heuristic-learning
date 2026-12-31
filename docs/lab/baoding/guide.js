// Each key corresponds to an observed operation in bridge.py or the simulator.
export function explain(t,loop,knots,published,passed){
  const lines=[],notes=[],idx={};
  function add(key,line,en,zh){
    idx[key]=lines.length;lines.push(line);notes.push(t(en,zh));
  }
  add('read','obs = palm_frame(d)',
    'A is 40 mm across. B is 50 mm. Positions and velocities come from simulation in palm coordinates. The timing-only policy uses just the clock.',
    'A 球直径 40 毫米，B 球 50 毫米。仿真器提供掌心坐标系下的位置、速度和接触。定时策略只读取时钟。');
  add('plan','u = self._feedforward(obs)',
    'Wait 10 ticks. Join each of the '+knots+' poses with five cubic interpolation steps. Each pose lists 22 target angles in radians. The last grip lasts one extra second.',
    '先等 10 拍。共 '+knots+' 个姿势，每段用 5 拍三次插值过渡。每个姿势给 22 个关节设定目标角度，单位是弧度。最后多握一秒。');
  if(loop){
    add('compare','error, slip = ref[tick] - actual',
      'Compare both centers and velocities with the rehearsal of this exact plan. Slip is the reference velocity minus the current velocity.',
      '与同一套动作预演到这一步时的双球球心和速度比较。slip 是参考速度减去实际速度。');
    add('risk','risk = max_norm(error + .04 * slip)',
      'Project the deviation 40 ms ahead. Keep the larger distance of the two balls. The readout converts metres to millimetres.',
      '把偏差向前推算 40 毫秒。取两个球中较大的偏差，显示时把米换成毫米。');
    add('intercept','intercept = approaching_heel(actual, error)',
      'Near the wrist an unsupported ball can still meet the planned grasp. Wait if it rolls toward the heel and both position errors are under 8 mm.',
      '靠近腕部时，没有手指接触的球也可能马上被接住。若它正朝腕部滚，且两球位置误差都小于 8 毫米，就暂缓保护。');
    add('brake','if risk > .0025 and not intercept: brake()',
      'This branch runs once. Freeze the current finger angles and record the actual ball positions when the predicted deviation exceeds 2.5 mm.',
      '这一支只触发一次。预测偏差超过 2.5 毫米且不能等手指接球时，记住当前指关节角度和双球位置。');
    add('hold','if grip: u, ref = grip, hold_reference',
      'After braking the controller tries to keep both balls at the captured positions with zero velocity. It can save the grasp and still miss two complete turns.',
      '触发保护后，目标改为在接球位置让两球静止。即使保住双球，也可能转不满两圈。');
    add('error','err_mm = 1000 * max_norm(error)',
      'Distance from the current target. During protection this is measured against the captured grip.',
      '这里是离当前目标的距离。保护时，相对接住球的位置计算。');
    add('keep','if tracking_ok(obs, ref): return u',
      'Keep the plan when both balls are within 0.01 mm, all velocity errors are below 1 mm/s, contacts agree and there is no pending correction.',
      '两球误差都小于 0.01 毫米，速度各分量误差小于 1 毫米每秒，接触一致且无上次修正时，保持原指令。');
    add('motion','motion = .45 * error + .018 * slip',
      'Convert position and velocity errors to small requested shifts in metres. The reading gives the largest component.',
      '用位置和速度误差计算微小的移动量。读数显示绝对值最大的分量。');
    add('touch','if touching: motion = .75*motion + .25*motion[::-1]',
      'When the two balls touch, mix in a quarter of the requested shift for the other ball.',
      '两球接触时，各自混入另一颗球四分之一的位移请求。');
    add('project','delta = project(ref.supports, motion)',
      'Use damped inverse Jacobians from the rehearsal to turn a shift into finger angles. A missing support can trigger a reach toward the ball.',
      '预演时用接触点雅可比矩阵求得阻尼伪逆。用它把位移换成关节角。接触丢失时，手指可以主动靠近球体。');
    add('correct','u += rate_limit(delta, previous)',
      'Limit each change to 0.035 rad per tick. Total correction stays within 0.09 rad while moving or 0.015 rad in a protective hold.',
      '每拍变化最多 0.035 弧度。运动中修正量不超过 0.09 弧度，保护时不超过 0.015 弧度。');
  }
  add('targets','targets = policy.step(obs)',
    'The Python call returns 22 desired joint angles, including any feedback corrections.',
    'Python 函数返回 22 个目标关节角，含本拍实际采用的反馈修正。');
  add('apply','if not missed: apply_targets(targets)',
    'The actuator loop can skip a command without warning the policy. The previous joint targets then continue for another 20 ms.',
    '执行器会漏收指定的一拍，策略不会提前知道。上一拍的目标角因此多保持 20 毫秒。');
  add('step','for _ in range(10): step_and_check()',
    'Before each 2 ms MuJoCo step the friction loss changes with finger speed. Count the signed rotation of the line joining the ball centers. Stacking the balls pauses counting.',
    '每个 2 毫秒物理步前都按指速更新摩擦。用两球球心连线在掌面内转过的有向角计圈。上下堆叠时暂停累计。');
  add('score','result = valid_orbit(judge.summarize())',
    'Require exactly two complete net laps, no drops, stacking pauses, limit violations, solver warnings or injected forces and less than 2 mm penetration.',
    '要求净转满两圈且未到三圈，全程不掉球、不堆叠、无关节越界、求解器告警和外力注入，最大穿透小于 2 毫米。');
  const title=t('Can the hand catch a slip and finish two turns?','抓稳双球后还能转够两圈吗？');
  const summary=published?
    t('These are the 97 published poses. Small numeric differences can change contacts. The original search requires a successful rehearsal before enabling feedback.',
      '这是作者发布的 97 个手势。微小数值差异会改变接触。原程序只在预演通过后启用反馈。'):
    t('The author’s search found '+knots+' poses when we ran it against browser physics. Compare the same missed command with feedback on and off.',
      '我们用网页物理引擎运行作者的搜索程序，找到 '+knots+' 个手势。可以让同一拍丢失，对照开关反馈的结果。');
  return {lines,idx,guide:{title,summary:summary+(passed?'':t(' The rehearsal failed here. Only timing is used.',' 本机预演未通过，按定时动作运行。')),notes}};
}
