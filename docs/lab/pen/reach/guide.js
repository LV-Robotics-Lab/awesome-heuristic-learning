// The compressed source covers many distinct operations on a single line.
// Pull displayed subexpressions from the exact file obtained by the worker.
export function describe(program,t){
  const raw=program.raw.split('\n'),advanced=!!program.coefficients;
  const lines=[],notes=[],source=[],keys={};
  function add(key,ln,expr,en,cn){
    keys[key]=lines.length;source.push(ln);
    lines.push(expr);notes.push(t(en,cn));
  }
  add('release',0,'e = release_observation(seed)',
    'The evaluator records one noisy reading before the first command. The first three numbers encode the shaft center in the palm frame. The last three give its direction. Both policies get the same six numbers.',
    '评测器在首次动作前记录一次带噪观测。前三项是手掌坐标系中编码后的笔心位置，后三项是笔轴方向。两份程序收到相同的六个数。');
  if(advanced){
    const [point,angle,arrival]=raw[2].trim().split(';');
    add('point',3,point,
      'Inverse tanh recovers scaled coordinates. Dividing by four gives meters. This version uses both horizontal components as well as height.',
      '反双曲正切还原放大后的位置。再除以四就是米。新版同时用到两个平面坐标和高度。');
    add('angle',3,angle,
      'Double the heading so reversing the two ends of the pen gives the same orientation features.',
      '方位角乘二，交换笔的两端后，方向特征保持不变。');
    add('arrival',3,arrival,
      'The height sets a fractional tick w. This estimates when the extra reach should end. It is computed once, before any contact.',
      '高度决定小数拍 w，估计伸指补偿应在何时结束。这里只看松笔时的读数，尚未接触手指。');
    const feature=raw[3].slice(raw[3].indexOf('[p*'),raw[3].indexOf(",'"));
    add('features',4,feature,
      'The 15 features combine three position terms with five heading terms. The Python expression builds this list once for each output. The trace takes values directly from its generator.',
      '三个位置项分别乘五个方向项，得到 15 个特征。原程序为每项输出重新计算这组数，显示值取自实际执行的生成器。');
    add('sums',4,raw[3].trim().replace("'"+program.coefficients+"'","C").replace(feature,'features'),
      'C is the 360-character block in the source. Twenty-four columns each take 15 products. The first 22 sums adjust one joint each. The final two shift the pose sequence. Inspect any column in Explain.',
      'C 代表原文件中的 360 个字符。24 列各累加 15 项，前 22 列决定各关节伸指补偿，后两列调整手势起拍。可在讲解中逐列检查。');
    add('index',5,raw[4].slice(raw[4].indexOf('int('),raw[4].indexOf('::8]')),
      'Select one of eight hand poses. b offsets the sequence immediately. c takes effect when i exceeds w. The trace reads the values passed into int during this Python call.',
      '从八个手势中选取一列。b 从一开始就生效，等拍号 i 超过 w 再叠加 c。这里显示的是此次 Python 调用传给 int 的数值。');
    add('targets',5,raw[4].slice(0,raw[4].indexOf(' for k,d')).trim()+' …',
      'Each pose contains 22 encoded joint targets. During the first few ticks, add a correction that fades to zero as i approaches w. It does not persist in the loop. A target is a motor command, not a measured angle.',
      '每个手势有 22 个编码关节目标。最初数拍叠加伸指补偿，在 i 接近 w 时收至零，循环段不再补偿。目标角是电机指令，关节实际角度可能不同。');
    add('return',5,raw[4].split(';').at(-1),
      'Python returns 48 opening rows and 48 looping rows. One invocation provides every command used in this trial.',
      'Python 返回 48 拍起手动作和 48 拍循环动作。整局只调用一次策略。');
  }else{
    add('index',1,raw[0].slice(raw[0].indexOf('int('),raw[0].indexOf('::8]')),
      'The original 365-byte program uses just height and heading. Its loop starts at a different point for each initial reading.',
      '原版 365 字节程序只用高度和方位来决定循环中的起点，不根据落点额外伸指。');
    add('targets',1,raw[0].slice(raw[0].indexOf('((ord'),raw[0].indexOf(' for c')),
      'A column in the 176-character block selects 22 targets. Decode each character in radians. These are the original 365-byte angles, including on the 17.6 mm pen.',
      '从 176 个字符中取一列，解码为 22 个关节目标角。即使选择 17.6 毫米笔，这里也使用原始 365 字节程序的手势。');
    add('return',1,'play(e) → [], loop',
      'The empty opening means the 48-row loop starts immediately. There are no further sensor updates.',
      '起手段为空，直接执行 48 拍循环，此后不再更新观测。');
  }
  add('row',0,'row = intro[k] if k < n else loop[(k-n) % 48]',
    'At 50 Hz the evaluator selects one of the rows returned by Python. The opening is used once and the loop repeats every 0.96 seconds.',
    '评测器每秒从 Python 返回值中查 50 次。起手动作只执行一次，循环段每 0.96 秒重复一次。');
  add('write',0,'d.ctrl[::2] = row',
    'Write all 22 targets to the even actuator indices. Compare target and measured angle in Explain. No controller-side clipping was added.',
    '将 22 项目标写到偶数控制通道。讲解中可对照目标角和实测角，保留原程序发出的超限目标。');
  add('step',0,'friction(d) → mj_step(m, d)',
    'Four 5 ms physics steps per target. Each uses current joint speed to recompute friction. This updates contact dynamics without changing the precomputed target loop.',
    '每拍含四个 5 毫秒物理步。每步使用实时关节速度更新摩擦，影响接触动力学，手势序列保持不变。');
  add('measure',0,'touch, floor, turns = measure(d)',
    'A floor hit stops turn credit. The evaluator integrates the full 60 seconds even when the pen falls. Opposite rotations cancel.',
    '触地后不再累计圈数，评测器仍跑满 60 秒。正转和反转的贡献相互抵消。');
  add('judge',0,'passed = touch and not floor and turns >= 10',
    'A passing spin requires finger contact, no drop, a stable simulation and at least ten effective turns in one minute.',
    '通过需要手指接触、全程未落地、仿真无异常，并在一分钟内达到至少 10 个有效圈。');
  const title=advanced?t('How does the hand reach for the pen?','手指如何朝落点伸过去？'):
    t('Where does the original loop start?','原始循环从哪一拍开始？');
  const summary=t('L numbers identify the original Python lines. Selected expressions expand one real play call. The remaining rows show the evaluator stepping the hand. Use First touch to inspect the catch.',
    'L 标明 Python 原文件行号。选取的表达式展开同一次真实调用，后续各行是评测器驱动机械手的过程。点「首次接触」查看接笔瞬间。');
  return {lines,keys,source,guide:{title,summary,notes,reach:true,poses:program.poses,coefficients:program.coefficients}};
}
