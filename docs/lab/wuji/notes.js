// Readable expansion of the active program, followed by the evaluator.
// Keep one explanation per executable line. Technical names match the source.
export function describe(name,t,packed,schedule){
  const pinky=name==='pinky',paced=name==='paced',balls=pinky||name==='clock';
  const width=balls?4:6,zero=balls?76:58;
  const lines=[],notes=[];
  function line(code,en,cn){lines.push(code);notes.push(t(en,cn))}
  let title,summary;
  if(pinky){
    title=t('When does the little finger change the grip?','小指何时让手提前换姿势？');
    summary=t('Pinky uses the same four poses as Clock. On the video’s validation start, the first check at 0.710 s reads 0.256 and −0.380 rad. Their weighted sum is 0.2085, just below 0.211. Watch the early-switch count increase.',
      'Pinky 和 Clock 共用四种手势。在作者视频的验证集起点，第一次检查发生在 0.710 秒。两个关节读数为 0.256 和 −0.380 弧度，加权和 0.2085 略低于 0.211，触发提前切换。');
    line('gate = i % 296 == 109',
      'The phase counter starts at 11. Check once per cycle, 72 ms into pose 1. Between checks the program reads no sensors.',
      '相位计数器从 11 起步。每个循环只在第 1 号手势保持到 72 毫秒时检查一次，其余时间不读传感器。');
    line('jump = gate and q[16] + q[19]/8 < .211',
      'Python short-circuits this comparison. Only at the gate do MCP and DIP share a sample delayed 2, 4 or 6 ms. Each angle has a fixed random offset (σ 0.0005 rad) and fresh noise (σ 0.001 rad), rounded to 0.001 rad. The balls are never observed.',
      '按 Python 的短路规则，只有检查时刻才会读取小指掌指关节和远端指间关节。两数来自同一帧，延迟 2、4 或 6 毫秒。各关节叠加固定偏差（标准差 0.0005 弧度）和逐次噪声（标准差 0.001 弧度），再舍入到 0.001 弧度。程序看不到球的位置。');
    line('i += 1 + 39*(i == 108) + 33*jump',
      'Advance one tick. The one-time 39-tick skip sets the startup rhythm. A triggered check skips another 33 ticks, shortening this pose from 148 to 82 ms.',
      '每次推进一拍。启动时额外跳过 39 拍。之后若触发提前切换，再跳过 33 拍，把该手势从 148 毫秒缩短为 82 毫秒。');
    line('pose = i // 74 % 4','Select a column from 0 to 3 using the updated phase.','用更新后的相位选取第 0 到第 3 列。');
  }else if(balls){
    title=t('Can a clock alone keep two balls turning?','只看时间能让双球一直旋转吗？');
    summary=t('Clock issues one of four poses to 20 position servos every 2 ms. It never reads a finger or a ball. Run the same release with Pinky to see what two encoder readings change.',
      'Clock 每 2 毫秒为 20 个位置伺服器选一次手势，手指和球的位置都不参与决策。切换到相同起点的 Pinky，可以看到两个关节读数带来的变化。');
    line('i = t + 12 + 39*(t > 96)',
      't counts 2 ms steps from zero. The initial offset and one-time skip make the first two poses last 124 and 70 ms.',
      't 从零开始，每步 2 毫秒。初始偏移和一次跳步，使前两个手势分别保持 124 和 70 毫秒。');
    line('pose = i // 74 % 4',
      'After startup, each of the four poses lasts 74 ticks or 148 ms. The two balls usually exchange places during one cycle.',
      '启动后，四个手势各保持 74 拍，即 148 毫秒。每循环一次，双球通常交换一次位置。');
  }else if(paced){
    title=t('How can a timer make a die pause nine times?','定时程序怎么让骰子依次停九次？');
    summary=t('Paced aims for 1 → 3 → 6 → 4 → 1 → 3 → 6 → 4 → 1 → 3. The program reads only time. Face changes and holds are measured independently in MuJoCo.',
      'Paced 的目标顺序为 1 → 3 → 6 → 4 → 1 → 3 → 6 → 4 → 1 → 3。程序只读取时间，翻面和停顿由 MuJoCo 仿真结果独立判定。');
    line('k = min(t, 289) % 33',
      'Each command lasts 20 ms. The 33-command rhythm repeats until index 289, where the controller freezes the schedule for the finish.',
      '每条指令保持 20 毫秒。每 33 条指令形成一个循环，从 t = 289 起固定在同一手势。');
    line('pose = b"'+schedule+'"[k] % 6',
      'The six pose durations are 4, 5, 3, 14, 4 and 3 commands. The ASCII codes 48 through 53 modulo 6 give the six pose indices.',
      '六个手势依次占 4、5、3、14、4、3 条指令。字符编码 48 到 53 对 6 取余，就得到手势编号。');
  }else{
    title=t('Why does the die keep tumbling?','骰子为什么可以连续翻滚？');
    summary=t('Lite cycles through six hand poses. Its arguments h and g are unused. The evaluator watches the rotation and upward faces, while the program sees only a 50 Hz clock.',
      'Lite 轮流执行六个手势，参数 h 和 g 没有被使用。评测器观察旋转和朝上的面，程序只看 50 赫兹的时钟。');
    line('pose = t // 5 % 6',
      'Each pose lasts five 20 ms commands. A full cycle takes 600 ms. Missing a flip cannot alter the timing.',
      '每个手势持续五条 20 毫秒指令，一轮共 600 毫秒。漏翻一次也不会改变时序。');
  }
  if(!balls)summary+=' '+t('The paired die releases use the same random draw at 1× (±3 mm per axis, ±5° yaw) or 2× (±6 mm, ±10°). Select the packed line to check the actual offsets. The browser evaluates the fixed program at each command. The Python evaluator computes those same commands before simulating.',
    '配对开局使用同一组随机数。1× 时每轴偏移最多 3 毫米、偏航最多 5°，2× 时分别为 6 毫米和 10°。点开 packed 行查看实际偏移量。浏览器逐拍计算固定时序，Python 评测器在仿真前计算同一组指令。');
  line('packed = b"'+packed+'"',
    'Each of 20 joints owns '+width+' consecutive bytes. The original Python includes the entire table. Switch table units to see the bytes or the joint angles.',
    '20 个关节各占连续 '+width+' 个字节。原始 Python 包含整张表，切换表格单位即可查看字节或关节角度。');
  line('codes = packed[pose::'+width+']',
    'Start at the pose index and take every '+width+'th byte, one per joint. The fingers run from thumb to little finger, four targets each.',
    '从手势编号开始，每隔 '+width+' 个字节取一个数。从拇指到小指，每根手指各有四个目标角。');
  line('return [(b - '+zero+') * .04 for b in codes]',
    'Subtract '+zero+' and multiply by 0.04 radians per unit. These are absolute position targets. The byte count covers the original function and its constants.',
    '每个数减去 '+zero+'，再乘以 0.04 弧度。这些值都是绝对目标角。标注的字节数涵盖原始函数及其常量。');
  line('d.ctrl[:] = p('+(pinky?'q':balls?'t':'t, h, 0')+')',
    'The evaluator writes all 20 outputs to the original hand servos. The numbered lines expand the Python expression and include the simulation loop. Original shows the unmodified policy.',
    '评测器把 20 个输出写入原始模型的位置伺服器。逐行显示会展开 Python 表达式，并展示外部仿真循环。原始代码页保留作者的程序原文。');
  if(balls){
    line('step_and_measure_orbit()',
      'A 2 ms step advances both free balls. The scorer projects their centers into the tilted palm plane. Reverse rotation subtracts from clockwise turns. Only contact with the hand counts for each ball.',
      '双球随仿真推进 2 毫秒。评分时把球心投影到倾斜的手掌平面，反向转动要扣除。每个球的接触只计它与手的接触。');
    line('if t == 29999: score()',
      'In 60 s require 30 net turns, ≥0.15 in every second and ≥0.5 in every two seconds. Each ball must stay above 3 mm, within 85 mm of the grasp center and out of contact for at most 200 ms. Planar separation must exceed 24 mm. Solver and timing checks also apply.',
      '60 秒内净转至少 30 圈，每个连续 1 秒至少 0.15 圈、连续 2 秒至少 0.5 圈。球心要高于 3 毫米、距抓握中心小于 85 毫米，且连续脱手不超过 200 毫秒。平面间距须超过 24 毫米，还要通过求解器和时间检查。');
  }else{
    line('for _ in range(10): step_and_measure()',
      'Each command drives ten 2 ms physics steps. Each step contributes its signed rotation around world Y. A face is confirmed after 15 consecutive samples with an upward component of at least 0.84.',
      '每条指令驱动十步仿真，每步 2 毫秒，逐步累加绕世界 Y 轴的有向转角。某面的朝上分量连续 15 帧至少为 0.84 才确认该面。');
    line('if t == 299: '+(paced?'judge_and_check_stops()':'judge()'),
      'Require two net turns in 6 s, ≥0.25 per two-second block, ≥0.125 in the last second, eight adjacent changes and four faces. The scorer checks stability, reach, contact gaps, final contact and penetration.'+
      (paced?' Also require all nine ordered stops and a settled 3. Each 120 ms hold needs the same face ≥0.90 up, angular travel ≤0.18 rad and center travel ≤6 mm.':''),
      '6 秒内净转至少 2 圈，每段 2 秒至少 0.25 圈，最后 1 秒至少 0.125 圈。还要至少 8 次相邻翻面、出现 4 个不同面，并检查稳定性、范围、接触间隔、末段接触和穿透。'+
      (paced?' 还须严格依序停九次，最终稳定在 3。每次 120 毫秒内，同一面的朝上分量须至少为 0.90，角路程不超过 0.18 弧度，骰子中心路程不超过 6 毫米。':''));
  }
  return {lines,guide:{title,summary,notes}};
}
