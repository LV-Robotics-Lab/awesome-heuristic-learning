import {policy,source} from './source.js';

export function explanation([file,n],t){
  if(file===policy){
    if(n===122)return t('Read x, height, two velocities, tilt and spin, then the two contact flags.',
      '输入依次为水平位置、高度、两个速度分量、倾角、角速度和两个接触标志。');
    if(n<=124)return t('Switch to landing gains below the height threshold or if a leg is in contact.',
      '高度低于阈值或任一支腿接触时，切换着陆参数。');
    if(n<=127)return t('Combine tilt and spin with horizontal offset and drift. The sign selects a side jet.',
      '综合倾角、角速度、水平偏移和水平速度，正负号决定偏向哪侧喷口。');
    if(n<=130)return t('Rescale the tilt correction on final approach. The environment can terminate before this branch runs.',
      '靠近地面时调整倾角修正量。仿真可能在进入这个分支之前就结束。');
    if(n===132)return t('Ask for a slower descent close to the ground. Negative velocity points down.',
      '近地时要求更慢的下降速度。负数表示向下。');
    if(n===133)return t('Combine height error, descent speed error and a constant bias to request thrust.',
      '高度误差、垂直速度误差和固定偏置共同决定所需推力。');
    if(n<=137)return t('Reduce thrust near the ground when descent is already slow enough.',
      '接近地面且下降足够慢时限制推力。');
    if(n===139)return t('Clear four scores in action order. Only one command can win.',
      '按动作顺序清零四个分数，每次只能选一个动作。');
    if(n===140)return t('The parameter named noop_penalty actually adds a positive score for coasting.',
      '虽然名字里有 penalty，实际给滑行加了一个正分。');
    if(n<=142)return t('A side jet only scores if the correction crosses its threshold.',
      '只有修正量超过阈值，对应方向的侧推才会得分。');
    if(n<=146)return t('Allow main thrust during a fast descent inside the specified height band.',
      '若高度在规定区间内且下降过快，允许主推。');
    if(n<=148)return t('A fast final approach can also enable the main engine.',
      '近地时下降过快也可以启用主推。');
    if(n<=150)return t('The thrust request can enable the main engine even outside those bands.',
      '即使不在前面两个范围内，推力请求也可能启用主推。');
    if(n<=153)return t('If enabled, the main jet gets a score proportional to at least 0.15.',
      '主推获准后，把推力请求下限设为 0.15 再乘以评分系数。');
    return t('The first maximum wins. 0 coasts, 1 and 3 turn the craft, 2 fires the main engine.',
      '选第一个最大值。0 滑行，1 和 3 调整角速度，2 启用主推。');
  }
  if(file==='hl_eval.py'){
    if(n===31)return t('Reset the NumPy simulator from this seed. Both parameter sets see the same initial state.',
      '以当前种子重置 NumPy 仿真。两套参数看到的初态完全一致。');
    if(n===32)return t('Map the 18 raw parameters to gains and thresholds. See Explain for every value.',
      '将 18 个原始数值映射到增益和阈值。讲解页可查看全部参数。');
    if(n<=34)return t('The score starts at zero. Success is checked only on the terminal state.',
      '初始得分为零，只在终局判定是否着陆成功。');
    if(n===36)return t('The controller returned a command. The pose still belongs to its input.',
      '策略已返回一个动作，此刻画面仍是决策前的姿态。');
    if(n===37)return t('The simulator returned a new state, step reward and end flag. The value here is the reward.',
      '仿真返回新状态、单步奖励和结束标志。此处显示单步奖励。');
    if(n===38)return t('Add this reward to the total return. A landing and a high return are separate tests.',
      '将本步奖励加入总回报。成功着陆和达到高回报是两个不同的判据。');
    if(n===39)return t('Continue until touchdown, an excursion outside the flight area, or 300 steps.',
      '触地、越界，或达到 300 步时结束。');
    if(n===40)return t('Read the final state and contact flags.', '读取最后一帧状态和两个接触标志。');
    if(n===41)return t('Require both flags and speeds below 0.5 on each axis. The simulator accepts higher touchdown speeds.',
      '两脚都要接触，且两个方向速度的绝对值都须小于 0.5。仿真设置接触标志时的速度限制更宽。');
    return t('Return the accumulated reward and the stricter landing verdict.',
      '返回累计回报及更严格的着陆判定。');
  }
  if(n<=48)return t('The reward depends on changes in this state score. Horizontal speed has the largest penalty.',
    '单步奖励取决于这个状态评分的变化，水平速度的惩罚最重。');
  if(n<=81)return t('Unpack the previous state and convert the chosen action to an integer.',
    '展开上一步状态，读取选中的整数动作。');
  if(n<=85)return t('Main thrust changes vertical speed. Tilt adds a smaller sideways impulse.',
    '主推改变垂直速度。存在倾角时还会带来较小的侧向速度变化。');
  if(n<=89)return t('The two side jets change angular speed in opposite directions.',
    '两个侧推喷口沿相反方向改变角速度。');
  if(n<=96)return t('Advance the working variables by 0.05 s. The pose changes when the new state is committed on line 117.',
    '用 0.05 秒的步长更新局部变量，画面在第 117 行写回状态时改变。');
  if(n<=100)return t('Start this step’s reward at zero and increment the step counter.',
    '本步奖励归零，推进步数计数器。');
  if(n<=104)return t('Height at or below 0.05 triggers touchdown. The pad extends 0.6 units on each side of center.',
    '高度不超过 0.05 就会触发接地。平台从中心向两侧各延伸 0.6 个单位。');
  if(n<=110)return t('The environment sets both contacts on the pad if both speeds are below 1 and tilt is below 0.4 rad in magnitude.',
    '落在平台上、两个速度分量的绝对值小于 1 且倾角绝对值小于 0.4 弧度，才会标记双脚接触。');
  if(n<=115)return t('Check the altitude and lateral boundaries, then the 300-step limit.',
    '检查高度、水平边界和 300 步时限。');
  if(n===117)return t('The simulator writes the next observation. This is the exact point where the lander moves.',
    '仿真写入新观测。画面的着陆器就在这一行改变位置。');
  if(n<=120)return t('Use the difference between successive state scores to shape the step reward.',
    '利用相邻两步状态评分之差计算本步奖励。');
  if(n<=124)return t('With two contacts, award 100 points plus up to 80 more for a slow, upright landing.',
    '双脚接触获得 100 分。触地时姿态越直、速度越小，加分越多，最多再加 80 分。');
  return t('Return the new observation and this step’s reward to the evaluator.',
    '把新观测和本步奖励返回评估函数。');
}

