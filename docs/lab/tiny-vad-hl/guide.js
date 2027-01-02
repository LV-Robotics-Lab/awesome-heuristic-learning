export function guide(side,t){
  if(!side)return {
    3:[t('Samples','采样'),t('x contains 480 signed 16-bit samples. This 30 ms frame is the only new input. s holds previous features.','x 是 480 个有符号 16 位样本。这 30 毫秒是本次唯一的新输入，s 保存先前算出的特征。')],
    4:[t('Window','加窗'),t('Sum each group of five samples, then weight it by j × (480 − j). This concentrates weight in the middle of the frame.','每五个点求和后乘上 j × (480 − j)，让帧中心的权重更大。')],
    5:[t('Empty list','初始化'),t('v starts empty on every frame. Each pass through the next loop adds one frequency response.','每帧从空列表 v 开始，接下来的循环每轮增加一个频率响应。')],
    6:[t('Frequency','频率'),t('The 18 passes cover i = 4 through 21. After grouping samples, each increment corresponds to 33⅓ Hz. Select Calls to examine individual visits.','i 从 4 到 21，共 18 轮。每五点分组后，一个频率间隔对应 33⅓ Hz。展开「调用」可以逐轮回看。')],
    7:[t('Rotation','复数旋转'),t('z is a unit complex number. Its phase πi/48 turns the sum by the same angle on every update. Reset the sum t for each band.','z 是单位复数，每次更新让累加值旋转 πi/48 弧度。每个频带都把累加值 t 清零。')],
    8:[t('Filter','滤波'),t('For this frequency the trace shows t after all 96 weighted sums have passed through the recurrence. A large magnitude indicates energy near this frequency.','每个频带的记录显示 96 个加权和全部通过递推后的 t。幅值越大，说明该频率附近的能量越强。')],
    9:[t('Band level','频带强度'),t('Take the natural log of the response magnitude plus a floor of 60 million. The 18 bars in A show these values above the log floor.','幅值加六千万后取自然对数。A 的 18 根柱表示这些数值超出对数底值的部分。')],
    10:[t('Mean level','平均强度'),t('m is the mean of all 18 log magnitudes. Subtracting m later keeps the relative shape of the spectrum.','m 是 18 个对数幅值的均值。稍后减去 m，可保留各频带的相对形状。')],
    11:[t('Differences','相邻差'),t('D subtracts the next sample from the current sample. It is also used across time for individual frequency bands.','D 用当前采样减下一采样，后面也用来对每个频带计算帧间变化。')],
    12:[t('Variation','绝对值和'),t('A totals absolute values so that jumps with different signs both count.','A 把绝对值相加，正负跳变都计入。')],
    13:[t('First difference','一阶差分'),t('d contains 479 changes in amplitude within this frame.','d 保存本帧内的 479 次振幅变化。')],
    14:[t('Roughness','粗糙度'),t('h and p summarize first and second differences using log absolute sums. They react to rapid changes in the waveform.','h 和 p 分别是一阶与二阶差分绝对值和加底值后取对数，突出波形的快速变化。')],
    15:[t('History','历史'),t('Keep up to 13 earlier feature rows and append the current row. Each row has three contrasts and 18 centered levels.','保留最多 13 帧历史并加入当前帧。每帧有三个对比值和 18 个去均值的频带强度。')],
    16:[t('Feature tracks','特征序列'),t('Transpose the history into a, b and c for the three contrasts, followed by 18 tracks t. Each spans at most 420 ms.','将历史转成 a、b、c 三组对比值序列和 18 条 t 频带序列，最多覆盖 420 毫秒。')],
    17:[t('Range','极差'),t('R takes the largest value minus the smallest over the available frames.','R 计算现有帧的最大值减最小值。')],
    18:[t('A margin','A 判别分数'),t('Combine the strongest recent contrast with changes in the spectrum. Subtract 36.9 and mark speech only for a positive result. The numbers below are the signed contributions in source order.','把近期最强的对比信号与频谱变化相加，扣除 36.9 后严格大于零才判作语音。下方按源码顺序列出各项的实际贡献。')]
  };
  return {
    4:[t('Spectrum','频谱'),t('w is a 480-point Hann window set once at import. B applies it to the same 30 ms PCM, takes a real FFT and computes 241 log magnitudes with a floor of 380.','导入时生成长度为 480 的 Hann 窗 w。B 对相同的 30 毫秒 PCM 加窗、求实数 FFT，将幅值加 380 后取对数，得到 241 项。')],
    5:[t('Low band','低频带'),t('y contains bins 3 to 24, or 100 to 800 Hz. The 22 bars in B show these log magnitudes above the log floor.','y 取第 3 至 24 号频点，对应 100 至 800 Hz。B 的 22 根柱表示对数幅值超出底值的部分。')],
    6:[t('Mid band','中频带'),t('j covers 75 bins starting near 667 Hz. A later term measures how concentrated this part of the spectrum remains.','j 取约 667 Hz 开始的 75 个频点。后续打分会检查这些频点上的能量是否持续集中。')],
    7:[t('Descriptors','特征'),t('r combines four summary values, the 22 low bins, and 75 magnitudes measured relative to the strongest mid-band bin.','r 合并四个汇总值、22 个低频点和 75 个相对于中频带峰值的幅度。')],
    8:[t('History','历史'),t('B repeats its first row to initialize all 13 slots. The oldest row leaves when a new frame arrives.','B 在第一帧复制数据填满 13 个位置。新帧到来时淘汰最早的一行。')],
    9:[t('Transpose','转置'),t('Make one row per feature. Each of the 101 rows now has 13 time steps, covering 390 ms after warm-up.','转置后，每个特征一行。101 行各有 13 个时间点，预热完成后覆盖 390 毫秒。')],
    10:[t('Band means','频带均值'),t('p, m and h follow three bands. g tracks the mean change between neighboring low frequency bins.','p、m、h 跟踪三个频带，g 跟踪低频相邻频点的平均绝对变化。')],
    11:[t('Center bins','频带去均值'),t('Subtract each frame’s low-band mean m from all 22 bins. v records the spectral shape at 13 consecutive times.','每帧的 22 个频点都减去低频均值 m。v 保存连续 13 个时刻的频谱形状。')],
    12:[t('B margin','B 判别分数'),t('The score rewards changes over three frames and penalizes some rapid variation. Subtract 13.4. A strictly positive score means speech. The numbers below show each signed term in source order.','打分奖励间隔三帧的变化，并对部分快速波动扣分。减去 13.4 后严格大于零才判为语音。下方按源码顺序展示每一项的实际贡献。')]
  };
}

export const signs=x=>(x>0?'+':'')+x.toFixed(3);
const fmt=x=>Number.isInteger(x)?String(x):Math.abs(x)>1e5?x.toExponential(2):x.toFixed(3);
export function value([n,v],side){
  if(!v.length)return ({11:'D(x)',12:'A(x)',17:'R(v)'})[n];
  if(n===(side?12:18))return signs(v[0]);
  if(!side&&n>=6&&n<=9)return 'i='+v[0]+' · '+(n===6?(v[0]*100/3).toFixed(1)+' Hz':
    n===7?fmt(v[1])+' + '+fmt(v[2])+'i':fmt(v[1]));
  if(!side&&n===15||side&&n===8)return 's['+v[0]+']';
  if(side&&(n===9||n===11)||!side&&n===16)return v.join(' × ');
  return v.map(fmt).join(' · ');
}
