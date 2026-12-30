// Short readings of the operations emitted by revo91.js, in the same order.
export function describe91({zh,key,offset,literal,amplitude,fixed,raw}){
  const t=(en,cn)=>zh?cn:en;
  const offsetMM=offset.map(x=>(1000*x).toFixed(3)).join(', ');
  const control=fixed||key==='low';
  const start=control||key==='nominal'?t('Original start.','原始开局。'):
    t('Offset #'+key+' · XYZ ('+offsetMM+') mm.','偏移 #'+key+' · XYZ ('+offsetMM+') mm。');
  const title=fixed?t('Hold all 21 commands steady','21 路指令保持不变'):
    t('One byte sets both bias and phase','一个字节决定偏置和相位');
  const summary=start+' '+(fixed?
    t('This static control from lab.py holds every command at 0.5. The evaluator measures any movement left after the hand closes.',
      '这个对照来自 lab.py。所有指令固定为 0.5，评测器记录手掌闭合后小球的剩余运动。'):
    t('Each joint follows the same clock at a different phase. Amplitude '+amplitude.toFixed(2)+'. The controller cannot see the ball.',
      '各关节遵循同一个时钟，相位各异。振幅为 '+amplitude.toFixed(2)+'。控制器不读取球的位置。'))+' '+
    t('This port runs MuJoCo 4.2.0. The 103 B experiment uses 3.15.0 and a different turn counter.',
      '此移植版运行 MuJoCo 4.2.0。103 B 实验使用 3.15.0，计圈方法也不同。');
  const rows=fixed?[
    ['d.ctrl = .5',t('Broadcast the same command to all 21 motors. This control uses no clock or sensors.',
      '给全部 21 个电机写入相同指令。此对照不读取时钟或传感器。')]
  ]:[
    [raw.split('\n')[1],t('Decode the 21 ASCII bytes in actuator order. Channel 5 controls the thumb.',
      '按执行器顺序展开 21 个 ASCII 字节。第 5 号通道控制拇指。')],
    ['rest = x/80 - .4',t('Each byte sets a different center. The thumb channel uses 46/80 − 0.4 = 0.175.',
      '每个字节给出一个基准值。拇指通道为 46/80 − 0.4 = 0.175。')],
    ['phase = x + 16*d.time',t('Reuse that same byte as a phase offset in radians. Only the clock changes.',
      '同一个字节还给出以弧度为单位的相位偏移。只有时钟在变。')],
    ['s = sin(phase)',t('Evaluate the sine at each of the 21 phases. The call list records each actual sine evaluation.',
      '对 21 个相位逐个求正弦。调用面板记录每次真实计算。')],
    ['d.ctrl = rest + '+amplitude.toFixed(2)+'*s',t('Write the commanded values before advancing physics. The requested targets can differ from measured finger positions.',
      '在物理步进前写入所有目标值。这些是电机指令，和实际关节位置可能不同。')]
  ];
  rows.push(
    ['mj.mj_step(model, d)',t('Advance the hand and ball by 2 ms. Only this operation moves the rendered scene.',
      '手和球向前模拟 2 毫秒。只有执行这一步，画面中的物体才会运动。')],
    ['peak = max(peak, norm(ball.xpos-origin))',t('Measure from the model’s original ball center, even for a shifted start. Keep the largest distance.',
      '无论开局是否偏移，都从模型的原始球心测量并保留最大距离。')],
    ['dropped = peak >= .07 or invalid',t('Stop with −10 at 70 mm, nonfinite position or a stalled clock.',
      '达到 70 毫米、球位置出现非有限值或时钟没有前进时终止，得分 −10。')],
    ['air += int(geom not in d.contact.geom)',t('Count every step without the ball geometry in the contact list, including startup.',
      '接触列表中找不到球时，计一次无接触步。启动阶段也计入。')],
    ['if i >= round(.4 / dt):',t('The first 200 steps do not count towards turns. i is zero-based.',
      '前 200 步不计圈数。步号 i 从 0 开始。')],
    ['    turns += ball.cvel[2]*dt / (2*pi)',t('Integrate signed world-Z angular velocity. Reversals subtract turns.',
      '积分绕世界 Z 轴的有向角速度。反转时圈数会减少。')],
    ['return -10 if dropped else turns - air*dt',t('The score subtracts seconds without contact. ','得分等于圈数减去无接触秒数。')+
      (control?t('The author reports this control separately.','作者单独报告这个对照。'):
       t('Passing requires at least one net turn and no drop.','通过要求至少净转一圈且没有掉球。'))]
  );
  return {lines:rows.map(r=>r[0]),guide:{title,summary,notes:rows.map(r=>r[1]),revo91:{literal,amplitude,fixed}}};
}
