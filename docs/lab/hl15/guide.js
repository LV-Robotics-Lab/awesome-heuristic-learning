// Extend the shared workcell's operation guide only where a new branch runs.
export function additions(task){
  const letters=task==='jepa'||task==='push';
  return (row,key,...args)=>{
    if(key==='assign'){
      if(letters)row('divide','arms = rebalance(rgb_centres, 114)',
        'Start with two letters per arm. Beyond ±114 mm use the nearer base. If all four go to one side, move the letter closest to the centreline to the other arm.',
        '先按左右位置各分两块。超出 ±114 毫米的字母交给近侧机械臂。若四块都归一边，把最靠中线的一块改给另一臂。');
      row('margin','m = min(3.14 - abs(wrist6(x, y, yaw)))',
        'From the current command to pickup, placement and home, sample each segment at 33 points. The sixth joint is estimated from fixed mount geometry. No measured joint values enter the planner.',
        '从当前指令到夹取、放置、回位，每段采 33 点。仅用固定底座几何估计第六轴角度，取离 ±3.14 弧度最近的余量。规划器不读取实际关节。');
      row('alternate','if m <= .002: search_symmetric_pairs()',
        'Check 13 half-turn pairs with matching parity. Keep the lowest-cost pair with more than .002 rad spare. If none qualify, maximize the minimum margin. The actual joint limits still apply.',
        '余量不足时，检查 13 对奇偶性相同的半圈偏移。取余量大于 0.002 弧度且代价最低的一对。若都不可行，取最小余量最大的一对。实际关节限位不变。');
      if(task==='buds'){
        row('pair','m = assignment_margin(swap)',
          'Evaluate both paths from home with this arm assignment. Use the smaller margin as the score.',
          '按这个分臂方案从初始姿态分别试算两条路径，取较小的余量。');
        row('swap','swap = base < .002 and other > .002',
          'Only test the reversed assignment when the original pair falls below .002 rad. Switch if it clears the threshold.',
          '原方案低于 0.002 弧度才试对调。对调后高于阈值才切换。');
      }
      row(key,'arm, slot = assignment[j], goal(j)',
        'Use the assigned arm for this item. Keep the same socket or letter position when changing arms.',
        '按分配结果选择手臂。换臂时，物体对应的插槽或字母位置保持不变。');
      return;
    }
    if(key==='angles'){
      row(key,'pick, place = choose_yaws(…)','Use the selected pickup and placement angles for this approach.',
        '将规划器选出的夹取角、放置角用于本次接近。');
      return;
    }
    if(key==='lid')row('lid_yaw','yaw = choose_lid(sweep, home)',
      'Use the same wrist check for the lid sweep and retreat. For a blocked path, compare five equivalent yaw choices, closest first among feasible ones.',
      '对合盖和回位也检查手腕余量。原角度受限时，比较五个等效方向，优先选与原角最接近的可行解。');
    if(letters&&key==='waypoint')row('speed','n = max(8, ceil(n / 1.18))',
      'After a failed wrist check, shorten every following motion in this run, including retreat, while keeping four hold commands per waypoint. The servo rate cap still applies.',
      '腕部检查失败后，从撤回开始缩短本局后续全部运动的指令数。各路径点仍停四条指令，伺服速度上限保持不变。');
    row(key,...args);
  };
}
