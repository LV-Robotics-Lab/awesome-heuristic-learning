export function labels(t){
  return {
    none:t('Diffusion','仅导热'),
    proportional:t('Air loss','温差散热'),
    constant:t('Fixed loss','固定散热')
  };
}
export function digits(value,n=3){
  if(!Number.isFinite(value))return '—';
  const x=Math.abs(value);
  if(x>=1e4||(x>0&&x<.5*10**-n))return value.toExponential(2).replace('e+','e');
  return value.toFixed(n).replace(/^-0\.0+$/,s=>s.slice(1));
}
export function definitions(t){
  const group={
    start:t('All six thermocouples initialize the run. After that, only the first and last readings drive the model. The displayed temperatures are differences from ambient air, so a reading can be negative.',
      '开局用六个热电偶的初始值。随后只把最近和最远的两个测点作为输入。显示值是相对于环境空气的温升，可以小于零。'),
    prior:t('Four interior temperatures become four sine coefficients. At the next step the solver carries its own coefficients forward. A measured interior value can never correct a bad prediction.',
      '把四个内部温升变换为四个正弦系数。下一步沿用求解器自身的系数，实测内部温升只参与评分，不会自动修正预测。'),
    model:t('The equation at an interior sensor is dθ/dt = k(θ₋ − 2θ + θ₊) − βθ − c. Neighboring sensors exchange heat at rate k = α/Δx². Fitting k directly avoids assuming a physical sensor spacing.',
      '内部测点满足 dθ/dt = k(θ₋ − 2θ + θ₊) − βθ − c。两侧的温升影响本点。直接拟合 k = α/Δx²，无需假设热电偶间距。'),
    none:t('With both losses zero, the model can only redistribute heat along the rod. Near equilibrium the predicted profile approaches a straight line between the endpoints.',
      '散热系数都为零时，模型只能沿杆重新分配热量。接近平衡时，预测温升在两端之间趋于直线。'),
    proportional:t('Each point exchanges heat with air in proportion to θ, its temperature above ambient. The same β therefore removes more heat at the hot end. A point below ambient gains heat.',
      '这一项随测点相对空气的温升 θ 增大。同一 β 下，热端散热更强，低于环境温度时反而从空气吸热。'),
    constant:t('Subtract c from the rate everywhere, even near ambient. This comparison asks whether merely adding a fitted number helps. At 1 Hz very large k and c give similar fits. Their individual values are poorly determined.',
      '每个位置的变化率都减去 c，即使温升接近零也如此。它检验多加一个可调参数是否足够。在 1 Hz 下，很大的 k 和 c 也能得到相近误差，单个参数难以辨识。'),
    kernel:t('Four spatial sine patterns separate the coupled system. Their decay rates are k times the eigenvalues of the discrete negative Laplacian plus β. exp(−rate × Δt) is the part retained from the previous sample.',
      '四种空间正弦分布将相互影响的测点解耦。模态衰减率等于 k 乘离散负拉普拉斯算子的特征值，再加 β。exp(−衰减率 × Δt) 是上个样点保留到此刻的比例。'),
    weights:t('Assume the measured endpoints vary linearly within one interval. Integrating each mode gives weights in seconds for the earlier and later samples. Their sum is the integral of the exponential over Δt.',
      '假设同一采样间隔内两端读数线性变化。分别积分早、晚两个样点对各模态的影响，权重单位为秒。两组权重之和是指数衰减函数在 Δt 内的积分。'),
    ends:t('The first and last probes directly drive their adjacent interior points. The constant-loss option adds a sink at all four interior points. This function runs twice, once per end of the time interval.',
      '两端热电偶直接影响各自相邻的内部点。固定散热模式还给四个内部点都减去 c。每个时间间隔调用两次，分别取起始和结束时的读数。'),
    project:t('The sine transform rearranges four physical temperatures into four mode amplitudes. The orthonormal basis is symmetric, so the same transform also maps amplitudes back into TC2–TC5 order.',
      '正弦变换将四个实际测点的温升转为四个模态的振幅。此正交归一矩阵对称，重复应用同一变换可恢复按 TC2 至 TC5 排列的温升。'),
    step:t('The result is the surviving old state plus the contribution from the measured boundaries during this interval. The loss term changes the balance between them. No interior observation has been read yet.',
      '上一步保留下来的状态与本间隔边界读数的贡献相加，得到新的模态振幅。散热项改变二者的平衡。到这里还没读取本次的内部实测值。'),
    cooling:t('The arrows show the local cooling term in °C/s. Outward arrows mean a positive loss. Their lengths grow with the square root of the magnitude and are capped for display. Select a probe to read the exact rate. This diagnostic is computed after the update and does not remove heat a second time.',
      '箭头表示局部散热项，单位为 °C/s。向外是散热，箭长随绝对值的平方根增加，超出显示范围后封顶。点选测点可读数。这是更新后计算的诊断量，不会重复扣除热量。'),
    control:t('Every equation advances from its own previous state and the same endpoint readings. Press the blue dashed legend to change the comparison model without refitting.',
      '三种方程分别延续各自的内部状态，读取相同的两端数据。点击蓝色虚线图例可切换对照模型，无需重新拟合。'),
    score:t('Read TC2–TC5 only after predicting them. The signed error is prediction minus measurement. The cumulative RMSE includes four errors per completed interval and excludes the shared starting values.',
      '预测完成后才读取 TC2 至 TC5，逐点用预测减实测。累计均方根误差每个已完成间隔计四个偏差，不计共同初值。')
  };
  return [
    ['n','start','Advance one sample','前进一个样点'],
    ['read','start','Measure TC1 and TC6','读取两端 TC1、TC6'],
    ['q','prior','Last model state','模型上一步状态'],
    ['k','model','Conduction rate k','传导速率 k'],
    ['none','none','No loss to air','关闭散热'],
    ['beta','proportional','Loss proportional to θ','按温升散热'],
    ['constant','constant','Constant loss rate','固定散热率'],
    ['rates','kernel','Decay rates','四个衰减率'],
    ['decay','kernel','Retained fractions','各模态保留比例'],
    ['area','weights','Exponential integral','衰减积分'],
    ['right','weights','Later weights','晚样点权重'],
    ['left','weights','Earlier weights','早样点权重'],
    ['ends','ends','Near and far probes','近端、远端读数'],
    ['input','ends','Endpoint forcing','边界输入与固定散热'],
    ['drive','project','Convert to four modes','转到四个模态'],
    ['start','ends','Start of the interval','间隔开始时'],
    ['end','ends','End of the interval','间隔结束时'],
    ['retained','step','State retained','保留的状态'],
    ['forced','step','Boundary contribution','边界输入贡献'],
    ['next','step','Advance the four modes','推进四个模态'],
    ['prediction','project','Predicted TC2–TC5','预测 TC2 至 TC5'],
    ['cooling','cooling','Cooling at TC2–TC5 · °C/s','TC2 至 TC5 散热率 · °C/s'],
    ['predicted','control','Keep this prediction','记下本模型预测'],
    ['control','control','Advance a comparison model','推进对照模型'],
    ['truth','score','Reveal interior readings','读取内部实测值'],
    ['errors','score','Prediction minus measurement','预测减实测'],
    ['sum','score','Sum of squared errors','累计平方误差'],
    ['rmse','score','Cumulative RMSE','累计均方根误差'],
    ['record','score','Finish the sample','完成本次评分']
  ].map(([key,section,en,zh])=>({key,label:t(en,zh),note:group[section]}));
}

export function reading(op,t){
  const {tag:k,value:v}=op;
  if(k==='n')return '#'+v;
  if(k==='none')return 'β = c = 0';
  if(k==='k'||k==='beta')return digits(v,5)+' s⁻¹';
  if(k==='constant')return digits(v,5)+' °C/s';
  if(k==='control')return labels(t)[v[0]]+' · '+v.slice(1).map(x=>digits(x,2)).join(' ');
  if(k==='sum')return digits(v,3)+' °C²';
  if(k==='rmse'||k==='record')return digits(v,5)+' °C';
  const decimals=['read','prediction','predicted','truth','ends'].includes(k)?2:3;
  return v.map(x=>digits(x,decimals)).join('  ');
}
