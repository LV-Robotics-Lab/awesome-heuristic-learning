import {days,lines} from './catalog.js';

export function steps(t,day){
  const camera={
    clear:t('The camera sends the same 64 × 64 RGB pixels to both classifiers. Neither sees the image index, label or camera setting.',
      '相机把相同的 64 × 64 RGB 像素交给两个分类器。它们都看不到图片编号、标签和相机设置。'),
    evening:t('A seeded transformation lowers brightness, attenuates green and blue, then adds noise. This simulates dusk.',
      '程序按固定种子降低亮度，衰减绿色和蓝色，再添加噪声以模拟黄昏。'),
    night:t('A seeded transformation mixes the channels into gray, dims the result and adds noise before copying into three channels.',
      '程序按固定种子将颜色混为灰度，调暗后加入噪声，再复制到三个通道。'),
    sideways:t('A seeded coin flip selects a clockwise or counterclockwise quarter turn.',
      '固定种子决定顺时针或逆时针旋转 90 度。')
  };
  const extract=[
    [t('Patches','图块'),t('A 6 × 6 RGB window moves two pixels at a time. Subtract each window mean and scale by its contrast with a stabilizer. The map shows the standard deviation after normalization.',
      '6 × 6 彩色窗口每次滑动两像素。减去各窗口均值，用加了稳定项的对比度缩放。图中显示归一化后的标准差。')],
    [t('Match','匹配'),t('Compare each normalized window with 400 learned filters. Each heatmap cell shows the largest absolute response at that position. The outline marks the strongest window.',
      '每个归一化窗口都和 400 个拟合滤波器比较。每格显示该位置响应的最大绝对值，方框标出响应最强的窗口。')],
    [t('Threshold','阈值'),t('Keep the part of a positive or negative response beyond 0.5, in separate channels. The map counts nonzero channels per window.',
      '正负响应分别占用不同通道，只保留幅度超过 0.5 的部分。热图显示每个窗口的非零通道数。')],
    [t('Pool','分区'),t('Average 100 windows in each of nine cells, then take square roots. Each displayed value sums 800 descriptor entries in that cell. These totals precede classification.',
      '每格平均 100 个窗口，再开平方。九宫格里的数值各是 800 个描述量之和，还没有打分类分数。')]
  ];
  const vote=[t('Decide','分类'),t('Center and rescale 7,200 entries, multiply by the fitted weights and sum. A positive margin selects cat. The nine signed contributions sum to the margin before display rounding. Select a cell to inspect its largest term by magnitude.',
    '将 7,200 项特征居中缩放，与拟合权重逐项相乘并求和。结果大于零就选猫。九格在显示舍入前的贡献之和等于总分。点选可查看格内绝对值最大的一项。')];
  const labels=[
    [t('Camera','相机')+' · '+t(...days[day]),camera[day]],...extract,vote,...extract,
    [t('Add mirror','镜像相加'),t('The second pass sees the horizontal reflection. Add features at matching descriptor indices. A left cell therefore combines information from both sides of the original photo. The fitted ridge penalty also changed from 10,000 to 3,000.',
      '第二次输入左右镜像。将两次相同索引的特征相加，所以左格包含了原图左右两侧的信息。拟合时岭回归惩罚也从 10,000 降至 3,000。')],vote
  ];
  return lines(day).map(([file],i)=>[i+1,(i?file.slice(0,3)+' · ':'')+labels[i][0],labels[i][1],file]);
}
