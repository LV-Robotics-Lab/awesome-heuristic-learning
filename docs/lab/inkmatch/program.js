// Unique original line numbers across the watched routines. Their order in
// the call inspector comes from the execution, including repeated visits.
export function program(t,arm=false){
  const lines=[];
  function at(file,pos,en,zh,english,chinese){lines.push([pos,t(en,zh),t(english,chinese),file])}
  const geom='geometry.py',cpp='match.cpp',model='inkmatch.py',judge='pocket_eval.py';
  at('trials.py',10,'Decode the drawings','解码字形',
    'Decode 20 references and one query as 105 × 105 grey levels. Drawing your own query replaces the last image before encoding.',
    '解码 20 张参考图和 1 张待识别图，每张 105 × 105 像素。自行书写时直接用画布灰度替换待识别图。');
  at(geom,19,'Stroke centre lines','提取笔画骨架',
    'Threshold at 128 and thin the dark ink. The orange marks show the surviving pixels. Pen order is unknown.',
    '以 128 为阈值分出深色笔画，再细化到骨架。橙色表示保留的像素。图中没有落笔顺序。');
  at(geom,25,arm?'Scale · Arm64 powers':'Scale · NumPy',arm?'尺度 · Arm64 幂表':'尺度 · NumPy',
    arm?'Only the two powers here use native float32 lookups. The 832-byte table covers all 104 possible positive spans on this canvas. Each dimension and its product are still computed from the current skeleton. See arm64_power in bridge.py.':
      'Combine width and height with the larger span. Two platforms can round the two powers differently. The optional Arm64 mode changes only these powers and restarts the same query.',
    arm?'仅这两次幂运算查原生 float32 表。832 字节覆盖画布上所有 104 种正跨度，与模型系数分开。尺寸与乘积仍从当前骨架计算。可在 bridge.py 查看 arm64_power。':
      '宽度和高度分别与较长边结合。平台间的幂运算舍入可能不同。选择 Arm64 会只替换这两次幂运算，并用同一张图重新计算。');
  at(geom,27,'Centre and scale','居中与缩放',
    'Blend the centre of the bounding box with the mean of the ink coordinates. Use an axis-dependent scale with a lower bound for narrow strokes.',
    '按比例混合包围盒中心与骨架均值。横纵轴分别缩放，并为细长字形设定最小尺度。');
  at(geom,38,'Choose 88 sites','选取 88 个点',
    'Start far from the centre. Repeatedly choose the point farthest from its closest sampled neighbour. If fewer than 88 sites exist, NumPy cycles through them.',
    '从远离中心的位置出发，每次选择离已有点集最远的骨架点。若不足 88 个，则循环取用。');
  at(geom,55,'Describe nearby strokes','周围笔画方向',
    'A soft histogram records the surrounding ink in 12 directions. The first radius estimates a tangent. Three further radii describe the local shape. The trace shows site 1.',
    '按 12 个方向累加附近笔画的权重。第一个半径估计切向，其余三个描述不同尺度的形状。这里显示第 1 个采样点。');
  at(geom,102,'Encode the query','编码待识别图',
    'Each site stores 78 floating-point values, including coordinates, angular descriptors and ten global measurements. The latter count endpoints, junctions, components and holes.',
    '每个采样点存储 78 个浮点数，包括坐标、方向描述及十项全局统计。统计中有端点、分岔、连通分量和孔洞。');
  at('trials.py',40,'Encode 20 references','编码 20 张参考图',
    'Each candidate has just one example. Apply the same geometry calculation independently to every image.',
    '每个类别只有一张参考图。对每张图分别使用相同的几何编码。');
  at(model,33,'Call the matcher','调用几何匹配',
    'Pass contiguous float32 arrays to the original single-worker batch routine compiled to WebAssembly. Calibration compares 20 × 20 references. Query comparisons enter one at a time.',
    '通过连续的 float32 数组调用编译成 WebAssembly 的原始单线程程序。先计算 20 × 20 个参考图配对，再逐个比较待识别图。');
  at(cpp,213,'Compare global shape','整体形状差异',
    'Subtract ten shape measurements and keep absolute differences. A missing hole or an extra endpoint can influence the score even when the strokes line up.',
    '对十项整体统计分别取差的绝对值。即使笔画对齐，孔洞缺失或多出端点也会影响代价。');
  at(cpp,255,'Fixed-point comparisons','固定点集比较',
    'Eight cost matrices compare all 88 × 88 site pairs before any deformation. Each contributes three residual summaries from nearest costs in both directions.',
    '形变前，八种代价矩阵分别比较 88 × 88 个点对。每种根据正反两个方向的最小代价给出三个残差统计量。');
  at(cpp,92,'Measure the nearest matches','最近匹配残差',
    'At passes 0, 2 and 4, the matcher measures the current displacement field. Pocket uses the larger directional mean at pass 4 in the first variant.',
    '第 0、2、4 次测量当前位移场的匹配代价。Pocket 取第一种方案在第 4 次测量中两个方向均值较大的一个。');
  at(cpp,96,'Smooth the displacements','平滑局部位移',
    'Every site votes for a match. Neighbouring sites blend their offsets. Both directions are shown after the two smooth calls. The last update does not feed another measurement.',
    '每个采样点投票选匹配，附近的点共同平滑偏移。显示双向平滑后的真实位移。最后一次更新后没有继续测量。');
  at(cpp,258,'Local warp A','局部形变 A',
    'The first smoothing pass uses nearby shape and position. Its nine outputs occupy channels 34–42, indexed from zero.',
    '第一种局部形变结合邻域形状和位置，产生九个值，写入从 0 编号的通道 34 至 42。');
  at(cpp,260,'Local warp B','局部形变 B',
    'Repeat on a second shape cost, including tangent and ink projected on either side. The two fits start independently.',
    '另一种代价加入切向和两侧投影的笔画信息。两次形变分别从初始位置开始。');
  at(cpp,207,'Fit both smooth fields','双向拟合位移场',
    'Soft correspondences vote for offsets. Two regularized ten-term polynomial fits solve for smooth displacements. Dots move by the offsets computed in this call.',
    '按软匹配投票得到偏移，分别求解两个带正则项的十项多项式。图中的点按本次拟合算出的实际位移移动。');
  at(cpp,192,'Residual after fitting','拟合后的残差',
    'Measure after 3 and 6 updates. In the first fit, the final mean residual is channel 56. Lite ranks directly on that value.',
    '更新 3 次与 6 次后测量。第一种拟合的最终平均残差是通道 56，Lite 直接用它排序。');
  at(cpp,263,'Polynomial A','多项式 A',
    'The first polynomial compares the local shape descriptors. These eight terms include the residual and regularization at two checkpoints.',
    '第一种拟合比较局部形状描述。八项输出包括两次测量的残差和正则项。');
  at(cpp,265,'Polynomial B','多项式 B',
    'The second fit uses tangent differences. Its outputs close the 68-channel comparison.',
    '第二种拟合使用切向差异。它的输出补齐 68 个比较通道。');
  at(cpp,278,'Finish one pair','完成一个点集配对',
    'The C++ worker has returned the complete vector for this candidate. Select any thumbnail to inspect its actual transformation.',
    'C++ 线程已经算出这个候选的完整向量。选择任意缩略图即可检查该候选的实际形变。');
  at(model,37,'Return the raw channels','返回原始通道',
    'Check that all 68 measurements for each pair are finite. Gallery calibration and each query comparison use the same entry point.',
    '检查每个配对的 68 项测量是否全为有限数值。参考图之间的比较与待识别图的比较使用相同入口。');
  at(model,44,'Transform costs','变换代价',
    'Apply logarithms to compress the range. The 58 alignment channels come first, followed by ten global differences.',
    '取对数压缩动态范围。先排 58 项匹配数据，再排十项整体差异。');
  at(model,53,'Reference context','参考图基线',
    'Exclude each self-match and average against the other 19 examples. This term depends only on the reference set.',
    '排除参考图与自己的匹配，取它与其余 19 张图比较的平均值。这部分只使用参考集。');
  at(model,58,'Build 136 features','拼接 136 项特征',
    'Join each candidate’s 68 query measurements to its 68 reference averages. No other query enters this calculation.',
    '把当前图对候选的 68 项测量与候选的 68 项基线拼接。其他待识别图不参与。');
  at('fit_pocket.py',17,'Select 8 + 8','选出 8 + 8 项',
    'Keep the polynomial and local-warp residuals, plus six global differences. Select the same eight for context.',
    '保留多项式残差、局部形变残差和六项整体差异。基线也选相同的八项。');
  at('pocket.py',20,'Split eight bytes','拆开八个字节',
    'Read the upper four bits first, then the lower four bits, from each byte of pocket.i4. Eight bytes cover only the fitted metric.',
    '从 pocket.i4 的每个字节先取高四位，再取低四位。八字节只计算拟合所得的系数。');
  at('pocket.py',21,'Read signed integers','恢复有符号整数',
    'Subtract sixteen from each four-bit code of eight or higher. The first eight signed weights act on the pair. The last eight weight its reference context.',
    '每个四位数若大于等于 8，就减去 16。前八个有符号系数对应当前配对，后八个对应基线。');
  at(judge,76,'Pocket · 8 B','Pocket · 8 字节',
    'Take the dot product with the 16 signed coefficients. Smaller costs rank higher. Negative scores are valid.',
    '用 16 个有符号系数做点积。代价越小，排名越高。负值有效。');
  at(model,62,'Read the full metric','读取完整系数',
    'Full reads 136 little-endian float32 values from metric.f32 and converts them to double precision.',
    'Full 从 metric.f32 读取 136 个小端 float32 值并提升至双精度。');
  at(model,67,'Full dot product','完整点积',
    'Use all 136 pair and context features for each reference. Open Weights for the terms of the selected candidate.',
    '每个候选使用全部 136 项配对与基线特征。打开“系数”查看所选候选的逐项数值。');
  at(judge,77,'Full · 544 B','Full · 544 字节',
    'Collect all 20 Full scores on this query. Comparing the rank across methods is meaningful. Their score scales differ.',
    '收集这张图的 20 个 Full 代价。不同方法可以比较排名，但分数尺度不同。');
  at(judge,78,'Lite · no weights','Lite · 无拟合系数',
    'Use the mean polynomial residual in channel 56. This is the published evaluation path. The repository also includes a separate portable implementation.',
    '直接使用通道 56 中的多项式平均残差。这里采用作者正式评测的路径，仓库另有独立便携实现。');
  at(judge,119,'Choose the minimum','选择最小代价',
    'Choose the minimum independently for each recognizer. In a tie NumPy returns the first. The labels on screen start at 1.',
    '三种方法独立选取最小值。并列时 NumPy 取第一个。画面中的候选从 1 编号。');
  at(judge,127,'Pocket margin','Pocket 分差',
    'Subtract the best cost from the second best. This gap has no probability calibration.',
    '用第二低的代价减去最低代价。差值没有经过概率标定。');
  at(judge,128,'Pocket threshold','Pocket 阈值',
    'Pocket keeps gaps of 2 or more. A smaller gap requests review and leaves the prediction in place. Only the display checks the answer key.',
    'Pocket 对分差不小于 2 的结果直接保留。更小的分差触发复核提示，预测仍然有效。答案只用于呈现结果。');
  return {lines,file:'pocket_eval.py',size:'8 B · 544 B'};
}
