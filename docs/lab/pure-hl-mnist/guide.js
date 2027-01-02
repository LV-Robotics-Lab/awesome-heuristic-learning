export const repo='DonaldShawnShang/pure-hl-mnist',sha='d2900e36114ac68353727f4de9f14f15fdb48911';
export const files={
  300:['weng_ultracompact_300b_snippet.py','81a033096a98ec27934db11f6299c13a19dc76dfd10b35960db37b6ff2e8d0d0'],
  577:['weng_compact_580b_snippet.py','82a51955b5138a226cc60425a446dc8fecc264eca1e2342231e73649c965fac3'],
  999:['weng_full_fogfixed_snippet.py','67ed087d1ffd5b48e445b09c21695b859b2dca303a98b5711d851fecc08656e5']
};
export const source=size=>'https://github.com/'+repo+'/blob/'+sha+'/'+files[size][0];
export function guide(t,size){
  const entry=(en,zh,a,b)=>[t(en,zh),t(a,b)];
  const all={
    pixels:entry('Input','输入','The program receives one 28 × 28 float32 image with values from 0 to 1. The test label stays outside Python.','程序收到一张 28 × 28 的 float32 灰度图，像素值在 0 到 1 之间。测试标签不会传入 Python。'),
    mean:entry('Remove the mean','减均值','Subtract the mean brightness so that an additive change to the background cancels out.','每个像素减去平均亮度，抵消整幅图统一增加的背景亮度。'),
    center:entry('Wrap the center','循环平移','Move the mean position of positive pixels to the edge, first vertically, then horizontally. The stroke wraps around.','先沿行、再沿列将正像素的平均位置移至边界，出界部分从另一侧卷回。'),
    smooth:entry('Add neighbors','相邻求和','Sum adjacent rows or columns with wraparound. The second shift uses the first smoothed image.','将相邻行或列循环相加。第二次平移使用第一次平滑后的图像。'),
    gradient:entry('Two gradients','两个方向的梯度','The left tile shows change along rows. The right shows change along columns. Mint marks positive values, orange negative.','左图显示沿行的变化，右图显示沿列的变化。薄荷绿为正，橙色为负。'),
    second:entry('Differentiate again','再次求导','Differentiate the stack of gradients along all three axes, then weight the six maps by the centered ink.','沿梯度堆叠后的三个轴求导，将六张导数图乘以已减均值的笔迹。'),
    fft:entry('Inverse FFT','逆傅里叶变换','NumPy treats the last axis as half a spectrum. Each of the six output maps has 28 rows and 54 columns.','NumPy 将末轴视为半谱，因此六幅变换结果各有 28 行、54 列。'),
    shifts:entry('Nine offsets','九种平移','Roll the image to nine neighboring positions. A pixel that leaves an edge reappears on the other side.','对图像作九次循环平移，越界像素从另一侧卷回。'),
    ordered:entry('Order pixels','像素排序','Sort the nine values at each coordinate. Tiles run from the minimum to the maximum.','将每个坐标的九个数从小到大排序，依次展示最小值到最大值。'),
    trim:entry('Middle five','中间五项','At each pixel, drop the two highest and two lowest readings, then sum what remains.','每个位置舍弃最高和最低的各两个值，余下五项相加。'),
    mask:entry('Bright ink','提取亮点','Use pixels above the mean plus one standard deviation to estimate the center and slant.','取比均值高一个标准差以上的像素，估计中心和倾斜。'),
    clip:entry('Bound outliers','抑制异常像素','Clamp each original pixel between the third and seventh readings of its local neighborhood.','将原始像素限制在局部九个像素中第三小与第七小之间。'),
    blur:entry('Sum three neighbors','三点求和','Sum each pixel with the two surrounding pixels on one axis. Repeat along the other axis.','将每个像素与同一轴上的前后两项相加，再沿另一轴执行一次。'),
    mass:entry('Stroke mass','笔迹权重','After removing the minimum brightness, keep intensities above one third of the peak.','减去最低亮度后，保留超过峰值三分之一的部分作为笔迹权重。'),
    coords:entry('Center the grid','网格居中','Each pixel now has a vertical and horizontal distance from the estimated center.','将坐标改写为相对笔迹中心的竖直距离和水平距离。'),
    skew:entry('Correct slant','校正倾斜','Subtract the horizontal shift associated with row position. Scale both coordinates by the vertical spread.','减掉随行位置产生的水平偏移，再按竖直分布的宽度缩放两个坐标。'),
    pools:entry('Pooling windows','区域权重','The upper row shows soft horizontal bands and the lower row shows vertical bands. Their products weight each cell.','上排是各横带的软权重，下排是各竖带的软权重，二者相乘得到每个格子的权重。'),
    channels:entry('Six directions','六个方向','Read row gradients in both directions, then column gradients, then two diagonals. Keep positive responses only.','依次读取正反两个方向的行梯度、列梯度和两条对角线，仅保留正响应。'),
    bins:entry('Pool each direction','分区汇总','For each direction, sum the edge responses weighted by each pooling window.','对每个方向，按窗口权重把边缘响应加到相应的格子。'),
    features:size===300?entry('25 samples','25 个采样值','Transpose the four axes, select a 3 × 3 × 3 block and read its first 25 entries.','将四轴倒序，选出 3 × 3 × 3 的区块，再读取前 25 项。'):
      entry('Feature vector','特征向量','Take the square root of every cell and flatten the six grids. Each row shown is one direction.','对每个格子开方，把六张网格按顺序展平。图中每行对应一个方向。'),
    bytes:entry('Packed weights','打包权重','These bytes came from the original Python literal. Open Weights to read every byte. The size above includes these bytes.','字节提取自原始 Python 常量。点「权重」查看每个字节，程序标注的大小已包含这部分。'),
    base5:entry('Unpack in base 5','五进制解码','One little-endian 32-bit word per feature encodes ten coefficients. Subtract two from each base-five digit for weights from −2 to 2.','每项特征对应一个小端 32 位数，取出十个五进制数位，各减 2 得到 −2 至 2 的系数。'),
    base7:entry('Unpack in base 7','七进制解码','Subtract 35 per byte, then divide by seven. Quotients fill the first five rows, remainders fill the rest. Subtract three.','每个字节减 35 后除以 7，商占前五行，余数占后五行，再统一减 3。'),
    costs:entry('Ten costs','十个代价','Multiply each row of weights by the feature vector. Lower values are better. These values are signed and unnormalized.','每行权重与特征向量作内积。数值越小越好，结果可正可负，未经归一化。'),
    answer:entry('Prediction','预测','Choose the row with the smallest cost. Only now does the display check the held-out label.','代价最小的行号就是预测数字。显示结果时才与测试标签比较。')
  };
  const unique={
    300:['mean','center','smooth','gradient','second','fft'],
    577:['shifts','ordered','trim','mask','coords','skew','pools','gradient','channels','bins'],
    999:['shifts','ordered','clip','blur','mass','coords','skew','pools','gradient','channels','bins']
  };
  return Object.fromEntries(['pixels',...unique[size],'features','bytes',size===999?'base7':'base5','costs','answer'].map(k=>[k,all[k]]));
}
