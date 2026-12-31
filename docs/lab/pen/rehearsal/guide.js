// The source column maps genuine suspension points to lines in the verified file.
// The last five rows are evaluator operations executed outside the Python policy.
export function describe(cfg,program,t){
  const raw=program.raw.split('\n'),keys={},lines=[],notes=[],source=[];
  const span=(a,b,join=' ')=>raw.slice(a-1,b).map(x=>x.trim()).join(join);
  function add(key,n,expr,en,zh){
    keys[key]=lines.length;source.push(n);lines.push(expr||raw[n-1].trim());notes.push(t(en,zh));
  }
  add('release',0,'eye = observe(hand, camera_noise)',
    'A single noisy reading in the fixed palm frame. The first three components encode position. The other three give the long axis. Neither policy receives the seed, exact drop pose or future contacts.',
    '松笔时只读一次。前三项编码笔心在固定手掌坐标系中的位置，后三项给出笔轴方向。程序看不到种子、真实初始位姿和之后的接触。');
  if(cfg.plan){
    add('loop',61,'',
      'The original 365-byte program computes the 48 rows of 22 targets. Python first constructs the full candidate list, then generates candidates again on demand in choose. Both calls use the very same reading.',
      '原始 365 字节程序算出 48 行、每行 22 个目标角。Python 先构建完整候选列表，随后在 choose 内按需再次生成。两次调用使用同一次观测。');
    add('shift',64,'',
      'Rows move by 0, +2, −2, +4 or −4 ticks. A positive phase picks a later row first. Two ticks span 40 ms.',
      '起拍依次偏移 0、+2、−2、+4、−4 拍。正偏移会先读靠后的行。两拍相当于 40 毫秒。');
    add('palm',21,'mj.mj_forward(m,d)  # palm',
      'Reset a separate copy of the 16 mm model. Zero its finger positions and compute the palm frame. The scored model stays untouched.',
      '重置独立的 16 毫米场景副本，手指角度归零，求出掌心坐标系。正式仿真保持在初态。');
    add('inverse',24,span(23,24,'\n'),
      'Inverse tanh decodes the measured position. Rotate both position and direction into world coordinates. Sensor noise remains.',
      '用反双曲正切还原测量位置，位置和方向均转回世界坐标。传感器噪声仍在。');
    add('center',30,'',
      'Intersect a ±8 mm error box with the allowed release range, then take the midpoint along each axis. Clip the inferred pitch to ±0.17 rad.',
      '把 ±8 毫米误差区间与允许的投放范围求交，逐轴取中点。估算俯仰角限制在 ±0.17 弧度。');
    add('height',65,'',
      'Estimate how many 20 ms ticks the fall to 155 mm above the floor takes. This uses the inferred height.',
      '根据估计高度算出笔落至离地 155 毫米需要几拍。每拍 20 毫秒。');
    add('hold',68,span(68,69),
      'Use the first h−4 commands, repeat row h+lag eight times, then rotate the loop to that row. The lag takes −1, +1, −3 and +3.',
      '先取前 h−4 条指令，连续八拍保持第 h+lag 行，然后从这一行开始循环。lag 依次取 −1、+1、−3、+3。');
    add('scale',73,span(72,73,'\n'),
      'Scale all 22 angles for the first 19 commands only. Both ×0.78 and ×1.16 revert to the submitted angles at tick 19.',
      '只缩放开头 19 拍的全部 22 个角度。第 19 拍起，两种方案都恢复原始角度。');
    add('offset',83,'',
      'Three fixed shifts are tried in both directions around the estimate. Clip each component within the published limits.',
      '对估计值施加三组正负偏移，每个分量裁到程序给出的范围内。');
    add('cases',87,'',
      'Each of the seven hypotheses contains x, y, z, yaw and pitch. The first one is the estimated center. They all come from the one observation.',
      '每个假设含 x、y、z、偏航角和俯仰角。第一组是中心估计，七组全部来自一次观测。');
    add('candidate',91,'',
      'Try the original first, then shifts, holds and amplitude changes. The short simulations use the first 52 commands of each sequence.',
      '先试原方案，再依次试相位、停留和幅度变化。短试算取每个序列的前 52 条指令。');
    add('guess',43,'mj.mj_forward(m,d)  # trial',
      'Start the speculative world at the indicated guess. The left view now follows this simulated hand. The scored release has not moved.',
      '在当前假设的位姿上启动试算。画面切到试算用的手，正式开局的笔仍未移动。');
    add('cmd',48,'',
      'Write 22 target angles to the even actuator channels in the trial world. This stop comes before integration.',
      '将 22 个目标角写入试算场景的偶数执行器通道，此处尚未推进物理时间。');
    add('step',51,'mj.mj_step(m,d)  # ×4',
      'Each forecast tick makes four real mj_step calls. Before each step friction decays from static toward kinetic according to squared joint speed.',
      '试算每拍实际调用四次 mj_step。每次推进前根据关节速度的平方，从静摩擦向动摩擦衰减。');
    add('low',52,'',
      'Reject a hypothesis immediately when its pen center falls below 100 mm. The full evaluation instead checks the lowest point of the shaft after each physics step.',
      '若笔心低于 100 毫米，立即否决该次试算。正式计分会在每个物理步检查笔的最低点。');
    add('sum',55,'',
      'Accumulate signed area from successive projected pen axes once per control tick. Negative rotation is preferred in this short test.',
      '按控制拍累加相邻笔轴投影的有向叉积。这个短期判据偏好负向旋转。');
    add('short',57,'',
      'After 1.04 s the signed sum must be below −1.27, |y| below 45 mm, |x + 105 mm| below 47 mm and z above 113 mm. The panel labels the first failed condition.',
      '1.04 秒时要求累计量低于 −1.27、|y| 小于 45 毫米、|x + 105 毫米| 小于 47 毫米、z 高于 113 毫米。面板标出首个未满足的条件。');
    add('miss',95,'',
      'Count only tests that actually ran. Empty cells remain untested. The value compares current misses against the incumbent limit.',
      '只累计实际运行过的试算，空格表示没有执行。当前失败次数与已有最佳记录比较。');
    add('prune',96,'',
      'Stop testing a candidate as soon as it cannot strictly improve the best score. Earlier candidates win ties.',
      '当前失败数一旦追平最佳记录就停止该候选。平局保留先前方案。');
    add('best',99,span(98,99,'\n'),
      'A strictly better candidate becomes the provisional choice. The fraction gives its short-test successes out of seven.',
      '仅在失败数严格减少时更新暂选方案。分数表示七个短试算中成功的次数。');
    add('perfect',100,'',
      'Seven acceptable forecasts terminate the search. Longer-term contact dynamics can still cause a drop.',
      '七次试算都满足条件时结束搜索。更长时间的接触运动仍可能造成落笔。');
    add('select',104,'',
      'Choose indexes into the list built at entry. The selected row count and phase are shown here. No extra trials are filled in for display.',
      '用 choose 的返回编号检索进入函数时建好的列表。此处显示被选序列的行数和方案，不补跑被跳过的试算。');
    add('return',105,'',
      'Send a 30-tick opening and a 48-tick repeat to the unchanged scored world. All later commands are fixed. Short-trial scores never enter the final verdict.',
      '把 30 拍起手和 48 拍循环交给仍在初态的正式场景。后续动作已固定，试算结果不参与最终计分。');
  }else add('return',1,'intro, loop = play(eye)',
    'The original one-line program uses just height and the horizontal heading. It decodes eight poses from 176 code points and repeats a 48-row loop without an opening or forecast.',
    '原始单行程序只用高度和水平方向，从 176 个字符解出八个手势。直接循环 48 行指令，没有起手段和试算。');
  add('slot',0,'i = k if k < start else start + (k-start) % 48',
    'The evaluator takes a fresh command every 20 ms. The clock alone chooses a row after the opening.',
    '评测器每 20 毫秒取一行。起手段结束后完全按时钟循环。');
  add('write',0,'d.ctrl[::2] = targets[i]',
    'The 22 actuator targets are the angles returned by Python. Compare them with the measured joint angles in Explain.',
    '执行器接收 Python 返回的 22 个目标角。可在讲解中对照实测关节角。');
  add('advance',0,'advance()  # 5 ms',
    'The full trial also uses four 5 ms substeps per command. Velocity updates friction in the simulator. The program receives no new input.',
    '正式仿真每拍也有四个 5 毫秒子步。关节速度用于更新物理摩擦，程序不会获得新输入。');
  add('measure',0,'measure()  # contact, floor, turns',
    'Measure effective turns every physics step until floor contact. Opposite motion cancels. Integration continues to 60 s, even after a drop.',
    '逐物理步累加有效旋转，反方向的运动互相抵消。触地时停止累计，但仿真仍跑满 60 秒。');
  add('judge',0,'score = verdict()',
    'A pass requires a stable simulation, hand contact, no floor contact and at least ten effective turns. The verdict uses all 12,000 substeps.',
    '通过需要仿真无异常、手与笔有接触、笔未触地，并在 12,000 个物理步内达到至少 10 个有效圈。');
  const title=cfg.plan?t('Seven guesses from one glance','只看一眼，试算七个可能开局'):
    t('Eight poses, one starting tick','八个手势，一个起始拍');
  const summary=cfg.plan?t('An L in the result points to the verified Python line. Each guess resets the trial clock. Playback compresses the trials. Select a cell to inspect it. The 60 s clock starts when play returns.',
    '输出里的 L 对应 Python 原文行号。每个假设都从零开始试算，画面加速展示。点格子可查失败条件。正式的 60 秒计时从 play 返回开始。'):
    t('The same 16 mm release, scored using the original 365 B program. The last rows belong to the evaluator.',
      '相同的 16 毫米松笔条件，直接使用原始 365 字节程序。末几行属于评测器。');
  return {lines,source,keys,guide:{title,summary,notes,loop:program.loop,version:program.version}};
}
