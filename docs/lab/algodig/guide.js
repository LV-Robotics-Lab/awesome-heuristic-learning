export const gloss=['Japan','university','company','possible','list','government','develop','some','college','provide'];
export const short=n=>n===0?'0':Math.abs(n)<.0001||Math.abs(n)>99999?n.toExponential(3):String(+n.toPrecision(5));
export const score=n=>n<0?'−'+(-n).toFixed(3):n.toFixed(3);
export function windows(start,t){
  return start<0?t('All 28 frames','全部 28 帧'):t('Frames ','第 ')+(start+1)+'–'+(start+12)+t('',' 帧');
}

// Each position is the actual physical line in the file named in column 4.
// Repeated block returns share one line, with four separate entries in Calls.
export function program(t){
  const lines=[],add=(path,pos,en,zh,how,why)=>lines.push([pos,t(en,zh),t(how,why),path]);
  const signal=(...args)=>add('features.py',...args),adapter=(...args)=>add('infer.py',...args),
        pool=(...args)=>add('temporal_pool.py',...args);
  adapter(42,'Scale the recording','还原录音幅值',
    'This adapter reads mono samples from a WAV. Multiplication by 32,768 gives the input scale used in many/sound_input.py. The file name and word label stay outside the classifier.',
    '适配器读入 WAV 的单声道样本，乘 32,768，得到 many/sound_input.py 使用的幅度。分类器看不到文件名和词标签。');
  adapter(44,'Resample to 8 kHz','重采样到 8 kHz',
    'The 48 kHz examples pass through a polyphase filter at a 1/6 ratio. A local WAV uses the ratio for its own sample rate. The playback device cannot change this input.',
    '对内置 48 kHz 样本，多相滤波器按 1/6 的比例重采样。本地 WAV 按自身采样率换算，播放设备不会改变模型输入。');
  signal(23,'Center and scale','去均值与归一化',
    'Subtract this clip’s mean and divide by its peak absolute amplitude plus a small constant. There are no statistics from other test clips.',
    '减掉本条录音的均值，再除以最大绝对幅度加一个小常数。此处不使用其他测试录音的统计量。');
  signal(26,'Detect active frames','找出有声帧',
    'Use 25 ms frames every 8 ms. A frame qualifies at 0.5% of peak frame energy. The dots show the frames that pass.',
    '每 8 毫秒取一个 25 毫秒窗。能量达到峰值 0.5% 的帧通过筛选，图中亮点表示入选帧。');
  signal(27,'Keep the active interval','截取有效区间',
    'Include everything between the first and last active frames, with one extra frame at either end when available. The stop index is exclusive.',
    '从首个有声帧到末个有声帧，中间全部保留，两端各尽可能多留一帧。切片不包含右端下标。');
  signal(30,'Windowed spectrum','分帧频谱',
    'Pre-emphasis uses x[t] − 0.97 x[t−1]. Apply a Hamming window, then square the magnitudes of the 256-point real FFT. The display uses log scaling.',
    '预加重为 x[t] − 0.97 x[t−1]。乘汉明窗，计算 256 点实数 FFT 的幅值平方。图中颜色采用对数尺度。');
  signal(32,'Log mel energy','梅尔频带对数能量',
    'Project 129 frequency bins into 32 overlapping bands. A floor tied to the peak keeps quiet bands finite before the logarithm.',
    '把 129 个频点投到 32 个相互重叠的频带。取对数前加上与峰值相关的小量，以处理微弱频带。');
  signal(33,'Cepstral coefficients','倒谱系数',
    'An orthonormal cosine transform compares the spectral envelope against smooth basis functions. Keep the first 20 coefficients.',
    '用正交归一的离散余弦变换描述频谱包络，保留前 20 个系数。');
  signal(34,'Replace coefficient 0','替换第 0 项',
    'Three times the log of each frame’s energy replaces the first coefficient before temporal smoothing.',
    '将每一帧能量的对数乘 3，替换第 0 个系数，随后沿时间轴平滑。');
  signal(38,'Align to 28 positions','对齐到 28 个位置',
    'Interpolate the smoothed coefficients onto 28 equally spaced positions. These positions span the retained interval, so their duration varies by clip.',
    '把平滑后的系数插值到 28 个等距位置。每条录音的截取区间不同，所以每个位置对应的实际时长也不同。');
  adapter(45,'Retain ten coefficients','保留前十项',
    'Keep the same ten columns as the released MSWC preparation code. Both models share these values.',
    '取与原 MSWC 预处理一致的前十列，两种分类器共用这份输入。');
  add('front.py',6,'Adjust the time mean','调整时间均值',
    'First remove the full time mean of the energy channel. Subtract half the mean from each channel with sub = 0.5.',
    '先从能量通道减去完整的时间均值。再取 sub = 0.5，从各通道减去其均值的一半。');
  add('front.py',9,'Smooth the channels','平滑各通道',
    'Downweight the energy channel, emphasize higher coefficients and smooth along time. The function then divides by the root mean square.',
    '降低能量通道权重，增强高阶系数，沿时间轴平滑，然后在函数返回时除以均方根。');
  add('recipe.py',15,'Append temporal changes','加入时间差分',
    'Half the difference between the next and previous frame supplies ten change features. Repeat the two edge frames for the endpoints.',
    '下一帧减上一帧再除以 2，得到十个变化量。两端缺少相邻帧时复制边界帧。');
  adapter(47,'Standardize from training','按训练统计量标准化',
    'Use the center and scale fitted on the training clips only. The output has 28 rows and 20 features per row.',
    '使用只来自训练集的中心和尺度，每条录音得到 28 行，每行 20 项。');
  pool(22,'Measure deviations','计算偏离量',
    'The 24 fitted Gaussian components each have a mean and variance for every feature. Subtract the mean and divide by the component standard deviation.',
    '训练得到的 24 个高斯分量都为每项特征提供均值和方差。减均值后除以对应分量的标准差。');
  pool(25,'Assign mixture weights','计算分量后验',
    'Normalize the exponentiated log likelihoods across the 24 components. Every frame’s responsibilities add up to one.',
    '对每一帧，在 24 个分量间归一化对数似然的指数。该帧的分量后验之和为 1。');
  pool(28,'Build the Fisher matrix','构造 Fisher 矩阵',
    'Each component contributes 41 columns. One measures its occupancy, twenty measure deviations and twenty measure squared deviations. Every frame produces 984 entries.',
    '每个分量贡献 41 列，其中 1 列表示占用情况，20 列表示偏离，20 列表示平方偏离。每帧共 984 项。');
  adapter(50,'Reverse H if selected','可选的 H 倒序',
    'Diagnostic from temporal_pool.py. Reverse only the 28 contribution rows. The recording and the order used to compute differences stay unchanged. Skip this line in the benchmark.',
    '沿用 temporal_pool.py 的诊断，只反转 28 行贡献。录音和计算差分时的顺序不变。标准评测跳过此行。');
  pool(10,'Normalize a block','归一化当前区间',
    'Average within this interval, take a signed square root, then normalize the resulting vector. Calls shows each of the four visits to this return.',
    '在当前区间取平均，保留符号开平方，再将向量归一化。在「调用」中可以分别查看这条返回语句的四次执行。');
  pool(12,'Pool the whole word','整词汇总',
    'A single average across all 28 frames discards their order. Reversing H leaves this block unchanged up to rounding.',
    '对全部 28 帧求一次平均，不保留它们的先后顺序。H 倒序后这一块只可能有舍入误差。');
  pool(13,'Pool three regions','汇总三个区间',
    'The overlapping 12-frame slices cover positions 1–12, 9–20 and 17–28. Their positions in the final vector stay distinct.',
    '取第 1–12、9–20、17–28 帧这三个有重叠的 12 帧区间，在最终向量中分开放置。');
  pool(14,'Combine four blocks','合并四个区间',
    'The 3,936-vector contains the whole word and three windows. In squared norm the whole block has weight 0.6 and the three windows share 0.4.',
    '3,936 维向量包括整词及三个区间。按平方范数算，整词权重为 0.6，余下三个区间均分 0.4。');
  adapter(52,'Score the whole word','整词打分',
    'Use a 984 × 10 ridge matrix. These signed dot products are scores. Open Weights to inspect an individual term.',
    '乘以 984 × 10 的岭回归矩阵，得到十个可正可负的点积分数。打开「参数」可看单项乘积。');
  adapter(53,'Score with regions','分段打分',
    'Use the independently fitted 3,936 × 10 matrix for the whole word plus its three windows. Its coefficients differ from the first model.',
    '整词加三区间的特征乘以独立拟合的 3,936 × 10 矩阵。两版使用不同的回归系数。');
  adapter(54,'Choose the top words','各取最高分词',
    'Each model must choose one of these ten words, even for an unrelated recording. Scores are uncalibrated. The answer label is for the page comparison only.',
    '两版都必须从这十个词中选一个，即使录音讲的是其他内容。分数没有经过概率校准，标签只供页面对照。');
  return {file:'infer.py',size:'Fisher',lines};
}
export function readout(e,t,words){
  const x=e.data,shape=e.shape.join('×');
  if(e.kind==='pick')return words[x[0]]+' / '+words[x[1]];
  if(e.kind==='block')return windows(e.start,t)+' · 984';
  if(e.kind==='crop')return '['+x[0]+':'+x[1]+']';
  if(e.kind==='valid')return x.length+' / '+e.frames;
  if(e.kind==='resample')return '8 kHz · '+x.length;
  let min=Infinity,max=-Infinity;
  for(const v of x){min=Math.min(min,v);max=Math.max(max,v)}
  return shape+' · '+short(min)+' … '+short(max);
}
