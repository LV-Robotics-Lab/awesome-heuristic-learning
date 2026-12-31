export function number(x,n=5){
  if(x==null)return '—';
  if(!Number.isFinite(x))return Number.isNaN(x)?'NaN':x>0?'+∞':'−∞';
  if(!x)return '0';
  return Number(x.toPrecision(n)).toString().replace('e-','e−');
}
export function verdict(t,p){return p==null?'—':p?t('Planet','行星'):t('False positive','假阳性')}

const features=[
  ['Local and global differences','局部与全局差分','Compare scatter in successive local and full-period samples.','比较局部与整周期相邻采样差的离散程度。'],
  ['Slope near the center','中心斜率','Compare 20 and 6 differences of the detrended curve.','用去趋势曲线的一阶差分，比较中心附近 20 项与 6 项。'],
  ['Central flux scatter','中心光通量波动','Compare the same slices of y itself.','在 y 本身比较同一对切片的波动。'],
  ['Odd and even transits','奇偶次凌星','Compare scatter of the odd–even difference and sum.','分别求奇偶次曲线的差与和，比较标准差。'],
  ['Odd and even slopes','奇偶次斜率','Compare mean absolute differences along O−E and O+E.','对 O−E 与 O+E 分别取相邻差的绝对值均值。'],
  ['Template match','模板匹配','Project w onto the normalized template q and divide by the length of w plus ε.','将 w 投到单位模板 q 上，除以 w 的范数加 ε。'],
  ['Largest step','最大跳变','Scale the largest absolute difference by the peak-to-peak range of y plus ε.','用 y 的极差加 ε 对最大绝对差分归一化。'],
  ['Mirror symmetry','镜像对称性','Compare 15 samples on either side in reverse order. The center stays in the denominator.','翻转右侧的 15 个采样，与左侧逐一相减。分母包含中心点。'],
  ['Fourth moment','四阶矩','Raise the normalized median offsets to the fourth power before averaging.','先将相对中位数的偏差标准化、取四次方，再求平均。'],
  ['Outer correlation','外围相关性','Measure the mean product of neighbors in v relative to its squared scatter.','将 v 中相邻样本的乘积均值除以修正标准差的平方。'],
  ['Low frequencies','低频幅值','Sum bins 1–4 of the amplitude spectrum. Divide by the sum excluding DC plus ε.','取幅度谱的第 1 至 4 项之和，除以去除直流项后的幅值总和加 ε。'],
  ['Global scatter','全局波动','Log of the full-period standard deviation plus ε inside the log.','整周期光变的标准差加 ε 后取对数。'],
  ['Local scatter','局部波动','Log of the local standard deviation plus ε inside the log.','局部光变的标准差加 ε 后取对数。'],
  ['Depth and noise','深度与噪声','Compare the central minimum against the median. The noise estimate uses the first 20 samples of y.','用中位数减中心最低点，噪声估计取自 y 的前 20 个采样。']
];

