export const project='zengsihang/hl-regularization';
export const revision='1055692fc2540bee6df8bcfe988bb0f6807e6176';
export const path=r=>'runs/fmnist_hl_reg/history/round_0'+r+'.py';
export const upstream=r=>'https://github.com/'+project+'/blob/'+revision+'/'+path(r);
export const labels=t=>[t('T-shirt','短袖'),t('Trouser','长裤'),t('Pullover','套衫'),t('Dress','连衣裙'),t('Coat','外套'),t('Sandal','凉鞋'),t('Shirt','衬衫'),t('Sneaker','运动鞋'),t('Bag','包'),t('Ankle boot','短靴')];
export function notes(t,r){
  return [
    [t('Weights','权重'),t('Each class has 1,516 integer weights, one scale and one bias. We fitted each round with its original Python program on the same 500 training images.','每类有 1,516 个整数权重、一个缩放系数和一个偏置。两轮分别用对应的原始 Python 程序在同一批 500 张训练图上拟合。')],
    [t('View','视图'),t('Compare the same garment alone and with two neighbors. Repeat for four one-pixel shifts. Empty pixels become zero.','对比同一件衣物单独分类和与两张邻图共同分类的结果。再向上下左右各移一个像素重复计算，空位补零。')],
    [t('Foreground','前景'),t('Subtract the 16th percentile of pixel values from each image and clip negative values to zero.','每张图单独减去亮度的第 16 百分位数，把负值置零。')],
    [t('Contrast','对比度'),t('Subtract the mean and divide by the standard deviation plus a small constant, so bright and dim garments have comparable contrast.','减去均值，再除以标准差与微小常数之和，减小衣物明暗差异的影响。')],
    [t('Blur','平滑'),t('Smooth across rows and columns with a Gaussian of width 0.7 pixels. So far the two views of the middle image are identical.','沿行和列用标准差为 0.7 像素的高斯核平滑。到这一步，两边的中心图完全相同。')],
    [t('Gradient','梯度'),r===4?t('Sobel differentiates along one axis and smooths along every other axis. On a stack this includes the previous and next image, with weights 1, 2, 1. Look for their outlines in the horizontal derivative.','Sobel 沿一个轴求导，同时平滑其他轴。图像堆叠后，前图、本图和后图也会按 1、2、1 混合。注意水平方向的导数图里有没有邻图的轮廓。'):t('Use differences along height and width only. The derivatives come entirely from the selected garment, even when its neighbors change.','只沿图像高度和宽度做差分。换掉左右邻图，导数仍然完全来自同一张中心图。')],
    [t('Strength','强度'),t('Combine the two derivatives into the magnitude of each edge. Brighter pixels indicate sharper changes.','合并两个方向的导数，求每个像素的边缘强度。越亮表示变化越剧烈。')],
    [t('Directions','方向'),t('Split each edge between two of 16 directions. Hue shows the strongest direction and brightness shows its vote.','把边缘强度分配到 16 个方向中最近的两个。颜色表示票数最多的方向，亮度表示它的票数。')],
    [t('HOG','方向直方图'),t('Pool votes in 7 × 7 and 4 × 4 grids, once with opposite directions merged and once with adjacent directions merged. The strokes show all eight bins in each cell of the first grid.','按 7 × 7 和 4 × 4 网格汇总，分别合并相反方向和相邻方向。线段展示第一组网格里每个格子的八个方向。')],
    [t('Appearance','外观'),t('Add brightness, fine texture, peak edge strength, profiles and left–right asymmetry. The map shows the 14 × 14 intensity averages.','补充亮度、细节纹理、最强边缘、行列统计和左右不对称度。图中展示 14 × 14 的局部亮度均值。')],
    [t('Features','特征'),t('Join 1,040 orientation features with 476 appearance features. Each tile represents one number, in row order.','按顺序拼接 1,040 个方向特征和 476 个外观特征。按行排列，每格代表一个数。')],
    [t('Blend','融合'),t('Give the centered view half the weight and each shifted view one eighth. The displayed vector accumulates one view at a time.','中心视图占一半权重，四个平移视图各占八分之一。图中向量逐次累加。')],
    [t('Scores','得分'),t('Multiply the feature vector by the decoded weight matrix and add ten biases. Each bar is a raw score from a ridge classifier.','特征向量乘以解码后的权重矩阵，再加上十个偏置。每根条形表示岭回归分类器的原始得分。')],
    [t('Prediction','预测'),t('Pick the highest score on each side. The true label is revealed only for comparison. An invalid score vector is flagged separately.','两侧各取最高分的类别，再显示真实标签供对照。若得分向量无效，会单独标明。')]
  ];
}
