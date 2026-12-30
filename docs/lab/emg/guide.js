// Superabe's source and adaptations are subject to LICENSE.txt (MITNC-1.0).
export function guide(t){
  return {
    title:t('What changes a joint angle?','什么会改变关节角？'),
    summary:t(
      'P needs 16 channels at 2 kHz and a known starting pose p. It reads the signal in 40-sample blocks. Only a completed result moves the hand. The trace expands the JavaScript map into 20 ordered calls. Orange follows the current joint. Step tests are synthetic. Open a recording to compare with measured labels.',
      'P 需要 16 路 2 kHz 信号和已知起始姿势 p。每次读 40 个采样点，整帧算完才更新手势。逐行模式把 JavaScript 的 map 展开成 20 次有序调用，橙圈跟随当前关节。方波只用于自检，导入记录后可与实测标签比较。'),
    notes:[
      t('There are 293 blocks. X has 11,790 rows, including 1,790 context samples. The output covers 5 seconds.',
        '共 293 个块。X 有 11,790 行，其中 1,790 行为上下文。输出覆盖 5 秒。'),
      t('The original visits channels 15 down to 0. Each column in the chart fills in that order.',
        '原程序从通道 15 倒数到 0。图表的每列也按这个顺序填充。'),
      t('Sum 40 absolute changes, each with an eight-sample lag (4 ms). The sums run backwards. The first 22 and final 40 rows of X are never read.',
        '倒序累加 40 次绝对差，每次相隔 8 个采样点（4 毫秒）。X 的前 22 行和最后 40 行不会被读取。'),
      t('The inverse hyperbolic sine compresses large sums. Units in the chart are transformed values.',
        '反双曲正弦压缩较大的数值。图中显示变换后的值。'),
      t('On the first pass use u directly. After that the channel retains 85% of its previous envelope h.',
        '第一轮直接采用 u。随后每次保留通道包络 h 上一值的 85%。'),
      t('Block 43 ends at X[1789], immediately before the first predicted row. The latest input precedes each output.',
        '第 43 块截止于 X[1789]，紧邻第一行预测。每次输出只依赖更早的信号。'),
      t('Freeze all 16 smoothed values as f. This signal reference differs from p, the given pose at the start of scoring.',
        '复制并固定 16 个平滑值作为基线 f。另一个输入 p 是计分开始时已知的手势。'),
      t('Only blocks 43 through 292 emit poses. The first residual is exactly zero and that prediction equals p.',
        '只有第 43 到 292 块会输出姿势。第一次偏差为零，因此预测值就是 p。'),
      t('d adds absolute changes. z adds signed changes. w subtracts channels 8–15 from channels 0–7. Swapping the test groups flips w while retaining the other two quantities up to rounding.',
        'd 累加绝对变化，z 累加有符号变化，w 用前 8 路减后 8 路。对调自检信号后，w 反号，其余两项只受舍入误差影响。'),
      t('A accumulates mean absolute change in 20 ms steps. A can stay constant but cannot go back down during this window.',
        'A 每 20 毫秒累积一次平均绝对变化。在同一窗口内，A 可以不变，也可以上升。'),
      t('Each of five digits has four angles. Read the starting angle v from p. Later labels never enter the decoder.',
        '每根手指有 4 个角。从 p 取出该关节的起始角 v。后续标签不会传入解码器。'),
      t('g(k) reads character k and subtracts 80 from its ASCII code. The first 20 weights set the rate at which a departs from zero.',
        'g(k) 读第 k 个字符，用其 ASCII 码减 80。前 20 个权重决定 a 从零增长的速度。'),
      t('Read three more characters for the preferred angle, total change and contrast. Inspect all 80 signed values in Weights.',
        '再读 3 个字符，分别用于偏好角度、总变化和两组之差。“权重”可查看全部 80 个有符号值。'),
      t('Stage the new angle in radians. The hand continues to show the preceding pose until all 20 angles are ready.',
        '把新角度以弧度写入临时数组。在 20 个角度全部就绪前，手模型保持上一姿势。'),
      t('Append the same pose 40 times. The drawing uses that pose. When available, the green skeleton uses the first measured row of this block. The error includes every valid row.',
        '连续写入同一姿势 40 次，并更新手模型。绿色骨架取本块首行的有效实测值，误差统计覆盖全部有效行。'),
      t('Return 250 distinct time slots, each covering 40 rows. Compare runs the original JavaScript and Python separately on this window.',
        '返回 250 个时间段，每段 40 行。“核对”会用此窗口分别执行原版 JavaScript 和 Python。')
    ]
  };
}
