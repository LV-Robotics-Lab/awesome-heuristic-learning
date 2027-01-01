// Each line number here refers to the published policy, never to a replay.
export function describe(cfg,program,t){
  const rows=program.raw.split('\n'),lines=[],notes=[],keys={},spans=[];
  function add(key,code,en,zh,from=0,to=from){
    keys[key]=lines.length;spans.push([from,to]);
    lines.push(code||rows[to-1].trim());notes.push(t(en,zh));
  }
  const at=(n,en,zh,code='',from=n)=>add(n,code,en,zh,from,n);
  add('eye','eye = observe(data, camera_noise)',
    'The evaluator reads the noisy center and long axis once in the fixed palm frame. Neither program can read the true release pose, seed, later contacts or score.',
    '评测器只在松笔时读取带噪的笔心与笔轴方向，坐标系固定在手掌。两套程序都看不到真实初始位姿、种子、后续接触或分数。');
  if(cfg.base){
    at(1,'The verified one-line Python program uses three of the six readings to choose a starting tick. It decodes 176 characters into eight 22-joint poses. Each lasts six ticks. The control loop is 48 ticks long.',
      '校验过的单行 Python 从六个读数里取三项决定起拍，将 176 个字符解成八个 22 关节手势。每个手势持续六拍，48 拍为一轮。',
      'intro, loop = play(eye)');
  }else{
    add(0,'eye_batch = np.asarray([eye], dtype=np.float32)',
      'The portable evaluation driver supplies a batch of one release, cast to float32 before calling the policy.',
      '公开评测程序把这一局的读数组成一行，转为 float32 后才调用策略。');
    at(365,'Rotate the two measured direction components into the fixed frame.','把两个带噪方向分量转到固定坐标系。');
    at(366,'Use the first direction component as the second horizontal component.','用测得的第一个方向分量作为另一水平分量。');
    at(367,'Wrap the heading into [−90°, 90°). Reversing the two ends gives the same heading.',
      '将笔轴角折进 [−90°, 90°)。把笔的两端互换后，取向角不变。');
    at(368,'Clip before inverting the sensor’s hyperbolic tangent. This decodes a noisy position.',
      '先裁剪，再对传感器的双曲正切做逆变换。得到的位置仍含噪声。');
    at(369,'Estimate the world x coordinate from two local measurements.','由两个局部读数估计世界坐标 x。');
    at(370,'Map the first local coordinate to world y.','第一个局部坐标对应世界坐标 y。');
    at(371,'Estimate height in meters using the known fixed palm transform.','利用固定的手掌变换估计释放高度，单位为米。');
    at(374,'Start in one of eight angular bins. Later masks run in source order and can overwrite this choice.',
      '按取向角先分到八个区间之一。后面的布尔掩码按原顺序执行，符合条件时可以改写组号。');
    at(375,'Flag near-parallel approaches for later masks.','给接近平行的入射姿态做标记，供后续条件使用。');
    for(let n=376;n<=424;n++){
      if(rows[n-1].trim().startsWith('group[')){
        const target=Number(rows[n-1].split(' = ').at(-1));
        at(n,'A true mask writes #'+target+' ('+program.tables.names[target]+'). An empty mask leaves the current choice in place. A later mask can overwrite it.',
          '条件命中时写入 #'+target+'（'+program.tables.names[target]+'）。空掩码保留当前组号，后续条件仍能改写。');
      }else if(n===390)at(n,'Mark the 5° to 30° range. The upper endpoint is excluded.',
        '标记 5° 至 30° 的区间，不含 30°。');
    }
    at(426,'There are 36 slots and 35 distinct opening tables. Slots 0 and 7 both point to LENGTHWISE.',
      '36 个组号对应 35 张不同的起手表。第 0 和第 7 组都指向 LENGTHWISE。','grips = (LENGTHWISE, …, SLANTED_CATCH)',425);
    at(427,'expand repeats each of the 38 keyframes for its indicated duration, then converts hundredths of a radian to float32 radians. The resulting period is 119 ticks.',
      'expand 按首列时长重复 38 个关键手势，再把百分之一弧度转成 float32 弧度。展开后有 119 拍。');
    at(428,'Allocate exactly 3,000 commands for 22 joint targets. No command is read before its row is written.',
      '分配 3,000 行，每行 22 个关节目标。每行只会在写入后读取。');
    at(433,'One stop covers one full iteration. Python expands every prefix and constructs every continuation. Only the matching group writes rows. Group 3 starts the half turn at 0. Other groups enter at 28.',
      '每个停点完成一次循环。Python 逐组展开起手段并拼接后续动作，只有对应该组的行会写入。第 3 组从半转表第 0 拍开始，其余从第 28 拍开始。',
      'for i, strokes in enumerate(grips):\n    prefix = expand(strokes)\n    phase = 0 if i == 3 else 28\n    remaining = np.arange(3000 - len(prefix))\n    '+rows[432].trim(),429);
    at(438,'Estimate free-fall time to 130 mm and round to 20 ms ticks. This predicts arrival before the simulation starts.',
      '按自由落体估计到达 130 毫米高度的时间，按 20 毫秒换算到最近的拍数，恰在中间时取偶数。此时仿真还没开始。');
    at(439,'Clip the estimated flight to 10–17 ticks and shift the first 36 ticks relative to arrival.',
      '将预计飞行时间限制在 10 到 17 拍，再把前 36 拍改写成相对到达时刻的时间。');
    at(440,'The three comparisons split the opening into four poses.','三个比较把起手段分为四个手势。');
    at(442,'Delay the transitions only for group 13 in the indicated angle range.',
      '只对第 13 组中特定角度的开局延后手势切换。');
    at(443,'Read the relative clock only for selected rows. The selection may be empty.',
      '读取命中条件的相对拍数，选中的行可以为空。');
    at(444,'A selected row switches at 0, 5 and 11 ticks relative to arrival. Other rows retain the original timing.',
      '命中条件时改为在相对到达时刻第 0、5 和 11 拍切换，其余行保留原时序。');
    at(448,'Each iteration visits one of slots 13–35. Only the selected slot replaces the first 36 rows with the new four-stage timing.',
      '循环逐个处理第 13 至 35 组。只有组号匹配时，才根据四个阶段重新写入前 36 拍。',
      'for i in range(13, len(grips)):\n    '+rows.slice(445,448).map(x=>x.trim()).join('\n    '),445);
    at(450,'Rotate the measured direction into a vertical slope.','由观测方向估算笔轴的竖直分量。');
    at(451,'Pick the sign from dx or dy depending on the opening slot.','按组号决定从 dx 或 dy 取得符号。');
    at(453,'Form a five-value vector with a constant, centered x, y, centered height and signed slope.',
      '构建五项向量，包括常数、中心化 x、y、中心化高度和带符号的斜率。',rows[451].trim()+'\n    '+rows[452].trim(),452);
    at(454,'Take the dot product with this group’s five coefficients. The result estimates millimeters along the pen.',
      '用当前组的五个系数做点积，估算笔沿轴向的偏移量，单位为毫米。');
    at(457,'Start with a 13 mm correction threshold.','先将校正阈值设为 13 毫米。');
    for(const n of [458,459])at(n,'Groups 13 and 21 use 15 mm instead.','第 13、21 组使用 15 毫米。');
    at(460,'Python always expands RECENTER. Only a positive offset above the threshold replaces ticks 56–71.',
      'Python 总会展开 RECENTER。仅当正向偏移超过阈值，才替换第 56 至 71 拍。');
    at(461,'Groups 17 and 18 can make a smaller adjustment when the estimate is in [7, 13] mm.',
      '估计偏移在 [7, 13] 毫米内时，第 17 和第 18 组可进行较小的调整。');
    at(462,'Expand TRANSFER and apply it to selected rows only. Ticks from 72 onward keep their existing phase.',
      '展开 TRANSFER 并仅写入选定行。第 72 拍起，后续动作沿用原相位。');
    at(463,'The frozen program finishes before the first physical step. Later corrections in the action array use only this initial observation.',
      '固定程序在第一个物理步前就完成规划。动作中看似后续的修正也只使用这一次开局观测。');
  }
  add('index',cfg.base?'i = tick % 48':'i = tick',
    'The evaluator selects a target row every 20 ms. Program execution has ended.',
    '评测器每 20 毫秒取一行目标。控制程序已执行完毕。');
  add('write','d.ctrl[::2] = targets[i]',
    'Write 22 angles. The highlighted table row explains the values already returned by Python. Inspect the physical joint positions alongside the targets.',
    '写入 22 个角度。高亮的表格行说明 Python 已返回的数值来源，可与物理关节的实测角度对照。');
  add('advance','update_friction_and_step()',
    'Recompute all 22 friction losses from joint velocity, then advance the shared Dex5-S model by 5 ms. Four steps make one command.',
    '根据关节速度更新 22 个摩擦损失，再把同一 Dex5-S 模型推进 5 毫秒。每条命令持续四步。');
  add('measure','measure_contact_floor_and_turns()',
    'A signed z cross product of successive shaft vectors contributes to the official total. The first floor hit stops credit. The simulation continues to the end.',
    '把连续两个笔轴向量叉积的竖直分量带符号累加。首次触地后停止计分，仿真仍继续至结束。');
  add('judge','passed = contact and not floor and turns >= 10',
    'The official result requires a stable full run. Only a formal pass is eligible for a separate geometric audit.',
    '原始判定还要求完整运行且无仿真异常。原判定通过后才进行独立的几何检查。');
  add('audit','diag = analyze(q, None, ground=0, contact=1, warn=False)',
    'The published motion_oracle.py reads the actual 12,001 pen poses. A crossing needs opposite end exchanges, a return, broad cap travel and sufficient directness. Inspect each accepted or rejected crossing in Explain.',
    '原版 motion_oracle.py 读取本次仿真的 12,001 个笔位姿。每个完整绕转要满足两端交换、复位、端点行程和方向性条件。讲解中可以逐圈查看。');
  add('gate','extra = diag["continuous_turns"] and diag["verified_turns"] >= 10',
    'Require at least ten verified turns, a full final 5-second turn, enough net rotation in every 5-second window after the first and net sweep above 63% of travel. The published extra gate covers only the larger program. This page applies it to passing runs of both.',
    '要求至少十个有效整圈、末五秒至少一圈、除首段外每个五秒窗口都达到最低净转量，且净转量超过总转量的 63%。原作只对较大程序追加检查，本页独立检查两种程序的所有原判通过局。');
  const title=cfg.base?t('Choose one of 48 starts','从 48 个起点中选一拍'):t('From one glance to 3,000 commands','看一眼，排好 3,000 拍');
  const summary=t('The hand gets no new readings. The live score and the motion check use the evaluator’s own measurements. Both programs start from the same seed.',
    '手在执行中不再获得新读数。实时分数和整圈检查来自评测器的独立测量。切换程序时开局种子保持不变。');
  return {lines,keys,spans,guide:{title,summary,notes,version:program.version,tables:program.tables,oracle:program.oracle}};
}