export function guide(box,t,frame,initial){
  function emit(tag,label){const el=document.createElement(tag);el.textContent=label;box.append(el);return el}
  function pair(title,text){emit('h4',title);emit('p',text)}
  box.replaceChildren();
  pair(t('Which jet fires?','如何选喷口？'),t(
    'The rule reads eight numbers every 0.05 s. It scores four actions, takes the largest and passes a single integer to the simulator. Watch the four bars as the scores are assigned.',
    '规则每 0.05 秒读入 8 个数，给 4 个动作打分，选出最大值后将一个整数交给仿真。四条柱子会随着代码逐项赋分。'));
  pair(t('Same start, different gains','从同一开局对比参数'),t(
    'Initial uses the hand-set values in default_raw(). Released loads the saved checkpoint. Cross-entropy search and scripted edits adjust these numbers. Both fly in Luoject’s NumPy environment. The other landers in this menu use Box2D.',
    '初始版使用 default_raw() 中手调的数值，发布版载入保存的参数文件。交叉熵搜索和预设修正规则会调节这些数值。两版都在 Luoject 的 NumPy 环境中飞行。菜单中其他着陆程序使用 Box2D。'));
  pair(t('What counts as a landing?','什么算着陆成功？'),t(
    'The simulator marks two contacts inside the pad when each speed is under 1 and tilt is under 0.4 rad in magnitude. The evaluator tightens both speed limits to 0.5. The training goal also requires a mean return of at least 195, at least 85% successful landings and a worst return above 50.',
    '平台内触地时，如果两轴速度绝对值都低于 1，倾角绝对值小于 0.4 弧度，仿真会给出两个接触标志。评估要求两轴速度绝对值还要小于 0.5。训练目标还要求平均回报至少 195、成功率至少 85%、最差回报高于 50。'));
  const head=emit('h4',t('18 parameters','18 个参数')+' · '+(initial?t('Initial','初始版'):t('Released','发布版')));
  const table=emit('table','');table.className='luo-gains';
  for(const [name,value] of Object.entries(frame.params)){
    const tr=table.insertRow();tr.insertCell().textContent=name;tr.insertCell().textContent=value.toString();
  }
  const link=emit('a',t('How parameters are mapped','参数如何映射')+' ↗');
  link.href=source(policy)+'#L62-L90';link.target='_blank';link.rel='noopener noreferrer';
  return head;
}
