import {source} from './engine.js';

export function program(chinese,t){
  if(chinese)return {file:source,size:'C99 · int4',lines:[
    [503,t('Reset the detector','初始化检测器'),t('The default five-score threshold is 5,900. A hit starts a 14-score cooldown.',
      '默认将最近五次分数相加，阈值为 5,900。触发后再冷却 14 次评分。')],
    [577,t('Advance one 20 ms frame','推进一帧 20 毫秒'),t('The audio core joins 192 earlier samples to 320 new ones. It runs an integer FFT, keeps frequencies through 3.5 kHz and stores 16 Mel values. This return skips scoring.',
      '将前段的 192 个采样点与新到的 320 个点拼在一起。整数 FFT 保留至 3.5 kHz，写入 16 个梅尔频带值。此处返回时跳过评分。')],
    [579,t('Window ready','可以评分'),t('The ring holds 64 frames. Scoring also requires a multiple of five hops, so the first score is at hop 65.',
      '环形缓冲区需满 64 帧，帧号还须为 5 的倍数。第一次评分在第 65 帧。')],
    [569,t('Extract 1,024 features','提取 1,024 维特征'),t('Center around speech energy and normalize eight blocks of temporal, spectral and energy features.',
      '围绕语音能量中心，从时序、频谱和能量信息中取出八组特征并归一化。')],
    [545,t('Score the base block','基础块点积'),t('Decode the low nibble first. Each signed coefficient equals its four-bit value minus eight. Multiply each group of 128 terms by its scale, then shift right by six.',
      '先读低四位。每个四位数减八得到有符号权重。每 128 项点积乘一组缩放值，再右移六位。')],
    [562,t('Accumulate eight projections','累加八个投影块'),t('For each block the C code performs two sign changes and two Walsh–Hadamard transforms. It subtracts 16, clips to [0, 512] and adds the scaled int4 dot product.',
      '每个块执行两轮符号变换和沃尔什–哈达玛变换，再减去 16，将结果限制在 [0, 512]，累加缩放后的 int4 点积。')],
    [580,t('Read the window score','取出单窗分数'),t('Multiply the accumulator by 2,048, shift right by 12 and add the bias −15,066.',
      '累加值乘 2,048，右移 12 位，最后加上偏置 −15,066。')],
    [592,t('Sum the last five scores','合计最近五次分数'),t('A sum is available from the fifth evaluation. The source uses −1,000,000 until then. The graph leaves those entries empty.',
      '第五次评分后才有有效总分。之前源码用 −1,000,000 占位，图上留空。')],
    [596,t('Cooldown suppresses a hit','冷却期内跳过触发'),t('The counter falls once per evaluated window. The detector still computes the score.',
      '每次窗口评分后，冷却计数减一。冷却期内仍更新分数。')],
    [601,t('Trigger “你好小智”','触发「你好小智」'),t('The C function returns one and loads the cooldown counter. The page continues feeding the C engine to expose its state.',
      'C 函数返回 1 并设置冷却计数。页面继续输入后续帧，便于查看引擎状态。')],
    [603,t('No trigger this time','本次未触发'),t('The history is incomplete or its sum is below the configured threshold.',
      '五次评分尚未集齐，或其总和低于阈值。')]
  ]};
  return {file:'expanded.py',size:'20 B → 160',lines:[
    [6,t('Slice one second into 32 frames','一秒切成 32 帧'),t('Each frame holds 500 samples at 16 kHz. The two input modes use integer PCM or divide it by 32,768.',
      '采样率 16 kHz，每帧 500 个点。可选原始 PCM 整数或除以 32,768 的幅度。')],
    [7,t('Measure the frequency content','取频谱幅值'),t('A real FFT on each frame yields 251 magnitudes, spaced 32 Hz apart.',
      '逐帧做实数 FFT，得到 251 个幅值，频率间距 32 Hz。')],
    [8,t('Accumulate along the frequency axis','沿频率轴累加'),t('Each column holds the sum up to that FFT bin. Two cumulative sums give one band by subtraction.',
      '每列保存截至该频点的累加值。两个累加值相减即可得到一个频带的总量。')],
    [9,t('Square the twelve boundaries','十二个频带边界取平方'),t('The boundary indices run from 0² through 11². They widen the upper bands.',
      '边界从 0² 到 11²。频率越高，频带越宽。')],
    [10,t('Form eleven bands','合并为十一个频带'),t('Adjacent cumulative sums give bins (left, right]. The DC bin is excluded. The last bin is 121 at 3,872 Hz.',
      '相邻累加值之差对应左开右闭区间。省去直流项，最后一个频点是第 121 点，即 3,872 Hz。')],
    [11,t('Compress large magnitudes','压缩大幅值'),t('Apply log(1 + band sum), preserving zeros.',
      '逐项计算 log(1 + 频带总量)，零值仍为零。')],
    [12,t('Keep energy above the mean','保留均值以上的部分'),t('Subtract one mean over all 352 entries and clip negative differences to zero.',
      '减去 352 个元素的整体均值，把负数截为零。')],
    [13,t('Scale by the original spread','按压缩后的离散程度缩放'),t('Use the standard deviation before clipping, plus one. Input amplitude can still affect the final score.',
      '分母是截断前的标准差加一，因此输入幅度仍会影响结果。')],
    [14,t('Two-dimensional spectrum','二维频谱'),t('Transform time and band axes together. The map shows the real part of the 32 × 6 complex array.',
      '沿时间与频带两轴变换。图中显示 32 × 6 复数阵列的实部。')],
    [15,t('Read one phase per row','读取每行相位'),t('Take the angle of the first complex coefficient in each row, in radians.',
      '取每行第一个复系数的相位，单位为弧度。')],
    [16,t('Align each spectral row','对齐各行频谱'),t('Rotate each row by the negative of its reference phase. The map shows the real part after rotation.',
      '将每一行按参考相位的相反角度旋转。图中显示旋转后的实部。')],
    [17,t('Invert into ten columns','逆变换得到十列'),t('The default inverse FFT infers 2 × (6 − 1) = 10 columns from six frequency entries. This preserves the exact shape used by the post.',
      '默认逆 FFT 从六个频率项推得 2 × (6 − 1) = 10 列，与原帖的实际形状一致。')],
    [18,t('Select the outer sixteen rows','选取首尾十六行'),t('Clip negatives, keep rows 0–7 and 24–31, then flatten the result into 160 features.',
      '截去负数，取 0–7 和 24–31 行，再按行展开为 160 个特征。')],
    [19,t('Read the 20-byte key','读取 20 字节编码串'),t('The short string supplies 20 byte values. We promote them to int64 here to preserve desktop NumPy arithmetic on 32-bit WebAssembly.',
      '短字符串包含 20 个字节。此处显式转为 int64，使 32 位 WebAssembly 沿用桌面 NumPy 的整数宽度。')],
    [20,t('Raise to the ninth power','计算九次方'),t('Double each integer, add nine and take the ninth power. Keep the low 64 bits of each result.',
      '逐项乘二、加九，再取九次方。每项保留低 64 位。')],
    [21,t('Reinterpret 160 signed bytes','按有符号字节重读'),t('Each little-endian 64-bit integer gives eight int8 coefficients. Open Weights to inspect every term.',
      '每个小端 64 位整数给出八个 int8 系数。可在「权重」里逐项查看。')],
    [22,t('Compute the Marvin score','计算 Marvin 分数'),t('Take the dot product of the feature vector and the weights. Higher scores rank closer to Marvin. The public function returns a scalar and specifies no operating threshold.',
      '特征向量与权重做点积。分数越高，在 Marvin 排序中越靠前。公开函数只返回一个数，没有给出触发阈值。')]
  ]};
}

