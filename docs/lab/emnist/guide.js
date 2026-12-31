export const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const label=row=>letters[(16*row+3)%73%26];
export const num=v=>Number(v.toPrecision(4)).toString();
export const sci=v=>v===0?'0':v.toExponential(2).replace('e+','e');
export const avg=['xy','yy','row','col'];
export function guide(t){
  return [
    [2,t('Position the pixels','给像素定位'),t('X is a 28 × 28 array of grayscale intensities, cast to float64. The column vector i numbers the rows from −14 to 13. Transposing i gives column coordinates.','X 是 28 × 28 的灰度值，转成 float64。列向量 i 给每行编号，从 −14 到 13。i.T 给出列坐标。')],
    [3,t('Weight a quantity by ink','用笔迹做加权平均'),t('m divides the ink-weighted sum of its argument by the total ink. It runs four times. The last two calls come from inside b.','m 以每个像素的亮度为权重求平均。它执行四次，最后两次由 b 调用。')],
    [4,t('Measure the diagonal','计算交叉矩'),t('Each pixel contributes its row times its column. Ink in the upper left or lower right contributes positively. The other diagonal contributes negatively.','每个像素贡献行列坐标的乘积。左上和右下的墨迹给正值，另一条对角线给负值。')],
    [5,t('Measure vertical spread','计算纵向二阶矩'),t('Square the row offsets. Ink far above or below the center has a larger effect. Both moments use the fixed origin at pixel (14, 14).','行坐标平方，离中心越远的墨迹影响越大。两个矩都以第 (14, 14) 个像素为固定原点。')],
    [6,t('Estimate slant','估计倾斜度'),t('The ratio k estimates horizontal drift per row. The orange line passes through the fixed origin. Later, k changes the gradient and the sampling columns.','k 估计每往下一行，笔迹横向偏移多少。橙线通过固定原点。后面它会同时改变梯度和采样列。')],
    [7,t('Set up four channels','准备四个通道'),t('The posted c_ expression creates four integers with shape (4, 1, 1). The same indices set up the direction maps and the four windows per axis.','原式 c_ 得到形状 (4, 1, 1) 的四个整数。方向图和每轴的四个窗口都用这组编号。')],
    [8,t('Make overlapping windows','构造重叠窗口'),t('b makes four smooth bands. The first call runs across rows. The second call follows slanted columns. A pixel can contribute to neighboring cells.','b 生成四个平滑窗口。第一次沿行计算，第二次沿倾斜的列计算。一个像素可以同时影响相邻格子。')],
    [9,t('Find stroke edges','寻找笔画边缘'),t('NumPy takes differences along rows, then columns. Opposite colors indicate opposite signs. These are image gradients. No model parameter is updated.','NumPy 分别沿行、列求差分。两种颜色表示正负方向。梯度来自像素，模型参数保持不变。')],
    [10,t('Correct the gradient','修正梯度'),t('The real part holds y + kx and the imaginary part holds −x. This describes a slant-corrected edge using one complex number per pixel.','实部是 y + kx，虚部是 −x。每个像素用一个复数表达倾斜校正后的边缘。')],
    [11,t('Read 328 characters','读取 328 个字符'),t('CP850 stores each character in one byte. Python decodes these bytes first, then ord reads a Unicode code point. Inspect all 328 under Weights.','CP850 中每个字符占一字节。Python 先解码，ord 再读取 Unicode 码点。点“权重”可查全部 328 个字符。')],
    [12,t('Raise to eight powers','计算八个幂次'),t('Each integer is raised to powers 12 through 19. NumPy keeps only the low 64 bits, interpreted as a signed integer. Floating-point powers would give a different classifier.','每个整数取 12 到 19 次幂。NumPy 按有符号 64 位整数回绕。换成浮点幂会得到另一个分类器。')],
    [13,t('Form 41 rows of weights','组成 41 行权重'),t('The transpose places eight consecutive powers of each character together. Eight characters supply one 64-weight row. There are 41 rows for 26 letters.','转置把同一字符的八个幂排在一起。八个字符提供一行 64 个权重。26 个字母对应 41 行。')],
    [14,t('Separate stroke directions','分离笔画方向'),t('Squaring z makes a reversed edge give the same response. Four quarter-turns in this doubled-angle space give four unsigned directions. Only positive responses survive.','z 平方后，边缘反向也会得到同样响应。倍角空间里的四个四分之一圈对应四个无向方向。只保留正值。')],
    [15,t('Locate four row bands','定位四个横带'),t('b(i) returns four vertical weighting profiles. Each is shared across the width of the image.','b(i) 计算四组沿纵向变化的权重。每组在同一行内取值相同。')],
    [16,t('Follow four slanted columns','沿斜列取样'),t('Subtract k times the row from each column coordinate. The new bands can follow tilted strokes. Combining row and column bands gives 16 soft cells.','列坐标减去 k 倍行坐标，让窗口跟随倾斜笔迹。横纵窗口相乘得到 16 个软分区。')],
    [17,t('Pool into 16 cells','汇总到 16 格'),t('einsum adds each direction response times its row and column weights over all pixels. Each of four maps contributes a 4 × 4 grid.','einsum 把方向响应乘横纵权重，再对所有像素求和。四个方向各得到一张 4 × 4 网格。')],
    [18,t('Compress the contrast','压缩响应差距'),t('Raising each cell to 0.7 reduces the gap between strong and weak edges. Reading the four grids in order yields 64 numbers.','每格取 0.7 次幂，缩小强弱边缘的差距。按方向依次读出四张网格，一共 64 个数。')],
    [19,t('Score all 41 rows','计算 41 个得分'),t('One matrix product computes all scores together. Each row uses 64 signed weights. Negative scores are possible. These values are not probabilities.','一次矩阵乘法同时计算全部得分。每行用 64 个有符号权重。分数可以为负，没有转换成概率。')],
    [20,t('Choose the largest score','找出最高分行'),t('argmax picks the index of the largest score. This is still a row number from 0 to 40.','argmax 选择分数最高的行。到这一步只有 0 到 40 之间的行号。')],
    [21,t('Map the row to a letter','把行号映射为字母'),t('Multiply the winning index by 16, add 3, take the remainder modulo 73, then modulo 26. Some rows share a letter. The reference label stays outside the worker.','获胜行号乘 16 加 3，先对 73 取余，再对 26 取余。不同的行可以映射到相同字母。参考标签始终留在计算线程之外。')]
  ];
}

