export const code=[
  'predict(rgb, width, height)',
  'color = 128 + red_blue_contrast(rgb)',
  'light = sample_brightness(rgb, 32, 32)',
  'cells = pack_edges_and_color(light, color)',
  'features = func_1(cells, 6, 10, 24)',
  'x = func_1(features, 4, 24, 12)',
  'score[c] = bias[c] + dot(unpack(W[c]), x)',
  'return argmax(score)'
];
export function program(t){
  return {file:'predict.wasm',size:'6,784 B',lines:[
    [1,t('Input crop','输入裁图'),t('predict reads a pointer to three bytes per pixel, width and height. It expects one sign in the frame. The bytes shown above count learned data only.','predict 读取 RGB 像素地址、宽和高。每个像素占三字节，图片应裁到只有一个路标。上方字节数只计学得的数据。')],
    [2,t('Red and blue','红蓝对比'),t('The program samples 32 × 32 points. It stores 128 plus the integer part of 127 × (red − blue) / (red + blue + 24). Gray is neutral. The two 32 × 32 planes are written in one loop.','在 32 × 32 个采样点上计算 127 × (红 − 蓝) / (红 + 蓝 + 24)，向零取整后加 128。灰色表示中性。两个 32 × 32 平面在同一循环中写入。')],
    [3,t('Brightness','亮度'),t('The brightness sample weights green twice as much as red or blue. The same loop interpolates between neighboring pixels.','亮度采样时，绿色的权重是红色或蓝色的两倍。同一循环也在相邻像素之间插值。')],
    [4,t('Local patterns','局部结构'),t('Each of the 64 cells holds eight edge values and two color values. The ten tiles separate the channels, with brighter squares for larger values. Each stage shares one brightness scale across its tiles.','64 个网格各有 8 个边缘值和 2 个颜色值。十幅小图分别显示各通道，颜色越亮数值越大。每个阶段内各通道使用同一亮度尺度。')],
    [5,t('First filter pass','第一次滤波'),t('The first call to function 1 processes ten channels and writes 24 maps of 6 × 6 values. Inspect a tile to see the exact value in memory.','第一次调用函数 1，读取 10 个通道，写入 24 幅 6 × 6 特征图。点选小图可读取该格的真实内存值。')],
    [6,t('Second filter pass','第二次滤波'),t('The same function processes the 24 maps and writes 12 maps of 4 × 4 values. Together these make the 192 numbers used by every class.','同一函数读取 24 个通道并输出 12 幅 4 × 4 特征图。所有类别共用这 192 个数。')],
    [7,t('Class scores','类别打分'),t('One score per loop iteration. Each of 96 packed bytes holds two four-bit weights. Subtract 8 from each nibble, multiply by the corresponding feature and add the bias. The live ranking only uses classes visited so far.','每轮计算一类。96 个字节各存两个四位权重，每个半字节减去 8，与对应特征相乘，累加后加偏置。排名只含已计算的类别。')],
    [8,t('Prediction','预测结果'),t('predict returns the first class with the largest integer score. These scores are not probabilities. Only now do we compare the result with the dataset label.','predict 返回得分最大的第一个类别。整数分数不表示概率。到这一步才拿结果和数据集标签对照。')]
  ]};
}
export function name(t,labels,i){
  return t(labels[i],['20 km/h','30 km/h','50 km/h','60 km/h','70 km/h','80 km/h','解除限速 80','100 km/h','120 km/h','禁止超车','货车禁止超车','交叉口优先','优先道路','让行','停车','禁止通行','禁止 3.5 吨以上货车','禁止驶入','注意危险','左弯','右弯','连续弯道','路面不平','易滑','右侧变窄','施工','信号灯','行人','儿童','自行车','冰雪路面','野生动物','解除限制','前方向右','前方向左','直行','直行或右转','直行或左转','靠右','靠左','环岛','解除禁止超车','解除货车禁止超车'][i]);
}
