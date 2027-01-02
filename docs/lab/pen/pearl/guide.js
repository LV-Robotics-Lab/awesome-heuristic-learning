export function makeGuide(cfg,t,zero){
  const notes=[
    t('Read the pen once, at release. The first three numbers encode noisy position relative to the palm. The last three give its axis.','只在松笔时读一次。前三个数编码掌心坐标系中的带噪位置，后三个数是笔轴方向。')
  ];
  if(cfg.name==='365b'){
    notes.push(
      t('The imaginary component of a very small complex power is almost the in-plane angle times 10⁻⁶.','复数取很小的幂，所得虚部近似为平面角乘以 10⁻⁶。'),
      t('Combine orientation and encoded height to pick a starting point within 48 control ticks.','合并朝向和编码高度，确定在 48 拍中从哪里开始。'),
      t('Read every eighth character of the 176-character table to get one pose for 22 joints. The selected column changes every six ticks. The original player skips the entry sequence.','176 个字符每隔八个读一个，得到 22 个关节的目标角。每六拍换一列。这份原程序没有入手段。')
    );
  }else{
    notes.push(
      t('Undo the camera’s tanh encoding for the palm-relative y and z coordinates.','用反双曲正切把掌心坐标系的 y 和 z 还原为米。'),
      t('Rotate those two coordinates into a vertical height using the fixed palm calibration.','按手掌标定角，把这两个分量换算成竖直高度。'),
      t('Measure how far the pen has turned around the vertical axis. The answer is in radians.','把笔轴投影到水平面，用弧度表示它绕竖直轴的方向。'),
      t('Estimate the number of 20 ms ticks before the pen falls to a height of 145 mm.','用自由落体公式估计笔落到 145 毫米高度需要几个 20 毫秒的控制周期。'),
      t('A half-turn gives the same grip. Convert the angle to ticks and subtract the time the fingers have before contact.','笔转半圈后抓法相同。把角度换成拍数，再减去落笔前的时间。')
    );
    if(cfg.name==='handoff'){
      notes.push(
        t('Add the stored offset, round to the nearest even integer on ties, and wrap to 50 ticks.','加入原程序的偏移量，恰好半拍时向偶数取整，按 50 拍取余。'),
        t('Each entry pose lasts five ticks. Skip the indicated prefix of the first two cycles.','每个入手手势保持五拍。在最初两个周期中跳过对应的拍数。'),
        t('Expand ten repeatedly used poses to a 50-tick loop.','把每轮重复使用的十个手势展开成 50 拍。')
      );
    }else{
      notes.push(
        t('Subtract the reference phase computed once from the stored demonstration','减去载入时从示范观测计算的参考相位')+' ('+zero.toFixed(4)+'). '+t('Round and wrap to one period.','取整后按周期取余。'),
        t('Start later in the two-cycle catch sequence. The repeating sequence itself stays unchanged for every release. See Original for the entire angle table.','入手动作有两个周期，从中途开始。每次开局之后重复的动作表都相同。在「原始代码」里能看到完整的关节角表。')
      );
    }
  }
  notes.push(
    t('Has the hand used up the entry sequence for this release?','当前开局的入手段用完了吗？'),
    t('Take the next entry pose, one angle per joint. The live row number refers to the untrimmed file.','取入手段的下一个手势，每关节一个目标角。画面显示原文件未截取前的行号。'),
    t('Once the entry sequence ends, the hand repeats the same cycle.','入手段结束后，手指重复同一个循环。'),
    t('Index the cycle by elapsed ticks since the end of the entry sequence. Each row lasts 20 ms.','从入手段结束时重新计时，按周期取余。每行控制 20 毫秒。'),
    t('Write the 22 joint targets into the even actuator slots. The odd slots keep their original settings.','把 22 个目标关节角写入偶数编号的执行器槽，奇数槽保留原值。'),
    t('A 50 Hz command spans four 5 ms physics steps.','控制频率为 50 Hz，每拍需要四个 5 毫秒的物理步。'),
    t('The simulator updates joint friction from speed. The player never receives this measurement.','仿真器按关节速度更新摩擦力，策略收不到这些读数。'),
    t('MuJoCo integrates the current motor targets, contacts and gravity.','MuJoCo 结合当前电机目标、接触力和重力推进仿真。'),
    t('Track the pen’s lower edge and signed rotation. The first floor hit freezes rotation credit. Reverse motion cancels forward motion.','记录笔的最低点和带方向的转数。首次触地后停止计分，反向转动会抵消正向部分。'),
    t('A pass requires hand contact, at least 10 net turns and a full minute off the floor without a solver warning.','通过要求为至少触笔一次，净转数不低于十圈，一分钟内从未落地且求解器无警告。')
  );
  return {title:t('One reading, then a minute of motion','一次观测，控制一分钟'),
    summary:t('Compare players on exactly the same release. The browser computes every joint target and simulates all 12,000 physics steps. The reconstructed tables were fitted offline from a successful run.','在同一次释放下切换策略。浏览器计算每拍关节目标，仿真 12,000 个物理步。重建动作表来自对一次成功运动的离线拟合。'),notes};
}
