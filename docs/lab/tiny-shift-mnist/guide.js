// One source line may contain many expressions. Use the original locations
// for navigation and split line 7 in Python's actual evaluation order.
const sourceLines=[0,13,2,5,6,7,7,7,7,7,7,7,7,7,7];
export const sourceLine=i=>sourceLines[i];
export const sign=n=>n>0?'+'+n:String(n);
export function guide(n,sources,t){
  const file='phase'+n+'.py',text=sources[file].text,raw=text.split('\n');
  const key=text.match(/\[\*b'([^']+)'\]/)[1],count=key.length;
  const cut=(n===339||n===299)?'1:':':',cols=n===339?4:3;
  const code=[null,'y[dst_y, dst_x] = x[src_y, src_x]',raw[1],raw[4],raw[5],
    "key = [*b'"+key+"']",'W = key ** c_[11:21]','d1 = d(X)','d2 = d(d1)','h = X * d2',
    'z = f(h)['+cut+', :, j, i]','aligned = z / a**i / b**j',
    n===260?'v = aligned.real.flat':"v = aligned.ravel().view('d')",'scores = W @ v','p = argmax(scores)'];
  const notes=[
    [t('Move the digit','平移数字'),t(
      'The test harness copies the overlapping part of a 28 × 28 MNIST image onto a blank canvas. Positive x goes right and positive y goes down. Orange pixels on the input fall outside the frame. The program receives only the shifted pixels.',
      '测试程序把 28 × 28 原图的重叠区域复制到空白画布。横向正值向右，纵向正值向下。原图上橙色的笔画会移出边框。分类器只能读到移动后的像素。'),'observe.py'],
    [t('Pad the border','补零'),t(
      'Two black pixels on each side make the input 32 × 32. The border lets the two gradient operations reach the edge of a stroke. It cannot recover ink lost in the crop.',
      '每边补两像素黑色，得到 32 × 32 的图。两次求梯度时可以保留边缘变化，但补零无法恢复被切掉的笔画。')],
    [t('Read the phase','读取相位'),t(
      'f is NumPy’s multidimensional FFT. The first horizontal and vertical harmonics rotate when the digit moves. Complex sign keeps their direction and sets the length to one. If either reference vanishes, the viewer stops that prediction before division.',
      'f 是 NumPy 多维傅里叶变换。数字移动时，横纵两个一次谐波会旋转。复数 sign 只保留方向，把长度归一到 1。如果参考值为零，演示会在做除法之前中止本次预测。')],
    [t('Select frequencies','选择频率'),t(
      'The j rows go from −2 to +2. The i columns go from 0 to '+(cols-1)+'. These integer coordinates index Fourier coefficients. They stay fixed when the digit moves.',
      'j 取 −2 到 +2，i 取 0 到 '+(cols-1)+'。这些整数用来索引频域系数，不会跟着图像移动。')],
    [t('Read the key','读取字节串'),t(
      'The literal in line 7 expands into '+count+' integers. Each stores one column of the classifier. Open Bytes to inspect any one. Training used image labels and a search over possible replacements.',
      '第 7 行的字节串展开成 '+count+' 个整数，每个存储分类矩阵的一列。点“字节”可检查任意一列。拟合时使用带标签图像搜索合适的替换值。')],
    [t('Expand the weights','展开权重'),t(
      'c_[11:21] is a column of ten exponents. Row k uses power 11 + k, with signed 64-bit wraparound. Bright cells have large magnitude. Mint marks positive values and orange marks negative values.',
      'c_[11:21] 是含 10 个指数的列。数字 k 的行使用 11 + k 次方，溢出时按 64 位有符号整数回绕。亮度表示绝对值，薄荷绿为正，橙色为负。')],
    [t('Find edges','提取边缘'),t(
      'd is numpy.gradient. It measures the signed change in brightness first down the image, then across. The two maps share a display scale.',
      'd 是 numpy.gradient，分别沿纵向、横向测量像素明暗的变化。两张图使用同一显示比例。')],
    [t('Differentiate again','再次求梯度'),t(
      'NumPy sees a stack with axes for direction, row and column. It differentiates along all three, producing three pairs of maps. The first pair compares the directions.',
      '第一次的结果堆叠后有方向、行、列三个轴。NumPy 沿三个轴分别求导，得到三对图。第一对比较两个梯度方向。')],
    [t('Weight by ink','按笔画加权'),t(
      'Multiplying all six maps by the digit makes every pixel with zero ink vanish. Mint and orange show the two signs of the response.',
      '六张图逐像素乘上数字图，背景为零的位置全部消失。薄荷绿和橙色显示响应的正负。')],
    [t('Transform the maps','变换特征图'),t(
      'fftn transforms the whole stack, including the two axes that enumerate the maps. The slice selects '+(cut===':'?'all six':'four of six')+' planes. The display shows the first two. Angle gives phase and brightness gives relative magnitude.',
      'fftn 对整个张量做变换，包含枚举特征图的两个轴。切片保留'+(cut===':'?'全部六':'六个中的四')+'个平面。这里展示前两个。指针方向代表相位，亮度代表相对幅值。')],
    [t('Cancel the shift','消去平移相位'),t(
      'A translation adds i times the horizontal phase shift and j times the vertical shift. Dividing by the matching powers of a and b cancels both. A crop that removes a stroke also changes the shape, so the cancellation can fail.',
      '平移为每个频点增加 i 倍横向和 j 倍纵向的相位偏移。除以 a、b 的相应幂可以抵消这两项。若平移切断笔画，形状也会改变，这个抵消过程可能失效。')],
    [t('Pack the features','排列特征'),n===260?t(
      'This model uses only real parts in row-major order. Its 90 values each pair with one byte in the key.',
      '这个版本仅使用实部，按行展开。90 个数与字节串的 90 个字节逐一配对。'):t(
      'Viewing complex numbers as doubles interleaves each real part with its imaginary part. There are '+count+' values in the same order as the key.',
      '把复数数组视为双精度实数组，每个实部后紧跟对应虚部。共 '+count+' 个数，顺序与字节串对应。')],
    [t('Score ten digits','给十个数字打分'),t(
      'A matrix–vector product forms ten weighted sums. The chart scales all ten by their largest absolute value. The scores are signed and uncalibrated.',
      '矩阵乘向量得到十个加权和。图中用最大的绝对值作为统一比例尺，原始得分有正负，未经概率校准。')],
    [t('Choose a digit','选择数字'),t(
      'NumPy returns the first index with the highest score. Only now does the viewer compare with the test label. For a drawing, it compares each prediction with the centre prediction.',
      'NumPy 返回最高分首次出现的位置。此时才将预测和测试标签比较。手写样本则与中心位置的预测进行比较。')]
  ];
  return {file,key,code,lines:notes.map((row,i)=>[i+1,...row])};
}
export function value(e,t){
  switch(e.pos){
    case 1:return 'x '+sign(e.dx)+'  y '+sign(e.dy)+' · '+e.lost+t(' px lost',' 像素截断');
    case 2:return '32 × 32';
    case 3:return e.missing?t('Undefined phase','相位无定义'):e.angles.map(v=>v.toFixed(2)).join(' / ')+' rad';
    case 4:return e.count+' '+t('bins','个频点');
    case 5:return e.length+' B · [0] = '+e.first;
    case 6:return '10 × '+e.weights.length/10+' · int64';
    case 7:case 8:case 9:return e.images.length+' × 32 × 32';
    case 10:case 11:return e.planes+' × 5 × '+e.angles.length/10;
    case 12:return e.features.length+' · float64';
    case 13:return 'max '+Math.max(...e.scores).toExponential(4);
    case 14:return 'p = '+e.label;
  }
}
