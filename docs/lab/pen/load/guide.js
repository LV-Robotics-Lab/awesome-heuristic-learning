import {guide} from '../../guide.js?v=substeps';

export function describe(t,live,auto){
  const standard=guide('pen',['e'],t);
  const title=t('Does a lighter pen need a gentler catch?','换一支轻笔，要不要把手势切换放缓？');
  const summary=live?t('A second MuJoCo hand follows the same commands without a pen in reach. The controller measures how far the fingers deviate from that calibration. This run uses fresh sensor noise, fixed for this seed.',
    '第二只仿真手按相同指令空转。控制器比较两只手的指关节角度差。本站按种子生成独立的传感器噪声。'):
    auto?t('The hand moves for 0.96 s before the program reads one recorded sensor statistic. MuJoCo simulates every step. Try the same release at 17.5 and 70 grams.',
    '手先执行 0.96 秒，再读入原实验记录的一个传感器统计量。MuJoCo 实时计算每一步。试试同一次落笔的 17.5 克和 70 克两版。'):
    t('The program skips the sensor decision. Compare two motions on the same release. Both take 140 ms per pose after the first cycle.',
    '此模式跳过传感器判断。可以用同一开局对照两种动作，首轮过后每个手势都用 140 毫秒。');
  const notes=[
    ...standard.notes.slice(0,4),
    t('Decode the same 176 characters as the original. Shift the eight poses by a, hold each for six ticks and store 48 rows of 22 joint angles.',
      '解码原始 176 个字符，用 a 调整八个手势的起点，每个手势维持六拍，得到 48 行、每行 22 个关节角。'),
    t('Each command lasts 20 ms. The 60-second trial has 3,000 commands.','每条指令持续 20 毫秒，60 秒内共执行 3,000 条。'),
    ...(live?[t('Before each of the first 48 commands, record all 22 angles. Add Gaussian noise with σ = 0.0015 rad to the pen hand and compare it with the calibrated empty hand.',
      '在最初 48 条指令执行前各取一次 22 个关节角。给有笔的手加入标准差 0.0015 弧度的高斯噪声，与同相位空手校准值比较。')]:[]),
    t('Only tick 48 can change the rest of the motion. Every version shares the same first 48 commands.',
      '所有版本先执行相同的 48 条指令。此后只在第 48 拍（从 0 起算）决定余下的动作。'),
    ...(auto?[live?t('Discard the first ten frames and take the median of 38 × 22 absolute angle differences.',
      '去掉前十帧，对余下 38 × 22 个角度差的绝对值取中位数。'):
      t('Read the median for this trial from the original measurements. The paper trail includes this number but omits the individual noisy readings. Switch to Live sensor to calculate a new one.',
      '读取该开局在原实验中的角度差中位数。作者公开了统计量，未附逐帧带噪读数。切换到「实时测量」可重新计算。'),
      t('Below 0.00250 radians, or 2.5 milliradians, blend commands. The selector never receives the pen mass.',
        '小于 0.00250 弧度（2.5 毫弧度）就平滑动作。选择器没有笔重这个输入。')]:
      [t('Force one of the two schedules, regardless of finger measurements.','固定一种动作，忽略手指读数。')]),
    t('After 48 ticks, advance the reference by six slots for every seven ticks. Restart at slot zero, preserving the phase chosen at release.',
      '首轮后每七拍推进六个参考位置。从位置零重新开始，保留松笔时选好的相位。'),
    t('Fetch the reference pose. The row index wraps every 48 slots.','按索引读取参考手势，每 48 个位置回到起点。'),
    t('Blending starts only after the common prefix. When this test fails the next line is skipped.',
      '只有共同的起始动作结束后才可能平滑。条件不成立时跳过下一行。'),
    t('Average the new row with the previous raw target. At a pose change the fingers pass through the midpoint for one tick.',
      '新一行与上一拍的原始目标取平均。切换手势时，手指目标会在中点过渡一拍。'),
    t('Save the raw row for next time. This avoids accumulating smoothed values.','保留未平滑的原始行，避免平滑值反复累积。'),
    t('Write the 22 joint targets in radians to alternating actuator channels.','把 22 个关节目标角按弧度写入偶数控制通道。'),
    t('Each 20 ms command takes four 5 ms MuJoCo steps. A floor hit ends the turn count. The full experiment continues for 60 seconds.',
      '每条指令对应四个 5 毫秒物理步。接触地面后停止累计圈数，实验继续到 60 秒。')
  ];
  return {title,summary,notes};
}