export const num=v=>v==null?'—':Number.isInteger(v)?String(v):v.toFixed(4);
export function value(e,t){
  if(e.kind){
    if(e.last)return 'f(x) = '+num(e.data[0]);
    if(e.kind==='packed')return '0x'+e.hex[0]+' …';
    if(e.kind==='edges')return Array.from(e.data).join(' ');
    if(e.kind==='key')return String.fromCharCode(...e.data);
    const shape=e.shape.join('×');
    return shape+' · ['+num(Math.min(...e.data))+', '+num(Math.max(...e.data))+']';
  }
  if(e.pos===503)return '5 × 100 ms · ≥ '+e.threshold;
  if(e.pos===569)return '1024 × int16';
  if(e.acc!=null)return 'B'+e.block+' · Δ '+e.delta+' · Σ '+e.acc;
  if(e.pos===580)return 'sc = '+e.raw;
  if(e.pos===592)return 'sm = '+(e.histCount>=5?e.smooth:'—');
  if(e.pos===596)return t('Cooldown ','冷却剩余 ')+e.cooldown;
  if(e.pos===601)return '1 · '+e.smooth+' ≥ '+e.threshold;
  if(e.pos===603)return e.histCount<5?e.histCount+'/5 · 0':e.smooth+' < '+e.threshold+' · 0';
  return e.frame*20+' ms · '+e.filled+'/64 · hop '+e.hop;
}
