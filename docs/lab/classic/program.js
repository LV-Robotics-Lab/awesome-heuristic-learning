import {acrobot} from './acrobot.js';
// Expand the policy at the observation boundary and include the environment
// transition. Keep one note per executed line, including both control branches.
export function describe(key,version,t){
  if(key==='acro')return acrobot(version,t);
  const improved=version==='improved';
  const step='obs, r, end, cap, _ = env.step(u)';
  if(key==='mountain'){
    const input='x, v = obs';
    const observation=t('Every step reads two numbers. x is the horizontal position between −1.2 and 0.6 and v is the signed velocity. The car starts at rest.','每步读取两个数。x 是水平位置，范围为 −1.2 到 0.6，v 是带方向的速度。小车从静止开始。');
    const update=t('Update v by (u − 1) × 0.001 − 0.0025 cos(3x) and clip to ±0.07. Add v to x, stop outward motion at the left wall and pay one point per step. Reach x ≥ 0.5 moving right or stop after 200 steps.','速度增加 (u − 1) × 0.001 − 0.0025 cos(3x)，限制在 ±0.07 内，再用速度更新水平位置。撞左墙则停止向左运动。每步扣 1 分，向右抵达 x ≥ 0.5 或达到 200 步即结束。');
    if(!improved)return {
      lines:[input,'u = 2 if v >= 0 else 0',step],
      guide:{title:t('Why accelerate away from the flag?','为什么要往远离旗帜的方向加速？'),
        summary:t('The engine alone cannot climb the steepest part. Pushing in the direction of motion adds energy on both passes. Across 50 starts the original rule needed 117.98 steps on average.','发动机的推力不足以直接上陡坡。沿当前运动方向加力，左右往返都在积累能量。初版在 50 个起点上平均花了 117.98 步。'),
        notes:[observation,t('At rest push right. When the car rolls backward push left instead. This rule ignores x and never coasts.','静止时向右加力，车倒退时向左加力。这条规则不看 x，也不会松开油门。'),update]}
    };
    return {lines:[input,'i, j = nearest_cell(x, v)','t = min(step, 199)','u = action_table[t, i, j]',step],
      guide:{title:t('A map of the quickest way up','一张决定怎样更快上坡的表'),
        summary:t('The browser builds the table once by testing left, coast and right from every grid point, working backward from the 200-step limit. Steering still responds to the actual car at every step. Across the same 50 starts, the planner averaged 107.64 steps. It was faster on 43 starts, tied on 2 and slower on 5.','浏览器从第 200 步倒推，在每个格点分别试向左、滑行和向右，预先建好表。运行时每一步都根据实际车况选择动作。在相同的 50 个起点上，规划版平均用了 107.64 步，43 次更快，2 次持平，5 次更慢。'),
        notes:[observation,t('Round position and velocity to the nearest bins in a 301 × 301 grid. The underlying car keeps its continuous coordinates.','把位置和速度分别对齐到 301 × 301 网格的最近格点。真实的仿真状态仍保留连续值。'),
          t('step is the number of actions already taken. The last slice is for the final step.','step 表示已经执行的动作数，表中第 199 层对应最后一步。'),
          t('0 means left, 1 coasts and 2 accelerates right. Each cell stores the first best action under a cost of one per step. All 18,120,200 choices match the NumPy planner.','0 向左，1 滑行，2 向右。每格保存步数代价最小的动作，并列时取编号最小者。整张表的 18,120,200 项与 NumPy 版一致。'),update]}
    };
  }
  const input='x, v, theta, omega = obs';
  const observation=t('The cart reports position x in metres and velocity v in m/s. The pole reports its angle from vertical θ in radians and angular velocity ω in rad/s. Right is positive.','小车提供位置 x（米）和速度 v（米/秒），杆提供相对竖直方向的倾角 θ（弧度）和角速度 ω（弧度/秒）。向右为正。');
  const mix='s = theta + .35*omega + .05*x + .02*v';
  const balance=t('Combine the pole’s lean and spin with a smaller correction for the cart’s position and speed. A positive score asks the cart to catch the pole on its right.','主要看杆的倾角和角速度，再加上较小的位置和速度修正。分数为正就让小车向右接住杆。');
  const push=t('Action 1 applies 10 N to the right for 20 ms. Action 0 applies 10 N to the left.','动作 1 向右施加 10 牛的力，动作 0 向左施加 10 牛的力，每次持续 20 毫秒。');
  const update=t('Advance the four state variables by one Euler step. Earn one point. Crossing ±2.4 m or tilting beyond ±12° ends the run. The time limit is 500 steps.','用欧拉法更新四个状态量，得 1 分。小车越过 ±2.4 米或杆的倾角超出 ±12° 即终止，时限为 500 步。');
  const guard='safe = abs(theta)<.03 and abs(omega)<.2';
  const branch='if abs(x)>1 and safe:';
  return {lines:improved?[input,guard,branch,'    u = int(x + .6*v <= 0)','else:','    '+mix,'    u = int(s > 0)',step]:[input,mix,'u = int(s > 0)',step],
    guide:{title:t('Can the cart catch the pole?','小车怎么接住杆？'),
      summary:improved?t('The added rule steers back toward the centre when the pole is nearly upright. Both versions last 500 steps on all 50 starts. The new branch never fired in these runs. Every action was identical.','改进版多了一条回中规则，杆接近竖直时才有机会启用。两个版本在 50 个起点上都坚持了 500 步。这 50 局中回中条件一次都没有触发，两个版本每一步的动作都相同。'):t('This rule uses four numbers to decide between two pushes. It already reaches the 500-step limit on all 50 starts.','初版每步用四个数决定向左还是向右推。在 50 个起点上，它已经都能坚持到 500 步。'),
      notes:improved?[observation,t('Only consider returning if both the tilt and the spin are small.','倾角和角速度都很小时，才考虑回中。'),t('The cart must also be more than one metre from the centre. A branch that never fires has no effect.','小车还必须离中心超过 1 米。条件从未触发时，新增规则不会改变动作。'),
        t('Look 0.6 seconds ahead using the current velocity. Push back toward the centre.','假定小车匀速运动，估算 0.6 秒后的位置，朝中心方向推。'),t('Otherwise use the original balance rule.','其余情况保留最初的平衡规则。'),balance,push,update]:[observation,balance,push,update]}
  };
}
