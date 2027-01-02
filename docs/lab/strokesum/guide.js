export function guide(t){
  return {
    words:[t('Unpack the program','解码程序'),t('The 13 bytes store eight 13-bit choices for digits 0, 5, 1, 6, 2, 7, 3 and 8, in that order. The browser port runs the decoder and Scribble algorithms separately.','13 字节依次存储数字 0、5、1、6、2、7、3、8 的笔画编号，每个占 13 位。浏览器分别运行解码器和 Scribble 的算法。')],
    ids:[t('Recover two IDs','补齐两个编号'),t('Each group of five sums to a multiple of 8,192. Subtract the other four IDs from zero modulo 8,192 to get digits 4 and 9. The Python decoder passes these ten IDs to Scribble in 20 bytes.','每组五个编号相加是 8192 的倍数。对前四个编号的和取负再模 8192，就得到数字 4 和 9 的编号。Python 解码器将十个编号写成 20 字节交给 Scribble。')],
    stroke:[t('Draw six variations','绘制六种笔迹'),t('Each number selects an initial angle and five bends. Scribble adds six fixed jitter patterns and draws each path in 40 steps. Each tile at right shows the first variation for one digit.','每个编号决定起笔角和五段弯曲程度。Scribble 加入六种固定抖动，每种笔迹分 40 步绘制。右侧每格显示一个数字的第一种笔迹。')],
    proto:[t('Build a prototype','生成原型'),t('Average the six feature vectors, subtract a synthetic mean and apply a 177 × 177 metric. Scribble estimates this metric once using 2,000 pairs of random pen paths. The result is 177 weights plus a bias for this digit.','将六组特征取均值，减去合成笔迹的均值，再应用 177 × 177 的度量矩阵。Scribble 启动时用 2000 对随机笔迹估计该矩阵。每个数字得到 177 个权重和一个偏置。')],
    blur:[t('Smooth the input','平滑输入'),t('Apply a seven-tap Gaussian filter horizontally and vertically to the selected 28 × 28 test image.','对选中的 28 × 28 测试图像沿水平和垂直方向分别做一次七点高斯滤波。')],
    frame:[t('Measure the slant','估计倾斜'),t('The pixel intensities determine the center of mass, scale and shear. The cross marks the center. The orange axis follows the shear.','用像素亮度估算重心、尺度与倾斜度。交点表示重心，橙轴表示倾斜方向。')],
    fine:[t('Fine edges','细粒度边缘'),t('Each 5 × 5 map contains one gradient orientation. Opposite directions share a bin. These five maps give 125 features.','每张 5 × 5 图表示一种梯度方向，相反方向计入同一格。五张图合计 125 个特征。')],
    coarse:[t('Coarse edges','粗粒度边缘'),t('Pool the same gradients into larger regions. Eight directions over a 2 × 2 grid give 32 more features.','在更大区域内统计相同梯度。每张图 2 × 2 格，八个方向共增加 32 个特征。')],
    ink:[t('Straighten the digit','拉直数字'),t('Use the measured frame to resample the digit onto a centered 24 × 24 grid.','利用刚才估算的坐标系重采样，得到居中的 24 × 24 图像。')],
    hollows:[t('Find gaps','寻找空隙'),t('From each point look left, right, up and down for ink. The first map finds enclosed gaps. The next four measure openings to each side. Pool into four regions per map to get 20 features.','从每一点往左、右、上、下找笔迹。第一张显示封闭空洞，后四张分别显示向四个方向的开口。每图汇总到四个区域，得到 20 个特征。')],
    scores:[t('Score ten digits','计算各类得分'),t('Join all 177 features. Multiply them by each prototype’s weights and add its bias. Higher scores win. These are raw scores, with no probability normalization.','拼接 177 个特征，与每个原型的权重做点积，再加偏置。分数越高越好，未经概率归一化。')],
    best:[t('Choose the maximum','选择最高分'),t('Return the digit with the highest score. Only the display reads the test label, after inference. Try test image #6 to inspect a mistake.','输出最高分对应的数字。仅展示界面在推理完成后读取真实标签。可选第 6 号测试图查看误判。')]
  };
}
