// Readable stops, keyed by statements in the pinned hand.py. The exact text
// and the multiline return spans stay available in Original. Keys above
// 1000 represent calls in the environment and the evaluator.
export function guide(t){
  const rows=[], notes=[], sourceLines=[], map=new Map();
  function row(key,code,en,zh){
    map.set(key,rows.length);
    sourceLines.push(key>1000?null:key);
    rows.push(code);notes.push(t(en,zh));
  }
  row(433,'errors = obs[61:76].tolist()',
    'Five 3D offsets in metres, in thumb-to-little-finger order. Only these 15 of the 115 observed numbers enter the controller.',
    '取拇指到小指各自的三维误差，单位米。115 维观察中，控制器只读取这 15 个数。');
  row(186,'delta = err − FIXED_DISPLACEMENT',
    'On the first call only, subtract the known fixed-target errors. A maximum absolute offset below 10⁻⁶ m selects the fixed branch later.',
    '只在首拍减去已知固定目标的初始误差。后续将最大绝对差小于 10⁻⁶ 米的情况视作固定目标。');
  row(43,'e = err + p[0] * (err − prev)',
    'Compare the current offset with the previous one. At reset both point to the same observation. The policy counter starts at zero.',
    '比较本拍与上一拍的误差，首拍两者相等。控制器计数从 0 开始。');
  row(25,'drive(base, j) → cap(u)',
    'Start with 39 resting levels. For j < 14, add an onset pulse to 12 channels. The original cap helper limits each level to 0.000553–0.924.',
    '从 39 路静息水平起步，j 小于 14 时给 12 路加启动脉冲。原程序的 cap 逐路限制在 0.000553 到 0.924。');
  row(53,'u[0:5] += wrist_feedback(e)',
    'The average of the five error vectors drives the wrist group. Watch the provisional levels change before a command is sent.',
    '五个误差向量的平均值驱动腕部肌群。此处仅改变候选水平，尚未发出命令。');
  row(59,'u[22:27] += thumb_feedback(e)',
    'The next five terms use the thumb’s own three coordinates and the common feedback gain ramp.',
    '这五项读取拇指自身的三个误差分量，共用逐渐增大的反馈增益。');
  row(72,'u[29 + 3*i] += digit_term(i, e)',
    'The same loop runs four times. Each stop follows one finger’s flexor, extensor and intrinsic updates.',
    '该循环运行四次。每次暂停时，刚更新了一个手指的屈肌、伸肌和手内肌。');
  row(73,'Reflex.step → [cap(x) for x in u]',
    'Bound the provisional recruitment after wrist and finger feedback.',
    '完成腕部与五指反馈后，对 39 路候选值逐一限幅。');
  row(203,'u[26] += w * (v[19]*z + v[20]*x)',
    'Shift.step biases the wrist and thumb according to the initial displacement. The coefficient changes with the tick.',
    'Shift.step 使用初始位移修正手腕和拇指，权重随控制拍变化。');
  row(217,'Shift.step → [cap(a) for a in u]',
    'After correcting all four long fingers, clip once per channel again.',
    '再修正四根长指，随后每路各限幅一次。');
  row(420,'bias = 1e−5 * FIXED_MIDDLE',
    'Only the fixed branch gets this intermediate 39-channel bias at tick 23.',
    '只有固定目标分支在第 23 拍加入这组 39 路中段偏置。');
  row(424,'bias = 1e−5 * FIXED_LATE',
    'At tick 58, fixed goals replace the intermediate bias with this late bias.',
    '第 58 拍，固定目标分支将中段偏置替换成末段偏置。');
  row(301,'adjust(err, SETTLING_GAIN) → u',
    'For displaced goals at tick 58, use the horizontal error extremes and thumb offset to reduce anticipated drift.',
    '随机偏移目标在第 58 拍用横向误差的两端与拇指偏差估计漂移补偿。');
  row(428,'if bias is None: return u','No settling offset is active yet.','此时还没有稳定偏置，原样返回。');
  row(429,'SettlingReflex.step → cap(u + bias)',
    'Add the stored settling bias on top of ongoing sensory feedback.','把保留的稳定偏置叠加到当前反馈并限幅。');
  row(492,'earlier = tuple(err)  # tick 68','Save this observation for the hold prediction six ticks later.','保存此时的误差，六拍后预测保持效果。');
  row(451,'rank(expected) → costs',
    'Forecast errors at steps 86, 93 and 100. The score weighs the worst tip, overall distance, excess beyond 15 mm and the table’s risk.',
    '预测第 86、93、100 步的误差。代价包含最差指尖、合并距离、超过 15 毫米的部分及表中的风险。');
  row(471,'selected = rank(expected).argmin()',
    'Select the lowest cost, up to five rounds. Index zero stops the search. Subsequent rounds start from the selected drift.',
    '选择代价最低项，最多五轮。索引 0 表示停止搜索，下一轮从所选漂移继续。');
  row(476,'choose(err, earlier, rounds) → pulse',
    'At tick 74 on random goals, combine the selected rows of hand_pulses.npz. These are 39 increments, not physical activations.',
    '随机目标在第 74 拍组合 hand_pulses.npz 中选中的行。此处是 39 路增量，肌肉尚未响应。');
  row(496,'if pulse is None: return levels','No hold pulse has been selected.','此时没有保持脉冲。');
  row(497,'HoldPulse.step → cap(levels + pulse)','Apply the chosen holding increments while preserving the reflexes.','把选中的保持增量叠加到反射控制之上。');
  row(558,'spread_digits(delta) → levels',
    'At tick 26 the four long fingers get individual lateral offsets. A 3 mm dead band screens small deviations.',
    '第 26 拍为四根长指分别求侧向偏置，小于 3 毫米的偏差被忽略。');
  row(576,'if tick < 68: add(spread)',
    'Use the spread offsets through tick 67, then drop them. This return occurs only when spread is active.',
    '分指偏置保留到第 67 拍。只有分指生效时才从此处返回。');
  row(578,'before = tuple(err)  # tick 74','Record the errors just before sending the first hold pulse.','记录首次发出保持脉冲之前的误差。');
  row(511,'rank_update(prediction) → costs',
    'The correction table estimates steps 86, 92 and 100 and penalizes combined error above 53 mm.',
    '修正表预测第 86、92、100 步，对超过 53 毫米的合并误差另加惩罚。');
  row(526,'first = rank_update(estimate).argmin()','Choose the first correction after 100 ms of the hold pulse.','保持脉冲开始 100 毫秒后选择首项修正。');
  row(527,'second = rank_update(next).argmin()','Score a second increment on the forecast left by the first.','在首项之后的预测上再次打分。');
  row(528,'readjust(before, err) → correction',
    'Sum two rows of NEXT_PULSES from hand_correction.npz.','将 hand_correction.npz 的 NEXT_PULSES 中选中的两行相加。');
  row(582,'if correction is None: return levels','The correction branch is inactive.','修正分支尚未生效。');
  row(583,'FingerSpread.step → cap(levels + correction)','Retain the second correction on later calls.','后续控制拍继续叠加第二阶段修正。');
  row(607,'shape_onset(delta) → levels',
    'At random-goal reset, use the sign of the lateral displacement to choose between two recruitment patterns for each long finger.',
    '随机目标首拍，对每根长指按侧向偏移正负选择一组启动方式。');
  row(651,'if onset is None: return levels','The fixed-goal branch skips the burst logic.','固定目标跳过突发脉冲分支。');
  row(653,'if tick < 8: add(onset)','The first eight random-goal calls add the per-finger onset bias.','随机目标的前八拍加入分指启动偏置。');
  row(655,'reference = tuple(err)  # tick ≥ 80','Store one observation for each three-tick cycle.','从第 80 拍开始，每三拍保留一次误差。');
  row(615,'burst_score(prediction) → costs',
    'Compare predicted errors 3, 4 and 7 ticks ahead. The score includes the predicted spread from hand_bursts.npz.',
    '比较未来 3、4、7 拍的预计误差。评分还读取 hand_bursts.npz 中的离散程度。');
  row(631,'first = burst_score(estimate).argmin()','Choose the first burst from current and recent offsets.','从当前与近期误差选择第一项短脉冲。');
  row(632,'second = burst_score(next).argmin()','Look for a useful second burst after the first.','再根据首项预测寻找第二项短脉冲。');
  row(633,'burst(reference, err) → increments',
    'The burst table forecasts motion. The correction table supplies actual channel changes.',
    '短脉冲表预测运动，修正表提供实际通道增量。');
  row(659,'if burst is None: return levels','No late burst has been computed yet.','末段短脉冲还没有算出。');
  row(660,'BurstCorrection.step → cap(levels + burst)','Apply the new or previously selected burst.','叠加新选中或最近一次保留的短脉冲。');
  row(700,'if onset is None or tick ≥ 82: return',
    'Keep fixed goals on their original branch. From tick 82 the late burst replaces the approach correction.',
    '固定目标保留原分支。第 82 拍起用末段脉冲接替接近阶段的修正。');
  row(702,'last_sample = tuple(err)  # tick ≥ 26','Store observation for the approach predictor.','保存用于接近阶段预测的本拍误差。');
  row(673,'cost = weighted_cost(distances, excess, spread)',
    'The approach rule scores 130 options with its own weights for the overall and worst distances, excess error and predicted spread. Higher bars show larger costs.',
    '接近阶段用自己的权重综合总距离、最差距离、超额误差和预测离散度，给 130 个候选打分。柱子越高代价越大。');
  row(679,'selected = cost.argmin()',
    'During approach, compare up to two successive increments. Candidate zero stops the loop. The cost penalizes excursions beyond 16 mm.',
    '接近阶段最多连续选两次增量，选到第 0 项即停止。代价对超出 16 毫米的部分加罚。');
  row(684,'approach(last_sample, err) → command',
    'Here command is an increment, not the final action. The last observation was sampled two ticks ago.',
    '此处 command 是增量。上次取样在两拍前，最终动作仍待合成。');
  row(706,'if adjustment is None: return levels','No approach increment applies.','当前没有接近修正量。');
  row(707,'Controller.step → cap(levels + adjustment)',
    'This is the final set of desired muscle levels for this branch.','这是本分支合成后的肌肉目标水平。');
  row(17,'0.5 + 0.2 * log(x / (1 − x))',
    'Invert MyoSuite’s sigmoid to map the 39 positive recruitment levels to normalized actions.',
    '用逆 Sigmoid 把 39 路正的募集水平转换为归一化动作。');
  row(434,'return np.asarray(action, dtype=float32)',
    'The unmodified outer action expression casts all 39 channels to float32. No position target is sent to the solver.',
    '外层表达式将 39 路动作转成 float32，发送给物理引擎的是肌肉命令。');
  row(1001,'ctrl = 1 / (1 + exp(−5*(a − 0.5)))',
    'MyoSuite clips the action and computes excitation in float32. Activation is a distinct dynamic state.',
    '环境对动作限幅后，用 float32 算出兴奋度。实际激活是独立的动力学状态。');
  row(1002,'10 × mj_step() → mj_forward()',
    'Hold all excitations for ten 2 ms integration steps in MuJoCo 3.11.0. Each call updates muscles and joints.',
    'MuJoCo 3.11.0 保持兴奋度，连续积分 10 次，每次 2 毫秒。每次都更新肌肉与关节。');
  row(1003,'get_obs_dict() → tip_pos, reach_err',
    'Refresh geometry and read all 115 observation coordinates after integration. The next call will see these new errors.',
    '积分后刷新几何，读取全部 115 个观察分量。下一拍会读到这一组新误差。');
  row(1004,'solved = norm(target − tips) < 0.0625',
    'A single Euclidean norm over all 15 components must be below 62.5 mm. This flag assesses one instant.',
    '15 个误差分量合并求欧氏范数，须小于 62.5 毫米。这只评估当前一步。');
  row(1005,'complete and all(hits[−15:])',
    'Finish 100 steps without faults and solve steps 86–100 consecutively. The separate stricter test checks that each fingertip is always below 20 mm over that window.',
    '无故障走满 100 步，第 86 至 100 步连续达标才算通过。另列的严格指标要求这 15 步中每个指尖始终小于 20 毫米。');
  return {lines:rows,sourceLines,map,guide:{
    title:t('Can all five fingertips hold their targets?','五个指尖能同时保持住吗？'),
    summary:t('Siyuan Liu’s program reads five offsets every 20 ms. Start with wrist feedback, then watch it score short pulses. Rings mark the goals and dots the simulated fingertips. Bars show the square root of activation. White marks show the square root of each candidate magnitude. These grouped stops follow the running Python. Original opens the exact statements.',
      'Siyuan Liu 的程序每 20 毫秒读取五组偏差。先看手腕反馈，再看它怎样给短脉冲打分。圆环是目标，实点是仿真指尖。柱高表示激活度的平方根，白线表示候选值绝对值的平方根。这里按执行顺序暂停一组组计算，在原文页可查看实际语句。'),
    notes}};
}
