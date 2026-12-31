// The keys refer to specific statements in the pinned source, e.g. W = whole_body.py.
export function guide(t){
  const map=new Map(),lines=[],notes=[];
  function row(key,label,en,cn){
    map.set(key,lines.length);lines.push(label);notes.push(t(en,cn));
  }
  row('B15','obs, info = env.reset(seed)','Start upright. The fixed target is (−250, −160, 1130) mm. A random seed moves each axis up to 60 mm. Only the target varies.','从直立姿态出发。固定目标是 (−250, −160, 1130) 毫米。随机目标每个轴最多偏移 60 毫米，初始姿势相同。');
  row('B22','controller = make_policy(name)','Feedback keeps one activation prediction and one accumulated discrepancy per muscle. Both start at zero.','反馈版为每条肌肉保留激活预测和累计偏差，初始均为零。');
  row('W155','goal = obs[:3] + obs[3:6]','Reconstruct the target from the initial fingertip and offset. Both are measured in world coordinates.','把初始指尖位置与偏移相加，还原目标的世界坐标。');
  row('P16','plan → _body(obs) → goal','Open loop reads the same initial observation once. Its future commands will not depend on the ensuing motion.','开环只读取一次初始位置和偏移。后续动作不随运动结果改变。');
  row('W42','seed = argsort(peak)[:6]','The library contains 3,391 measured programs. Rank each by its worst of four sampled late positions. Begin with six.','校准表含 3,391 组实测程序。用每组末段四个采样点中最大的偏差排序，先选最好的六组。');
  row('W47','ids = union(top96, extra[:72])','Take up to 72 more programs with commands near the best one. Eliminate duplicate IDs.','加入最多 72 组与第一名动作相近的候选，按编号去重。');
  row('W70','scores = cost[s, r, j]','Each of four rounds tries 12 blend ratios. Add a penalty for dissimilar commands. Only two rows survive the first round. These costs predict motion from a table.','每轮尝试 12 个混合比例，对命令差异大的组合加罚。首轮只保留两组，共四轮。这是基于校准表的预测代价。');
  row('W81','best = argmin(scores)','Keep the lowest-cost blend. The highlighted row is a surviving candidate. The simulator tests it next.','选取预测代价最低的混合方案。此时高亮的是候选行，最终成败仍待真实积分。');
  row('W85','nominal = interp(grid, track)','Interpolate nine recorded samples into 36 forecast positions for steps 65 to 100. The faint curve is this prediction.','将九个历史采样插值成第 65 到 100 拍的 36 个预测位置。浅色细线表示预测。');
  row('W25','expand(p) → clip(out, −1, 1)','Expand each 44-value pulse into trunk and leg groups and independent arms. The meter shows provisional values before the muscles move.','把每个 44 维脉冲展开到躯干、腿及独立双臂。仪表先显示候选值，肌肉尚未运动。');
  row('P20','repeat(pulses, [45,20,20,15])','Open loop now fixes 100 commands. The sequence uses four pulse durations.','开环根据四个脉冲的时长一次性锁定 100 拍指令。');
  row('W161','a = commands[pulse(i)]','Feedback starts from the same schedule. The switches are at zero-based indices 45, 65 and 85.','反馈版本也从同一组脉冲出发。在从零计的索引 45、65、85 切换。');
  row('W118','drift = delta − nominal[j]','At the start of tick 66 the right arm can respond to the difference between measured and predicted offsets.','从第 66 拍开始，右臂按实际偏移与预测偏移之间的差值修正。');
  row('W124','x,y,z = clip(aim × 100) × strength','Use the discrepancy and its smoothed change to estimate a correction. The gain rises again at tick 87.','结合偏差及其平滑变化估计修正量。从第 87 拍起再次提高增益。');
  row('W142','adjust → clip(a, −1, 1)','Apply 16 weighted terms to selected channels of the right arm. Repeated indices accumulate more than one term.','用 16 项加权修正作用于右臂若干通道，同一通道上的多项修正会相加。');
  row('F23','debt += expected − measured','The second feedback loop compares predicted and measured activation on all 354 channels on every tick.','第二层反馈每拍都对比 354 路预测和实测激活，累计各自偏差。');
  row('F25','u = clip(action + clip(bias))','Cap the bias at ±0.10, add it to the normalized command and limit the result to [−1, 1].','将偏置限在正负 0.10，加入归一化命令，再将结果限在 [−1, 1]。');
  row('F31','expected += .002 × (drive − expected) / τ','Run five 2 ms updates of the internal activation estimate. These updates do not move the skeleton.','内部激活预测连续更新五次，每次 2 毫秒。此处骨骼还没有运动。');
  row('B29','actions[t] if open else controller(obs)','Read one row in open loop, or take the command returned by the live controller. Every row contains 354 normalized values.','开环从序列取一行，反馈版读取本拍控制器的返回值，每行都是 354 路归一化命令。');
  row('W228','ctrl = sigmoid_muscle_activation(a)','MyoSuite applies a sigmoid to each command. Excitation changes immediately. The muscle state follows through its own dynamics.','MyoSuite 用 sigmoid 把各路命令转换成兴奋度。肌肉激活由动力学决定，响应有延迟。');
  row('W229','mj_step(model, data, 5)','Integrate five real 2 ms steps with contacts and a free root. The bright path joins measured fingertips.','保留真实接触与浮动根，积分五次，每次 2 毫秒。亮色轨迹连接每拍实测指尖位置。');
  row('W230','mj_kinematics(model, data)','Update the head pose exactly as in StandingArm. Keep the solver’s site sample for the fingertip.','按 StandingArm 的调用顺序更新头部位姿，指尖保留求解器给出的标记点采样。');
  row('W202','upright &= root_z > .88 and head_z > 1.40','One low root or head sample ends the run. The two displayed heights are in metres.','任一拍浮动根或头部低于门限就提前结束。两项数值分别是根与头的高度，单位米。');
  row('W203','solved = upright and error < .025','Check the 3D distance using double precision. The orange ring marks the target. A sphere sets the tolerance.','用双精度检查三维距离。橙色环标记目标，判定使用空间距离。');
  row('B32','obs, …, info = env.step(action)','The next decision receives the fingertip position, three offsets and 354 actual muscle activations.','下一次决策收到食指位置、三个偏移和 354 路真实激活。');
  row('B44','hits.append(info["solved"])','The 15 cells show individual results for steps 86–100. The peak error comes from the single-precision observation.','15 格逐拍显示第 86 到 100 拍的结果。峰值取自单精度观察。');
  row('B49','success = complete and all(hits[−15:])','The trial must finish upright with no numerical fault. Each of the last 15 samples must be under 25 mm. A separate 20 mm flag is stricter.','必须直立跑完全程且无数值故障。最后 15 拍须逐拍小于 25 毫米，另记更严格的 20 毫米判据。');
  return {map,lines,guide:{
    title:t('Can the right index finger reach without losing balance?','右手食指够到目标时能保持站立吗？'),
    summary:t('Siyuan Liu’s program selects four pulses from a measured response library. Try open loop and feedback on the same target. The full 354-muscle body integrates for one second. Original shows all participating files and follows the executing statement.',
      'Siyuan Liu 的程序从实测响应库选出四段脉冲。可让同一目标分别执行开环和反馈。全身 354 路肌肉共积分一秒。原文页会跟随正在执行的语句，标出所在文件。'),
    notes}};
}
