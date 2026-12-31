// Positions are lines in the upstream nirEngine.js. The worker sends data
// from exactly the active call. The guide never constructs execution events.
export const unit={moisture:'%',fat:'%',protein:'%',d4052:'g/mL',bp50:'°C',visc:'cSt'};
export const targetNames=t=>({
  moisture:t('Moisture','水分'),fat:t('Fat','脂肪'),protein:t('Protein','蛋白质'),
  d4052:t('Density','密度'),bp50:t('Boiling point','沸点'),visc:t('Viscosity','黏度')
});
export const experiments=t=>({
  clean:t('Measured','实测光谱'),mask:t('Mask 3 bands','遮挡三段'),
  spike:t('Add spike','添加尖峰'),shift:t('Shift +1.5','偏移 +1.5'),
  mild:t('Light noise','轻噪声'),noise:t('More noise','强噪声')
});
export const regimes=t=>({
  clean:t('Clean','原始分支'),slipped:t('Realign','偏移校正'),
  noisy_1:t('Smooth 1','平滑 1'),noisy_2:t('Smooth 2','平滑 2')
});
export const format=(target,v)=>Number.isFinite(v)?v.toFixed(target==='d4052'?6:3):'—';
export const number=v=>!Number.isFinite(v)?'—':Math.abs(v)<.001&&v!==0?v.toExponential(3):String(+v.toPrecision(6));
export function program(t){
  return {size:'NIR · JS',file:'nirEngine.js',lines:[
    [229,t('Prepare the measured input','准备实测输入'),
      t('The 54 Tecator meat samples have 100 channels each. The 25 diesel samples have 401. Try sample 69 and mask the three sensitive bands. The original test replaces each selected channel with its training mean. Labels never enter the predictor.',
        '54 条 Tecator 肉样光谱各有 100 个通道，25 条柴油光谱各有 401 个通道。选 69 号肉样遮挡三段敏感波长，程序会把这些通道替换为各自的训练均值。预测时不读取参考标签。')],
    [184,t('Look up the fitted model','选择拟合参数'),
      t('Each sample supports three regression targets. The author counts 175 effective Python lines and 1,852,561 bytes of fitted state. The browser export uses 3,904,368 bytes. Some arrays share storage. Others combine two float32 values for extra precision.',
        '每条光谱对应三个回归目标。作者统计 Python 有效代码 175 行，另有 1,852,561 字节拟合状态。浏览器版参数文件为 3,904,368 字节。部分数组共享存储，部分数值由两个单精度数相加以保留精度。')],
    [186,t('Copy the spectrum','复制光谱'),
      t('Make a working copy. The dashed reference curve remains the original measurement throughout the run.',
        '复制出待处理的光谱。虚线始终保留原始测量值。')],
    [83,t('Predict each channel from its neighbors','用其他通道估计各通道'),
      t('Center the input on the training mean and apply H and its transpose. A large residual is a possible spike. A local difference test must also agree before the code changes a value.',
        '从输入减去训练均值，再用 H 和它的转置投影。残差较大的通道可能有尖峰，局部差分还需给出一致的判断。')],
    [102,t('Repair a confirmed spike','修复确认的尖峰'),
      t('Subtract the estimated impulse at the strongest accepted channel. Recompute the residual before the next repair, up to three times.',
        '找到得分最高且通过检查的通道，从中减去估计的脉冲。每修复一次就重算残差，最多修复三次。')],
    [187,t('Finish spike detection','完成尖峰检测'),
      t('A zero count leaves every input channel unchanged. A large artificial step between bands may also trigger the detector.',
        '计数为零时，所有输入通道保持不变。人为遮挡造成的突变也可能触发检测。')],
    [188,t('Center and scale this sample','逐样本标准化'),
      t('Subtract this spectrum’s mean and divide by its standard deviation. The plot restores the original units for comparison.',
        '减去这条光谱的均值，再除以标准差。图中会还原到原刻度，便于直接比较。')],
    [189,t('Estimate noise and shift','估算噪声与偏移'),
      t('Third differences estimate roughness. Two rounds of registration estimate a signed offset d in channel units. The solver clips d to the interval from −3 to 3.',
        '三阶差分估算粗糙度。经过两次配准得到有正负号的偏移 d，单位是通道，限制在 −3 至 3 之间。')],
    [190,t('Compare both noise thresholds','比较两个噪声阈值'),
      t('Level 0 can use the measured or aligned branch. Levels 1 and 2 select different noise models, regardless of the detected shift.',
        '等级 0 走原始或偏移校正分支。等级 1 和 2 分别使用两组噪声模型，此时不再按偏移量分支。')],
    [191,t('Start with the clean model','以原始模型为起点'),
      t('Use the unmodified views unless the selected correction below replaces them. The next line shown depends on the input.',
        '先选原始模型。若下面的条件成立，则换用校正后的模型。下一处暂停点取决于本次输入。')],
    [193,t('Enter the noise branch','进入噪声分支'),
      t('Choose the model trained at the appropriate noise level. Each noise model has its own smoothing matrix and fitted kernels.',
        '选择以对应噪声等级训练的模型。每种模型都有各自的平滑矩阵和核回归参数。')],
    [195,t('Apply the Wiener filter','应用维纳滤波'),
      t('Use W and its transpose to reduce the components that are atypical in the training spectra.',
        '用矩阵 W 及其转置衰减训练光谱中少见的分量。')],
    [196,t('Restore the training center','加回训练中心'),
      t('Add the center c back to the smoothed vector. The solid curve shows the result on the measurement scale.',
        '把中心向量 c 加回平滑后的信号。实线以原始测量刻度显示结果。')],
    [199,t('Enter the slip branch','进入偏移分支'),
      t('If roughness is low and the absolute shift exceeds the fitted cutoff, realign the spectrum before regression.',
        '粗糙度低且偏移绝对值超过阈值时，程序会先把光谱校正到原来的波长位置。')],
    [200,t('Resample the shifted input','对偏移输入重新采样'),
      t('Use cubic interpolation at channel i − d. The shift control first displaces the measured signal in the opposite convention.',
        '用三次插值在第 i − d 个通道采样。偏移实验先按相反方向移动实测光谱。')],
    [161,t('Project local derivatives','投影局部导数'),
      t('Each view filters at a different width or derivative order, standardizes the result, then multiplies it by V. Several views can describe the same spectrum.',
        '每组特征的滤波宽度或导数阶数不同。滤波结果经过标准化，再乘以 V。程序会从多个角度处理同一条光谱。')],
    [162,t('Center the projection','中心化投影'),
      t('Subtract the learned mean m in this view’s projected coordinates. The displayed value is its first coordinate.',
        '在这组投影坐标中减去训练时学到的均值 m。这里显示第一个坐标。')],
    [170,t('Find squared distances','求距离平方'),
      t('Compare the vector with every row of A. The display identifies the nearest row using a zero-based index. All rows contribute to the next step.',
        '将向量与 A 的每一行比较。这里显示最近一行的下标，从 0 开始。下一步会用到所有行。')],
    [173,t('Read a kernel and its weights','读取核宽度和权重'),
      t('The nearest row’s dual coefficient is shown beside the length scale. Explore the full array under Parameters.',
        '这里显示核宽度和最近一行的对偶系数。在“参数”里可以查看完整数组。')],
    [175,t('Sum weighted similarities','对相似度加权求和'),
      t('A Gaussian converts each squared distance to a similarity. The original kernel adds 100 and scales each contribution by its fitted coefficient.',
        '高斯核把每个距离平方变成相似度，原核函数加上 100 后，再乘以相应的拟合系数。')],
    [176,t('Accumulate kernel outputs','累加各组核输出'),
      t('This running sum still uses normalized units. Inspect earlier calls to see how a different kernel or view changes the subtotal.',
        '当前累加值仍然是标准化单位。点击调用记录可查看各组特征和不同核宽度对小计的影响。')],
    [179,t('Return the normalized estimate','返回标准化估计'),
      t('All fitted views have contributed. The output still needs the target’s training mean and standard deviation.',
        '全部特征组都已累计完成。下一步会用目标在训练集中的均值和标准差还原单位。')],
    [203,t('Recover the target units','还原目标单位'),
      t('Multiply the normalized estimate by sy and add my. Only now can the interface compare this output with its measured reference.',
        '将标准化估计乘以 sy，再加上 my。到这一步才会显示预测结果并与实测值比较。')],
    [204,t('Recover the spectrum scale','还原光谱刻度'),
      t('Convert the processed spectrum back to the original scale for display. This line leaves the prediction unchanged.',
        '为便于画图，把处理后的光谱转换回原始刻度。这一步不会改变预测。')],
    [205,t('Return the prediction','返回预测'),
      t('The Holdout tab reruns every spectrum for the selected dataset. The original report rejected the overall method because moisture and density exceeded the 25% error increase allowed over cross-validation.',
        '“留出集”页可重算当前数据集的每条光谱。作者要求留出误差较交叉验证增幅不超过 25%，水分和密度均超出限制，因此整体判定未通过。')]
  ]};
}
export function value(t,event){
  const {pos,data:d,state:s}=event,f=number;
  switch(pos){
    case 229:return d.x.length+' ch · '+t('masked ','遮挡 ')+d.masked;
    case 184:return d.dataset+' · '+d.target+' · '+d.n+' ch';
    case 186:return 'Float64['+d.channels+']';
    case 83:return t('pass ','第 ')+d.pass+t('',' 遍')+' · H['+d.channels+', …]';
    case 102:return 'x['+d.channel+'] −= '+f(d.delta);
    case 187:return t('repaired ','修复 ')+d.repaired;
    case 188:return 'μ '+f(d.mean)+' · σ '+f(d.sd);
    case 189:return 'r '+f(d.rough)+' · d '+f(d.shift);
    case 190:return f(d.limits[0])+' / '+f(d.limits[1])+' → '+d.level;
    case 191:return d.viewCount+' '+t('clean views','组原始特征');
    case 193:case 199:return regimes(t)[d.regime];
    case 195:return 'W['+s.n+', '+d.width+']';
    case 196:case 200:case 204:return t('corrected','校正后')+' [0] '+f(d.curve[0]);
    case 161:return t('view ','特征 ')+(d.viewIndex+1)+' · '+d.width+' → '+d.projection.length;
    case 162:return 'a[0] '+f(d.projection[0])+' · m[0] '+f(d.origin);
    case 170:return 'A['+d.nearest+'] · d² '+f(d.distance);
    case 173:return 'ℓ '+d.length+' · α '+f(d.coefficient);
    case 175:return 'Σ '+f(d.sum);
    case 176:return 'out '+f(d.partial);
    case 179:return f(d.normalized);
    default:return format(s.target,d.pred)+' '+unit[s.target];
  }
}