const pre={
  setup:['Names and ε','函数别名与 ε','D, M and N name the difference, median and norm. S adds 10⁻⁹ to a standard deviation.','D、M、N 依次指差分、中位数、范数。调用 S 时才为标准差加 10⁻⁹。'],
  ticks:['Local indices','局部采样索引','The model uses −40 through 40. Time and period in the display never enter the formula.','局部序号从 −40 到 40。图示时间与周期不传给公式。'],
  baseline:['Left baseline','左端基线','Take the median of the first 15 local samples.','求局部视图前 15 个采样的中位数。'],
  detrend:['Subtract a line','去除线性趋势','Subtract the line through both 15-sample medians, using the source indices −33 and +33.','取左右各 15 个采样的中位数，从 L 中减去经过 −33 与 +33 两个锚点的直线。'],
  shape:['Make a template','生成模板','Subtract two exponential profiles evaluated at the local indices.','在局部索引上将两个指数函数相减。'],
  zero:['Center q','模板去均值','Subtract the mean in place. The previous stop keeps a copy.','原地减去均值。上一步保留操作前的值。'],
  unit:['Normalize q','归一化模板','Scale q to unit Euclidean length.','用欧氏范数把 q 缩放至单位长度。'],
  offset:['Local offsets','局部偏移','Subtract the median of all 81 local samples.','减去全部 81 个局部采样的中位数。'],
  dL:['Adjacent differences','相邻采样差','Subtract each local sample from the next, producing 80 values.','局部相邻采样用后一项减前一项，得到 80 个值。'],
  dy:['Detrended differences','去趋势后差分','Difference the 81 values of y.','对去趋势的 81 个值做一阶差分。'],
  delta:['Odd minus even','奇次减偶次','Align both folded curves by index and subtract.','将奇偶次折叠光变按索引对齐并相减。'],
  global:['Global offsets','全局偏移','Subtract the full-cycle median from G.','从 G 中减去整周期的中位数。'],
  outer:['Keep the wings','保留两侧','Join u[0:80] and u[121:201], omitting the central 41 samples.','拼接首尾各 80 个采样，跳过中心 41 个。'],
  fft:['Amplitude spectrum','幅度谱','Take the absolute values of the real-input Fourier transform of O−E.','对 O−E 做实输入傅里叶变换，取复数模长。'],
  features:['Assemble X','拼成 X','Combine the 14 measured features into one array.','按原顺序拼接 14 个特征。'],
  centers:['14 centers','14 个中心值','Read the selected program’s constants in feature order.','按特征顺序读取此版本的中心值常量。'],
  centered:['Subtract centers','减去中心值','Subtract each center from its corresponding feature.','各项特征减去自己的中心值。'],
  gains:['14 gains','14 个增益','Each feature has a separate multiplier. These numbers differ across programs.','每项特征使用单独的乘数，不同版本的常量有差别。'],
  scaled:['Apply gains','应用增益','Multiply each centered feature by its gain.','将去中心后的特征逐项乘上增益。'],
  active:['Bound features','限制特征幅值','tanh maps the 14 scaled values to [−1, 1]. The names a through n now hold these values.','用 tanh 将 14 个值映射到 [−1, 1]。变量 a 至 n 从此改指这些新值。'],
  ratio:['Define k(x)','定义 k(x)','For later calls, divide the standard deviation over 20 samples by that over the inner 6. There is no offset for a zero denominator.','后续调用取 20 项与内侧 6 项的标准差之比。分母为零时原式没有加小量。']
};
const factors=[
 ['Differences','局部差分','Square the ratio for a, the first differences of L.','对 L 的一阶差分计算 k 后平方。'],
 ['Local flux','局部光变','Use the same two windows of the local light curve.','在局部光变本身应用这两个窗口。'],
 ['Odd–even difference','奇偶差','Multiply by the standard deviation of O−E.','乘以 O−E 的标准差。'],
 ['Odd–even sum','奇偶和','Divide by the standard deviation of O+E.','除以 O+E 的标准差。'],
 ['Global flux','全局光变','Multiply by the standard deviation of G.','乘以全局光变 G 的标准差。'],
 ['Global slope','全局斜率','Divide by the standard deviation of the differences of G.','除以全局光变差分的标准差。'],
 ['Second differences','二阶差分','Apply diff again to a, then square its standard deviation.','再对 a 做一次差分，取标准差的平方。'],
 ['Scale the score','分数归一化','Divide the running result by the standard deviation of a raised to 1.4.','将当前值除以 a 的标准差的 1.4 次方。']
];

export function describe(t,s){
  if(s.kind==='pick')return [t('Strict decision','严格比较'),
    t('Only a score strictly above ','只有原分数严格大于 ')+s.threshold+
    t(' yields PLANET. The original program independently checks the decision and score.',' 才判行星。另运行未改动原作核对判定和分数。')];
  if(s.kind==='term')return [t('Term ','第 ')+(s.i+1)+t('',' 项')+' · '+s.symbol+' '+s.part,
    t('Use the current bounded features in this signed term. Preserve the original order of operations.','代入当前的有界特征，按原式顺序与符号累加。')];
  const item=s.kind==='feature'?features[s.i]:s.kind==='factor'?factors[s.i]:pre[s.kind];
  const prefix=s.kind==='feature'?'X['+s.i+'] · ':'';
  return [prefix+t(item[0],item[1]),t(item[2],item[3])];
}
export function program(t,m){
  return {file:m.raw,size:m.size+' B',lines:m.steps.map(s=>[s.pos,...describe(t,s),m.expanded])};
}
export function readout(t,e){
  const a=e.numbers;
  if(e.last)return number(a[1],8)+' > '+e.threshold+' → '+String(e.pred);
  if(e.kind==='ratio')return 'k(x) · s(x[30:50]) / s(x[37:43])';
  if(e.kind==='setup')return 'ε = '+a[0];
  if(e.kind==='term'||e.kind==='factor')return e.symbol+' '+number(a[1],6)+' → '+number(a[0],7);
  if(a.length===1)return e.name+' = '+number(a[0],8);
  const name=e.kind==='active'?'a…n':e.name;
  return name+'['+a.length+'] · '+number(Math.min(...a),4)+' … '+number(Math.max(...a),4);
}

// Shading indicates the source view or views behind a step, including
// indirect dependencies. Slices are half open and indexed from zero.
export function focus(e){
  if(!e)return {};
  const whole={G:true,L:true,O:true,E:true},odd={O:true,E:true};
  const local={L:true},both={L:true,G:true};
  const windows={L:[[30,50],[37,43]]};
  const slopes={L:[[30,51],[37,44]]};
  if(e.kind==='factor')return [slopes,windows,odd,odd,{G:true},{G:true},local,local][e.i];
  if(e.kind==='feature')return [both,slopes,windows,odd,odd,local,local,
    {L:[[25,40],[41,56]]},local,{G:[[0,80],[121,201]]},odd,{G:true},local,
    {L:[[0,20],[36,45]]}][e.i];
  return ({
    baseline:{L:[[0,15]]},detrend:{L:[[0,15],[66,81]]},offset:local,dL:local,dy:local,
    delta:odd,global:{G:true},outer:{G:[[0,80],[121,201]]},fft:odd,features:whole,active:whole
  })[e.kind]||{};
}