export function value(e,t){
  const p=e.pos;
  if(p===2)return 'i = [−14 … 13]';
  if(p===3)return 'm('+['i·iᵀ','i²','i','iᵀ−ki'][e.visit-1]+') = '+num(e.mean);
  if(p===4)return 'xy = '+num(e.xy);
  if(p===5)return 'yy = '+num(e.yy);
  if(p===6)return 'k = '+num(e.slant);
  if(p===7)return 't = [0, 1, 2, 3]';
  if(p===8)return e.visit===1?'4 × 28 × 1':'4 × 28 × 28';
  if(p===9)return 'y, x ∈ ℝ²⁸ˣ²⁸';
  if(p===10)return 'z · 28 × 28';
  if(p===11)return t('328 code points','328 个码点');
  if(p===12)return '8 × 328 · int64';
  if(p===13)return 'W · 41 × 64';
  if(p===14)return '4 × 28 × 28';
  if(p===15)return 'b(i) · 4 × 28 × 1';
  if(p===16)return 'b(iᵀ − ki) · 4 × 28 × 28';
  if(p===17)return '4 × 4 × 4';
  if(p===18)return 'f · 64';
  if(p===19)return t('41 scores','41 个得分');
  if(p===20)return '#'+e.winner+' · '+sci(e.scores[e.winner]);
  return '#'+e.winner+' → '+e.answer+' → '+letters[e.answer];
}
