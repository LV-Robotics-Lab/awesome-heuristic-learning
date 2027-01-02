const defs=[
  ['center.py',8,'shifted = move(original, dy, dx)'],
  ['147.py',3,'raw147 = classify147(shifted)'],
  ['154.py',3,'raw154 = classify154(shifted)'],
  ['center.py',10],['center.py',11],['center.py',12],['center.py',13],
  ['147.py',3,'fixed147 = classify147(centered)'],
  ['154.py',3,'fixed154 = classify154(centered)']
];
export function guide(t){
  const info=[
    [t('Move two pixels','偏移两个像素'),t('A positive row offset moves ink down. A positive column offset moves it right. The program pads with zeros. Ink that crosses the edge disappears.','行偏移为正时向下移，列偏移为正时向右移。空出来的像素补零，越过边界的笔画会丢失。')],
    [t('147 B · shifted','147 B · 偏移图'),t('The first program measures changes in intensity, applies an inverse Fourier transform and keeps 54 numbers. A byte string generates ten rows of signed integer weights. The smallest score wins.','第一个程序计算灰度的变化并做傅里叶逆变换，保留 54 个数。用字节串生成 10 行有符号整数权重，分数最小的数字胜出。')],
    [t('154 B · shifted','154 B · 偏移图'),t('The second program uses 57 features and a different key. Both classifiers see exactly the same pixels. Their original byte strings are under Original.','第二个程序使用 57 个特征和另一串密钥。两个程序读取同一张偏移图。原始代码中可以查看完整字节串。')],
    [t('Weigh the ink','墨迹总量'),t('z contains the received image. w is the sum of all 784 intensities. A brighter pixel has more influence on the center. Blank images cannot be centered.','z 是收到的偏移图。w 是 784 个像素的灰度之和，像素越亮对中心影响越大。空白图无法计算质心。')],
    [t('Vertical correction','纵向修正'),t('Sum each row, weight it by its row index, and divide by the total ink. Round the distance to row 14 to the nearest integer. Halfway cases round to even.','把各行灰度之和乘以行号，累加后除以总灰度。到第 14 行的距离取最近整数，恰好居中时取偶数。')],
    [t('Horizontal correction','横向修正'),t('Use the column sums to find the horizontal center of mass. The repair knows neither the original offset nor the label. Coordinates start at zero.','列灰度之和决定横向质心。校正程序只读取收到的像素，不知道原偏移量和真实标签。坐标从零开始。')],
    [t('Recenter','居中'),t('The same move function translates the received image by the two estimates. Its target is pixel (14, 14). Cropped pixels stay lost and rounding can leave a small residual.','同一个 move 函数把偏移图按估算量移动，目标为像素 (14, 14)。裁掉的笔画无法恢复，取整也可能留下小偏差。')],
    [t('147 B · centered','147 B · 居中图'),t('Run the unchanged 147-byte classifier again. Open the model button to compare the ten scores before and after the repair. The added preprocessing is outside the byte count.','用原来的 147 字节程序再次识别。点按模型按钮，对比居中前后十个数字的得分。居中预处理单独计量。')],
    [t('154 B · centered','154 B · 居中图'),t('Repeat with the 154-byte program. A test digit earns one point only if every direction is correct. Drawings have no reference label.','同样用 154 字节程序再识别。测试数字只有上、下、左、右四个方向都认对才计一分。手绘输入没有参考标签。')]
  ];
  return {size:'147 / 154 B',file:'center.py',lines:info.map(([title,note],j)=>[j+1,title,note,defs[j][0]])};
}
export const sourceLine=pos=>defs[pos-1][1];
export const statement=pos=>defs[pos-1][2];
