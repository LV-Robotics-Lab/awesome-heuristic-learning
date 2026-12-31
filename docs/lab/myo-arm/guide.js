export function guide(t){
  const map=new Map(),lines=[],notes=[];
  function add(key,label,en,cn){
    map.set(key,lines.length);lines.push(label);notes.push(t(en,cn));
  }
  add('T72','ref = validate(ref)','Check the 3D path. Index 0 is the setup pose. Scoring starts at index 1.','校验三维目标轨迹。第 0 点是准备姿态，计分从第 1 点开始。');
  add('M66','gain = load("gain.npy")','Direct control and live feedback start from the same published gain matrix. Its three outputs drive signed muscle groups.','直接开环和实时反馈从同一个公开增益矩阵出发，输出三个可正可负的肌群脉冲。');
  add('M51','features(ref) → [geometry, history, products]','Compute position, velocity, acceleration and short histories from the entire target path. The shape is rows × features.','从整条目标路径提取位置、速度、加速度、短期历史及交叉项。显示行数和特征数。');
  add('M26','smooth(x, passes)','Apply repeated three-point smoothing with weights ¼, ½, ¼. Acceleration, planned pulses and rehearsal corrections use different pass counts.','用权重 ¼、½、¼ 反复平滑。加速度、开环计划和预演修正采用不同的次数。');
  add('M67','smooth(clip(features @ gain), 2)','Clip the three pulses to [−0.42, 0.38] and smooth twice. Direct mode uses these pulses without a fingertip measurement.','脉冲限在 [−0.42, 0.38] 再平滑两次。直接开环依靠这份计划，不读取实时指尖。');
  add('A29','copyData(anchor, m, d)','Save the warmed arm at 3 seconds. Each rehearsal will restore this same state, including its last fingertip sample.','保存 3 秒准备后的手臂。每次预演恢复同一积分状态并保留当时的指尖采样。');
  add('M99','program = zeros((steps, 3))','Rehearsal begins with zero pulses. Nine physical trials will refine this specific path.','从零脉冲开始，用九轮实际物理预演改进当前路径。');
  add('A35','copyData(d, m, anchor)','Return to the saved pose. The fingertip controller gets a new velocity estimate in each trial.','回到准备好的姿态。每次预演都重新估计指尖速度。');
  add('M87','self.old = tip.copy()','Use the latest 3D fingertip. From the second observation on, mix measured velocity with its previous estimate.','读取最新三维指尖坐标。从第二次观察开始，将新测速度和旧估计混合。');
  add('M91','ext = clip(req × [9,9,22], ±0.3)','Position and velocity errors request three corrections. Subtract the elbow correction from the vertical one.','根据位置误差与速度误差计算三项修正。肘部屈伸也影响高度，需从竖直项扣除。');
  add('M92','clip(program[t] + ext, −.42, .38)','Add feedback and clip each pulse. Rehearsals also use this controller, but their final scored run is open loop.','加上反馈后再次限幅。预演期间也使用这套反馈，预演后的正式计分则全程开环。');
  add('M72','commands = clip(BASE + z @ G)','The 3 × 50 map changes ten channels, keeping forty at baseline before noise. It can process one step or an entire sequence.','3 × 50 矩阵改变十路肌肉，其余四十路在加噪前保持基准值。一次可处理一拍或整条序列。');
  add('A38','d.ctrl[:] = drive(u)','Convert the rehearsal command to a sigmoid excitation. The bar chart shows the measured activation, which follows with a delay.','将预演命令作 sigmoid 变换得到兴奋度。下方肌肉柱显示稍后才响应的实测激活。');
  add('A39','mj_step(m, d, 10)','Integrate ten 2 ms steps in the rehearsal model. The target path is for the controller and has no physical pull.','预演模型积分十次，每次 2 毫秒。目标轨迹只供控制器读取，没有牵引力。');
  add('A40','mj_kinematics(m, d)','Use the same solver sample as the original forward trial. Rehearsal omits the extra forward call of the Gym scoring loop.','预演按原作更新运动学，保留求解器最后一次的指尖采样。正式 Gym 计分还会再执行一次前向计算。');
  add('M56','summary → RMSE, peak, inside','Compute errors from the fingertip and moving target sampled at the same tick. A single sample at or over 12.5 mm fails the scored run.','同时刻三维距离决定跟踪误差。正式执行时哪怕仅有一个点达到或超过 12.5 毫米也会失败。');
  add('M112','quality = RMSE + 0.25 × peak','Rank rehearsals by a weighted error in mm. This is a selection criterion, separate from the final pass rule.','用均方根误差加四分之一峰值的毫米数比较各轮。这里的筛选代价与最终过线条件不同。');
  add('M115','best = quality','A smaller cost replaces the complete sequence. Keep this rehearsal trace for comparison in the scored run.','若代价降低则保存整条动作序列，并留下本轮指尖线供计分时对照。');
  add('M119','program += .85 × bump[t+3]','Smooth the difference between applied and planned pulses 22 times, use it three ticks early and clip. The next trial will test it.','平滑 22 次已用脉冲和原计划的差值，提前三拍再限幅，供下轮预演试用。');
  add('T77','z = practice(…)[0] or feedforward(ref)','Choose the best rehearsed sequence or the path-only program. This is the maximum pulse magnitude.','锁定代价最小的预演序列或只由目标路径计算的脉冲。这里显示最大绝对值。');
  add('T20','env.reset(seed=0)','Start a new physical run from rest for scoring. The same 150 setup commands will run first.','正式计分从静止重新积分，先走相同的 150 拍准备命令。');
  add('T31','control = Correct(ref) if feedback','Only feedback mode reads the observed fingertip to change the scored actions.','只有实时反馈模式在正式计分中读取指尖位置并改变后续动作。');
  add('T33','shake = normal(0, σ, [steps, 50])','Every mode gets the same Gaussian draw for a given path. Noise starts after the 150 setup ticks.','同一路径下三种策略使用完全相同的高斯噪声。前 150 拍准备动作不加噪。');
  add('T40','actions[i] = clip(actions[i] + shake[t])','Disturb all 50 commands and clip to [−1, 1]. The readout is the largest absolute draw this tick.','对 50 路指令加噪，再限在 [−1, 1]。显示本拍绝对值最大的噪声。');
  add('T41','m.site_pos[goal] = targets[i+1]','Move the target marker to the next sample. The orange ring has a 12.5 mm radius.','将目标移至下一采样点，橙圈表示 12.5 毫米半径。');
  add('T42a','env.step → sigmoid(action)','The measured drive command enters MyoSuite’s sigmoid mapping in float32. White ticks on the chart indicate command magnitude.','MyoSuite 以单精度将本拍实际命令映射为肌肉兴奋度。柱图上的白线指示命令幅度。');
  add('T42b','env.step → mj_step × 10','Advance the 18-joint, 50-muscle arm by 20 ms with the MuJoCo 3.11 solver.','MuJoCo 3.11 将 18 关节、50 肌肉的手臂实际推进 20 毫秒。');
  add('T42c','env.step → mj_forward','Refresh the world-space fingertip before the controller or scorer reads it.','执行前向计算刷新世界坐标中的指尖，供下一拍控制或评分。');
  add('T50','seq.append(state())','Save actual joint positions, muscle activation and fingertip. The 30 segments combine samples. One miss turns a segment orange.','保存真实关节、肌肉激活与指尖坐标。下方 30 格按时间分段，同格内一次越界即标橙。');
  add('T82','success = int(peak < 12.5)','Report success only after every measured tracking sample, excluding warm-up.','全部跟踪点都测量后才给出最终判定，准备动作不参与。');
  return {map,lines,guide:{
    title:t('Can a rehearsed arm follow a moving target under noise?','预演后的手臂能在噪声下追上移动目标吗？'),
    summary:t('Siyuan Liu’s 50-muscle arm. On figure eight #24 compare live feedback with the best of nine rehearsals. Turn noise on and repeat. The pale blue path is requested, turquoise is measured, and the thin gold trace is the best practice attempt.',
      '用 Siyuan Liu 的 50 肌肉手臂试八字 #24，在实时反馈和九轮预演后的开环之间切换，再打开噪声。浅蓝是目标轨迹，青色是实测指尖，细金线是入选的预演。'),
    notes}};
}
