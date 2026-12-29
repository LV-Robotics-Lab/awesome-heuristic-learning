export function describe(model,t){
  const {key}=model,tri=key==='py17',pair=key==='cooccur',prefix=key==='prefix1704';
  const lines=[
    'rgb = image.reshape(3, 32, 32)',
    `weights = read(${model.weights.length})`,
    tri?'x = pad(rgb, 448)':'tiles = mirrored_windows(rgb)',
    tri||prefix?'scores = zeros(100)':'scores = weights[:100].copy()',
    `for i in range(${model.terms.length}):`,
    prefix?'    mask, refs, u, v = record(weights, i)':'    refs, u, v, mask = rule(weights, i)',
    tri?'    z = compare_strips(x, refs)':pair?'    z = cooccurrence(tiles, refs)':'    z = contrast(tiles, refs)',
    '    vote = clip(4 * (z - u) // v, -12, 12)',
    '    scores[mask] += vote',
    'label = argmax(scores)'
  ];
  const note=t('The source view shows the upstream predictor. Open Parameters on the left for the exact learned bytes.','原始代码页给出作者的预测程序。左侧“参数”可查看实际用到的学习结果。');
  const variant=prefix?t('The x86 interpreter takes 684 bytes. It reads 53 complete rules and ignores the final 13 bytes. The browser runs the same integer operations in JavaScript. ','x86 解释器占 684 字节。它读完 53 条完整规则，忽略末尾不完整的 13 字节。浏览器用 JavaScript 执行同样的整数运算。'):
    ['py42','wasm42'].includes(key)?t('The Python and Wasm versions share 898 bytes of learned parameters. They agree on every test photo. ','Python 和 Wasm 两版共用 898 字节参数，在全部测试图片上给出相同预测。'):'';
  const guide={
    title:t('How do tiny rules recognize a photo?','几条小规则怎样认出照片？'),
    summary:t('The input is a color photo. Each rule measures a visual difference and votes for a learned group of classes. The class with the highest total wins. Scores can be negative and are not probabilities. ',
      '输入是一张彩色照片。每条规则测量一个视觉差异，给训练时选定的一组类别投票。最终选总分最高的一类。分数有正有负，没有概率含义。')+variant+note,
    notes:[
      t('Each image contains 1,024 red values, then 1,024 green and 1,024 blue. Labels are kept separate and appear only for comparison.','输入的 3,072 个字节依次是红、绿、蓝三个平面。真实标签只用于核对，不参与计算。'),
      t('These are learned data. The training program selects comparisons and classes using labeled examples. The byte count at the top includes the released prediction program as well.','这些字节是学习得到的数据，训练程序利用带标签的样本选出比较方式与目标类别。上方标出的大小还包含作者发布的推理程序。'),
      tri?t('Append zeros so that the last comparison can extend past the final pixel. A strip holds 448 successive channel values.','末尾补零，让最后一次比较可以超出图片边界。每段连续读取 448 个通道值。'):
        t('Convert each intensity into up to eight set bits. Mirror every row at its edge. Eight anchor points give 256 ways to read colors, constants and small spatial shifts.','每个亮度值转成最多八个 1。按行镜像补边，从八个锚点得到 256 种读法，包括颜色平面、常量和局部偏移。'),
      tri||prefix?t('All classes begin tied at zero.','所有类别从零分开始。'):t('The first 100 bytes give each class its own initial score. Later rules can change this ranking.','前 100 字节分别给出每个类别的初始分，后续投票可以改变排名。'),
      prefix?t('53 × 19 = 1,007 bytes. The file has 1,020 parameter bytes. The last 13 cannot form a vote without another six bytes.','53 × 19 = 1,007 字节。参数文件有 1,020 字节，最后 13 字节还缺 6 字节才能组成一票。'):
      t('The slider selects how many rules have contributed. A partial leader can change on the last vote.','滑块选择累计多少条规则。中途的第一名还可能在最后一票改变。'),
      tri?t('A 149-bit record identifies three byte offsets, a threshold u, a scale v and a 100-bit class mask.','每条 149 位记录包括三个字节偏移、阈值 u、尺度 v 和 100 位类别掩码。'):
      prefix?t('Read a 13-byte class mask in little-endian order, then four tile IDs, the threshold u and the divisor v.','先按小端序读 13 字节类别掩码，再读四个区域编号、阈值 u 和除数 v。'):
      pair?t('Two indices point into a table of local comparisons. The upper bits of u and v choose views of those comparisons. The low six bits set the threshold and scale.','两个编号指向局部比较表。u 和 v 的高位选择读法，低六位给出阈值与尺度。'):
      t('A 19-byte record holds four tile IDs, a threshold u, a scale v and a 13-byte class mask. Set bits name all classes that receive this vote.','19 字节记录含四个区域编号、阈值 u、尺度 v 和 13 字节类别掩码。每个置位的类别都收到这一票。'),
      tri?t('Compare two absolute differences using a common middle strip. Divide by the outer difference plus 500 to keep small contrasts stable.','以中间段为参照，比较两组绝对差。用外侧两段的差加 500 归一化，让微小差异保持稳定。'):
      pair?t('Measure where two differences occur together, subtract opposing evidence and correct for their average strength.','统计两组差异在相同位置出现的程度，扣除相反证据并校正平均强度。'):
      t('XOR two pairs of tiles. Subtract their bit counts, then divide by 64 plus the number of bits where the contrasts disagree. Scale by 32 and shift by 32.','对两对区域分别异或，比较置位数。分母是两组差异不一致的位数加 64。最后乘 32，向下取整再加 32。'),
      t('The threshold sets the sign of the contribution. A larger scale softens the effect. A single rule cannot add or subtract more than 12 points.','阈值决定投票正负，尺度越大作用越温和。每条最多加减 12 分。'),
      t('Add the same signed vote to every class in the mask. Other scores stay fixed.','把同一个有符号票值加到掩码选中的每个类别上，其他类别的分数保持不变。'),
      t('The highest score determines the fine class. A tie goes to the smaller class index. The displayed running leader uses the same convention.','得分最高者是最终类别。并列时选编号小的类别。界面中每一步的领先者也遵守这一规则。')
    ]
  };
  return {lines,guide};
}
