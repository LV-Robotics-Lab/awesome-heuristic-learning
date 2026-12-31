const quote=s=>s.replaceAll('\n','\\n');
export function describe(cfg,program,t){
  const lines=[],notes=[],indices={},python=[];
  function add(key,text,en,cn,isPython=false){
    indices[key]=lines.length;
    lines.push(text);notes.push(t(en,cn));python.push(isPython);
  }
  const spin=cfg.key==='spin',hold=cfg.key==='hold',skip=cfg.variant==='skip';
  add('reading','e = drop(model, data, seed)',
    'At release the evaluator samples one noisy observation in the palm frame. Three values encode the pen center as 0.25 tanh(4 position), followed by three components of its long axis. This is the last measurement the program sees.',
    '释放时评测器提供一次手掌坐标系下的带噪观测。前三个数是笔心位置的编码 0.25 tanh(4 × 位置)，后三个是笔轴的方向分量。动作开始后程序不会再读笔的状态。');
  if(cfg.look)add('sensor','e = '+cfg.expr,
    'Change the camera reading only. h0 = 0.2327753274397071 is the encoded center height. A fixed direction points along the positive x axis. The pen still falls from the same position and angle.',
    '只替换交给程序的相机读数。h0 = 0.2327753274397071 是标称中心高度的编码值。固定方向指向 x 轴正向。实际的笔仍从同一位置、同一朝向落下。');
  add('packed','packed = '+quote(program.representation),
    spin?'The literal in the submission has 22 rows of 32 characters. Each row stores eight values for each of four functions, in this order. The first two groups drive spinning and catching. The third holds the shared correction. The last adjusts the grip. Orange marks the current joint targets. Blue marks the offsets used to derive them.':
    hold?'The literal contains 176 bytes. Each of 22 rows gives eight targets for a joint. Python converts each byte j into j / 36 − 2 radians. Escapes like \\x14 represent a single byte.':
    'The original Python string has 176 characters, arranged by joint. Its eight columns are eight hand poses. Orange follows the 22 characters selected for the current pose.',
    spin?'原串按 22 个关节分行，每行 32 个字符。依次是旋转、接笔、共用修正系数、调整四组，每组八个。橙色是当前选中的手势参数，蓝色是用来微调它们的系数。':
    hold?'共 176 个字节。每个关节一行，一行八个手势。每个字节 j 解码为 j / 36 − 2 弧度。\\x14 这样的转义序列只表示一个字节。':
    '原始字符串共 176 个字符，按关节分行，八列对应八个手势。橙色标出当前选中的 22 个字符。');
  const meaning={
    e:spin?['a, b, c encode the position. x and y give the horizontal direction of the pen. The vertical axis component is ignored.',
      'a、b、c 编码笔心位置。x、y 是笔轴在平面上的方向，最后一个分量没有参与决策。']:
      ['x, y, z encode the position. a and b are horizontal components of the shaft direction.','x、y、z 编码笔心位置。a 和 b 是笔轴方向的两个水平分量。'],
    z:['The imaginary part of the fractional complex power varies with heading. The integer and remainder select one of eight groups. Both ends of the pen can lead.',
       '复数小数次幂的虚部随笔轴方向变化。取整再取余，从八组手势中选一组。笔的两端都可能朝前。'],
    t:['ord reads a Unicode code point. Division, wraparound and subtraction turn all 704 code points into signed values. Each joint has its own 32 values.',
       'ord 取字符的 Unicode 码点。除法、取余和减法将 704 个码点还原成带符号数值，每个关节 32 个。'],
    s:['A negative slope between −0.88 and 0 identifies the headings for which this program pauses before spinning.',
       '笔轴斜率在 −0.88 与 0 之间时，这份程序会在旋转之前停留一段时间。'],
    L:['The weak sector starts at column 1, counting from 0. Otherwise the release determines the offset. Each pose lasts seven ticks in a 56-tick cycle.',
       '易掉笔区从第 1 列起步，编号从 0 开始。其他方向用位置和朝向算偏移。每七拍换一个手势，共 56 拍。'],
    _intro:spin?['For 24 ticks use the catch pose, then for 24 use the adjustment pose. One projected position error nudges both in opposite directions. The hand then starts the spin wherever the pen has settled.',
       '前 24 拍接笔，后 24 拍调整。由位置算出的同一个偏移量对两个手势作方向相反的微调。之后从笔实际停留的地方开始旋转。']:
       hold?['When s is true, repeat the first row for 31 ticks, or 620 ms. Otherwise the opening is empty.',
       's 成立时重复第一行 31 拍，也就是 620 毫秒。否则没有等待段。']:
       ['The 365-byte policy begins its loop immediately.','365 字节版直接进入循环。'],
    _loop:spin?['Each of the eight bytes in TS<><EOT selects a starting tick for one heading. The hand advances one column every six ticks, repeating every 0.96 seconds.',
       'TS<><EOT 的八个字节分别指定八种朝向的起拍。每六拍换一列，0.96 秒一圈动作。']:
       hold?['L is the full sequence of 56 rows. After the optional hold it repeats every 1.12 seconds.',
       'L 就是 56 行的完整循环。可选的等待结束后，它每 1.12 秒重复一次。']:
       ['The axis heading and center height set the starting tick. Every sixth tick advances to another column. Each character sets one angle in radians.',
        '笔轴朝向和笔心高度决定起拍。每六拍进入下一列。每个字符给出一个弧度制关节角。']
  };
  for(const [label,text] of program.decisions)add(label,text,...meaning[label],true);
  add('reply','intro, loop = play(e)',
    'The function has returned every target. The remaining lines belong to the evaluator. Only the simulator updates contacts and observes the moving pen.',
    '程序已经给出全部目标角。后面是评测器的操作，接触更新和笔的运动观测都由仿真器完成。');
  if(skip)add('skip','intro = []',
    'Timing experiment. Discard only the 31 opening ticks when present. Keep all 56 original loop rows, including the start selected for this release.',
    '等待消融实验。仅去掉可能出现的 31 拍等待。56 行循环保持原样，包括这个开局选定的起拍。');
  add('select','row = intro[k] if k < n else loop[(k - n) % len(loop)]',
    'k counts 20 ms control ticks from release. n is the opening length. Only the loop repeats.',
    'k 从松笔起计数，每拍 20 毫秒。n 是起手长度，只有后续动作循环播放。');
  add('apply','data.ctrl[::2] = row',
    'Write all 22 targets in radians. Compare them with the actual joint angles under Explain.',
    '向偶数编号的执行器写入 22 个目标角，单位为弧度。在讲解中可以对照关节实测角。');
  add('step','step_with_friction(model, data, 4)',
    'Four 5 ms steps per tick. Each step updates joint friction from velocity. A pass requires contact, ten effective turns and no floor hit in 60 seconds. A drop ends the display immediately.',
    '每拍推进四次，每次 5 毫秒，先按关节速度更新摩擦力。60 秒内必须接触过手、达到十个有效圈且没有落地。落地时展示立即停止。');
  return {lines,indices,guide:{notes,python,
    title:cfg.look?t('What sets the first tick?','第一拍由什么决定？'):spin?t('Two poses before the spin','旋转前的两个手势'):hold?t('When does waiting help?','什么时候等一等更好？'):t('Start spinning at release','释放后立即开始旋转'),
    summary:cfg.look?t('The original function uses height e[2] and the horizontal direction e[3:5] once. The tiny complex power encodes the heading in its imaginary part. Read the first pose and its duration to recover the start of the 48-tick loop.',
      '原函数只读一次高度 e[2] 和水平方向 e[3:5]。复数小数次幂的虚部编码朝向。从返回的第一个手势和持续拍数可以读出 48 拍循环的起拍。'):t('Python reads six numbers once and returns two sequences. The trace expands the submitted expression and names the literal packed. The simulator applies one row at a time. Columns are numbered from zero.',
    'Python 一次读取六个数，返回两段动作。逐行界面将紧凑表达式展开，把原始常量命名为 packed。仿真器每次执行一行，列号从零开始。'),
    literal:program.representation,codes:program.values,indices}};
}
