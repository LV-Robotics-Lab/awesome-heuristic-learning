// The listing expands subexpressions and gives temporary arrays short names.
// Each id corresponds to one or more actual yields in bridge.py.
export const repo='https://github.com/swagshaw/kws-without-neural-nets';
export const source=repo+'/blob/main/kws.py';
export const prettyNumber=x=>!x?'0':Math.abs(x)<.001||Math.abs(x)>=10000?x.toExponential(3):Number(x.toFixed(5)).toString();
export function names(i,t){
  return ['yes','no','up','down','left','right','on','off','stop','go',t('silence','静音'),t('other','其他词')][i];
}
export function program(t){
  return [
    ['pad','if n <= 16000: x = center_pad(pcm)',168,t('One second','一秒录音'),t(
      'Keep the samples at 16 kHz. A short clip gets zeros on both sides. If the gap is odd, the extra zero goes on the right.',
      '保留 16 kHz 采样。录音短于一秒时，在左右两端补零。差值为奇数时右端多补一个。')],
    ['trim','else: x = loudest_second(pcm)',171,t('Loudest second','最响的一秒'),t(
      'For a longer file, subtract the mean and compare the total energy of all 16,000-sample windows. Keep the first maximum. Audio playback still uses the full recording.',
      '长录音先减去均值，逐个比较 16,000 点窗口的总能量，截取首个达到最大值的窗口。播放按钮仍播放整段录音。')],
    ['pre','x = pre_emphasis(center(x / 32768), .97)',88,t('Pre-emphasis','预加重'),t(
      'Remove the mean. Subtract 0.97 times the previous sample to emphasize changes in the signal. The first sample stays in place.',
      '去掉均值，再减去前一个采样值的 0.97 倍，突出信号变化。首个采样点保持不变。')],
    ['power','power = abs(rfft(x[:, at] * window))**2',89,t('Power spectrum','功率谱'),t(
      'Reflect the ends. Every 10 ms a 25 ms Hann window feeds a 512-point Fourier transform. The view uses a log color scale. The probe reads the original power.',
      '两端反射延拓。每隔 10 毫秒取一个 25 毫秒的汉宁窗，做 512 点傅里叶变换。颜色按对数缩放，探针读取原始功率。')],
    ['mel','pic = log((power @ mel).T + 1e-5)',90,t('Log-mel bands','对数梅尔频带'),t(
      'Forty triangular filters between 20 Hz and 7,600 Hz average nearby frequency bins. Taking the logarithm reveals quieter parts.',
      '40 个三角滤波器覆盖 20 至 7,600 Hz，汇合相邻频点。取对数后，能量较弱的细节更清晰。')],
    ['heard','heard = (pic - mean) / (spread + .5)',93,t('Normalized mel','归一化声谱'),t(
      'Use this recording’s own mean and sample deviation over all 4,040 cells. Adding 0.5 limits amplification of quiet signals.',
      '用本段录音 4,040 个格子的均值和样本标准差归一化。分母加 0.5，避免过度放大安静片段。')],
    ['loud','loud = clip(level - median, 0)**3 + 1e-6',98,t('Speech energy','语音能量'),t(
      'Average the 40 bands at each time. Cube the part above the median so that the louder frames determine the alignment.',
      '每帧取 40 个频带的平均值。将高于中位数的部分取立方，让响亮的帧主导时间对齐。')],
    ['source','source = time_map(loud, center=50)',101,t('Time map','时间映射'),t(
      'Measure the energy centroid and width. Each output frame samples the source at center + (t − 50) × √clip(width / 14, 0.6, 1.7). Clip to frames 0–100. The dashed diagonal would leave timing unchanged.',
      '计算能量重心和宽度。输出帧 t 对应原始位置为重心 + (t − 50) × √clip(宽度 / 14, 0.6, 1.7)。最后限制在第 0 至 100 帧之间。对角虚线表示时间不变。')],
    ['aligned','aligned = interpolate(heard, source)',102,t('Aligned mel','对齐后声谱'),t(
      'Blend neighboring frames to center the word. Compare both maps with the same color scale. The audio file is unchanged.',
      '对相邻帧作线性插值，把单词移到中央。前后两张图共用同一色阶，原始录音保持不变。')],
    ['small','small = shrink_f @ aligned @ shrink_t',123,t('Coarse view','粗尺度声谱'),t(
      'Average three neighboring cells at every other position along both axes. This smaller picture keeps broad spectral contours.',
      '沿频带和时间两个轴隔点取三格平均，得到较小的声谱图，保留大范围轮廓。')],
    ['grad','g = gradients(pic, kit)',107,t('Directional slopes','方向梯度'),t(
      'The same function runs three times. It smooths the map, projects the slope onto each direction, keeps positive values and raises them to 1.5. Each tile shows one direction.',
      '同一个函数调用三次。声谱先平滑，再把梯度投影到各个方向，取正值的 1.5 次方。每张小图展示一个方向。')],
    ['fine','fine = histogram(aligned, fine_kit)',124,t('Fine histogram','精细直方图'),t(
      'Pool each of eight directions over a 9 × 14 grid using overlapping triangular windows. Take the square root and normalize the 1,008 values together.',
      '用相互重叠的三角窗，在 9 × 14 的网格上汇总八个方向。开方后对全部 1,008 个值做单位化。')],
    ['density','density = .35 * unit(box_average(aligned))',125,t('Regional means','区域均值'),t(
      'Average the aligned picture in 20 × 25 regions. Normalize the 500 values together and scale by 0.35.',
      '在对齐后的声谱上取 20 × 25 个区域的均值。将 500 个值整体归一化，再乘以 0.35。')],
    ['coarse','coarse = .7 * histogram(small, coarse_kit)',126,t('Coarse histogram','粗略直方图'),t(
      'Pool eight directions on the reduced map into 8 × 12 cells per direction. This block contributes 768 features weighted by 0.7.',
      '小声谱图上每个方向汇总为 8 × 12 格。八个方向合计 768 维，权重为 0.7。')],
    ['pair','for df, dt in offsets: pool_pairs(df, dt)',119,t('Direction pairs','方向配对'),t(
      'Six directions combine into 36 ordered pairs. Each row holds a pair across 5 × 8 regions. The four offsets use a gap of three cells in time, frequency or both.',
      '六个方向组成 36 种有序配对。每行显示一个方向对在 5 × 8 个区域的响应。四次循环沿时间、频带或对角线间隔三格。')],
    ['pairs','pairs = unit(sqrt(concatenate(blocks)))',120,t('Co-occurrence','共现特征'),t(
      'Join the four offsets, take square roots and normalize once across 5,760 values. Tile labels give the frequency and time offsets.',
      '拼接四种偏移，开方后统一归一化，共 5,760 个数。小图标注频带与时间的偏移。')],
    ['desc','d = concatenate([fine, density, coarse, pairs])',124,t('8,036 features','8,036 维特征'),t(
      'Join the four blocks in this order. The tiles wrap each vector into rows for inspection. Select model.npz under Original to examine a projection weight.',
      '依次拼接四组特征。小图把每组向量换行显示，便于检查。打开「原始代码」里的 model.npz 可逐项查看投影权重。')],
    ['z','z = (d @ project - mean) / scale',153,t('340 coordinates','340 个坐标'),t(
      'Multiply by the learned 8,036 × 340 projection. Subtract 340 training means and divide by one shared scale. The plot wraps every 20 coordinates.',
      '乘以 8,036 × 340 的投影矩阵，再减去训练得到的 340 个均值，除以同一个尺度。图中每行排 20 个坐标。')],
    ['basis','phi = [1, z, upper(z ⊗ z) / sqrt(340)]',154,t('Quadratic terms','二次项'),t(
      'One bias, 340 individual values and 57,970 upper-triangle products form a 58,311-element vector. Each cell here is an actual input to the final matrix.',
      '一个常数、340 个一次项和 57,970 个上三角乘积构成 58,311 维向量。每个格子都是最终矩阵的实际输入。')],
    ['scores','s = phi @ weights',154,t('Raw scores','原始分数'),t(
      'Multiply by the 58,311 × 12 fitted weights. A score can be negative. The silence rule and final ranking still have to run.',
      '乘以 58,311 × 12 的权重矩阵。回归分数可以是负数。静音规则和最终排序尚未执行。')],
    ['swing','swing = energy.max() - median(energy)',135,t('Loudness swing','响度起伏'),t(
      'Use log₁₀ energy from the original fitted audio. Compare the loudest frame with the median. A steady background can have a high level but a small swing.',
      '从截取或补零后的原始录音计算常用对数能量，求最高帧与中位数的差。稳定的背景声可能很响，但起伏很小。')],
    ['flat','flat = swing < model["swing"]',155,t('Silence check','静音判断'),t(
      'The release stores a threshold near 0.46349. Only a strict less-than comparison enables the silence bonus.',
      '模型文件中的阈值约为 0.46349。只有起伏严格小于阈值时，静音类别才能加分。')],
    ['bonus','s[10] += .3 * flat',156,t('Adjusted scores','调整后分数'),t(
      'Silence is class 10. Add 0.3 only if the recording is flat. All other scores remain unchanged.',
      '静音位于下标 10。仅在起伏较小时给它加 0.3 分，其他类别分数不变。')],
    ['pick','order = argsort(-s)',187,t('Final ranking','最终排序'),t(
      'The first index is the prediction. The ten commands compete with silence and other words. These are regression scores, so a score of 0.8 does not mean an 80% probability.',
      '排在首位的下标就是预测。十个口令与静音、其他词一起比较。这里显示回归分数，0.8 分不能解读为 80% 的概率。')]
  ].map(([id,statement,line,title,note],index)=>({id,statement,line,title,note,index}));
}
export function describe(event,t){
  const {kind,fields:f,data:a,shape}=event,n=prettyNumber;
  if(kind==='pad')return f[1]===16000?t('16,000 samples','16,000 点'):f[1]+' + '+(16000-f[1])+t(' zeros',' 个零');
  if(kind==='trim')return '['+f[0]+', '+(f[0]+16000)+')';
  if(kind==='source')return t('center ','重心 ')+f[0].toFixed(1)+t(' · width ',' · 宽度 ')+f[1].toFixed(1);
  if(kind==='grad')return ({fine:t('fine','精细'),coarse:t('coarse','粗略'),pairs:t('pairs','配对')})[f[0]]+' · '+shape.slice(1).join(' × ');
  if(kind==='pair')return 'Δf '+f[0]+' · Δt '+f[1]+' · 36 × 40';
  if(kind==='swing')return 'Δ '+n(a[0]);
  if(kind==='flat')return '< '+n(f[0])+' → '+Boolean(a[0]);
  if(kind==='bonus')return t('silence','静音')+' +'+(f[0]?'0.3':'0')+' → '+n(a[10]);
  if(kind==='pick')return names(a[0],t)+' › '+names(a[1],t)+' › '+names(a[2],t);
  if(kind==='scores')return '12 · s[0] = '+n(a[0]);
  if(kind==='heard')return '40 × 101 · σ '+n(f[0]);
  const dims=shape[0]===1?shape.slice(1):shape;
  return dims.join(' × ')+' · [0] '+n(a[0]);
}
