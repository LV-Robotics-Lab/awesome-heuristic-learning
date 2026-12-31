export function guide(t){
  const lines=[],notes=[],index={};
  function add(name,code,en,cn){
    index[name]=lines.length;
    lines.push(code);notes.push(t(en,cn));
  }
  add('release','eye = drop(scene, seed)',
    'The initial state and the camera reading come from the author’s public seed. The controller also knows the current integration state and the diameter.',
    '从作者公开的种子还原开局和带噪相机读数。控制器还可读取当前仿真状态，并知道笔径。');
  add('goals','target = goals(eye)',
    'The starting motion derives from Weng’s loop. Rulf edits joint 17 at two poses and subtracts 0.75 from the phase constant. Each tick supplies 22 joint targets.',
    '初始动作来自 Weng 的循环。Rulf 改动关节 17 的两项参数，起拍常数减少 0.75。每拍给出 22 个目标角。');
  add('project','normal, m, k = project(…, horizon, …)',
    'Every 48 ticks the controller projects up to 144 ticks in an independent MuJoCo world. It reuses matching segments from the last forecast. At release, the curve shows the pen center’s predicted height across the first 960 ms. The midpoint marks 480 ms. The floor reading covers the whole forecast.',
    '每 48 拍在独立的 MuJoCo 世界中预演最多 144 拍。前次预演仍适用的部分会直接复用。开局曲线显示最初 960 毫秒的笔心高度。中点为 480 毫秒。落地时刻取自整段预演。');
  add('sense','details = classify(fs, t, m, changes)',
    'A predicted drop can trigger a catch or spin intervention. Slow rotation near release is a separate trigger. If neither applies the loop continues unchanged.',
    '预测即将落地时，控制器会考虑接笔或纠正旋转。起初转得过慢也可能触发干预。两者均未发生时，维持原动作。');
  add('menu','menu = rule(fs, "act", mode)["menu"]',
    'Each candidate combines a timing shift, a delay and a six-tick pulse on joint 17. Only the allowed prefix is tried. A catch near the floor gets up to 195 single moves.',
    '每个候选包含相位偏移、延迟和作用在关节 17 的六拍脉冲。只试规则允许的前若干项。即将触地时，最多试 195 个单动作。');
  add('original','probe(…, [0, 0, 0], …) → tune',
    'First check what would happen without intervention. A failed projection stops after its first bad 24-tick block. The live hand stays still during the search.',
    '先预演不干预的结果。若预演失败，在第一个出现落地的 24 拍区间后停止。搜索期间，主场景保持原位。');
  add('single','probe(…, a, …) → recover',
    'Each row is a new physical forecast from the same integration state. The controller grades contact, clearance, rotation, recent rotation and the availability of a backup move. The curve shows the first 960 ms or stops at the drop.',
    '每个候选都从相同的完整积分状态重新仿真。根据接触、是否触地、旋转、后段旋转和备用动作判级。曲线覆盖开头 960 毫秒，若先触地则提前结束。');
  add('picked','answer = rule(fs, "tune", options)',
    'Select a qualifying single action. An index of −1 preserves the previous motion. Round five stops its search here.',
    '选择一个合格的单动作。索引 −1 表示维持原动作。第五轮到此结束搜索。');
  add('request','pkt = request(first_check)',
    'Round six considers a two-move plan only on an imminent initial drop after all 195 single moves fail. This first decision depends solely on information available at release.',
    '第六轮只在开局即将落地且全部 195 个单动作都失败时，才尝试组合动作。首次决策只需用到开局已有的信息。');
  add('screen','screen → menu → bridge → choose',
    'Filter the eight moves that postponed the drop longest. A first move must clear step 104. The menu proposes at most 288 combinations. The first pass uses no test results.',
    '先检查最能延缓触地的八个动作。第一段必须撑过第 104 个物理步。组合菜单最多列出 288 项。首次调用时尚无测试结果。');
  add('bridge','foresee(…, move, …) → bridge',
    'Try a first move followed by a change of phase and a possible pulse. Qualifying plans need contact, no drop, two turns in six seconds, 1.05 turns in the last three seconds and a usable backup.',
    '先执行一段动作，再改变相位并可叠加脉冲。合格需要接触、未落地、六秒转满两圈、末三秒至少 1.05 圈，并有可用的备用动作。');
  add('choose','answer = chain(fs, pkt)[-1]',
    'Stop after three qualifying plans or at the end of the menu. Rank by recent turns, net turns, effort and index. This uses the frozen Python rules without a separate K0 site.',
    '找到三项合格方案或耗尽菜单后停止。先看后段圈数，再按总圈数、动作代价和序号排序。这里直接运行冻结的 Python 规则，不连接 K0 站点。');
  add('first','restore(initial) → first move',
    'Restore the full live state. The switch time is already part of the selected plan. The preview hand cannot move the actual hand.',
    '恢复主场景的完整积分状态。换招时刻已经包含在选中方案里。独立预演不会移动主场景的手。');
  add('switch','phase = (ph + shift) % 48',
    'Check the live state against the predicted switch state before changing the phase. Step again to write the next command.',
    '先核实主场景与预演的换招状态一致，再调整相位。下一步才写入新指令。');
  add('write','ctrl[::2] = targets[(tick + phase) % 48]',
    'Write 22 targets to the even actuator channels. A pulse adds 0.014 radians per unit on channel 34 for six ticks.',
    '在偶数控制通道写入 22 个关节目标角。脉冲每单位给通道 34 增加 0.014 弧度，持续六拍。');
  add('step','friction(qvel) → mj_step(m, d)',
    'The original contact model advances by 5 ms. Four such steps use one command. Each recomputes friction using the current finger speeds.',
    '原接触模型每步推进 5 毫秒，每条指令执行四步。每一步都按当前手指速度重算摩擦。');
  add('judge','score(q, touch) → history',
    'Pass requires contact, no drop or simulation warning and ten effective net turns in 60 seconds. Credit ends just before the first floor hit. The paired test requires both pen sizes to pass.',
    '通过需要接触过笔、全程无触地和仿真警告，并在 60 秒内净转至少十圈。落地前才累计有效圈数。一对开局要两种笔径都通过。');
  return {lines,index,guide:{title:t('When is switching moves worth it?','何时值得中途换招？'),
    summary:t('The camera reading starts the motion. Full simulation state drives each forecast. The main simulation waits while the second world tests moves. L numbers point to the original physics.py.',
      '相机读数给出初始动作。此后控制器用完整状态预演。副本测试动作期间，主场景停在当前时刻。L 标记对应原版 physics.py 行号。'),notes}};
}
