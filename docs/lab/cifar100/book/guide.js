export function program(t){
  const lines=[
    'rgb = read_planes(3, 32, 32)',
    'for ink, p in treatments(rgb):',
    '  for view in views(p):',
    '    for x in patches(view):',
    '      H = project(x, basis[ink])',
    '      G += bf16_dot_rows(H)',
    '    G, M = unit(G), 0',
    '    repeat 7: G, M = refine(G, M)',
    '    v += unit(quarter(G + M))',
    '  facts[ink] = bf16(v)',
    'scores = opening.copy()',
    'for page, q in options(facts):',
    '  scores, leader = tally(page, q)',
    'return leader'
  ];
  const guide={
    title:t('How does a five-bit choice vote?','五位二进制数怎样投票？'),
    summary:t('Jiayi Weng’s classifier gives each class 18,496 choices. Four bits select a measurement and one sets its sign. Open Parameters to see exactly how one choice changes a score. The browser implements the native calculation in WebAssembly and JavaScript. The byte count covers the published x86 executable and learned data.',
      '翁家翌的分类器为每个类别学习 18,496 项选择。低四位选取读数，最高位决定加减。打开“参数”可查看一项选择如何改变分数。浏览器用 WebAssembly 和 JavaScript 实现原生计算，字节数指作者发布的 x86 程序和学习参数。'),
    notes:[
      t('Read the red, green and blue planes in that order. Only these 3,072 bytes enter the model. The gallery keeps the reference label outside the predictor.',
        '按红、绿、蓝的顺序读入三张色彩图。模型仅接收这 3,072 字节，参考标签留在程序外供核对。'),
      t('Start a fresh vector v for each treatment. Use the original colors, stronger color differences, local contrast, then a log-like brightness transform. Each treatment has its own 224 learned filters. Each tile follows the live RGB, H, G and v buffers as they are computed.',
        '四种处理各自从零向量 v 开始，依次为原色、增强色差、局部对比和近似对数亮度。每种处理都有 224 个学到的滤波器。每个方格按实际执行顺序显示 RGB、H、G 和 v。'),
      t('Use angles of 0°, +18° and −18°, each with and without a left-right reflection. Each of the six views starts a new matrix G.',
        '从 0°、+18° 和 −18° 分别观察原图与水平镜像。六个视角各自从新的矩阵 G 开始。'),
      t('Sample widths of 32, 46, 64, 90 and 126 pixels. In each 6 × 6 window read 3 color averages and 13 directional contrasts. Pool neighboring readings, then group 4 × 4 locations into a 256-number patch.',
        '采样宽度依次为 32、46、64、90 和 126 像素。每个 6 × 6 窗口读出三种颜色的均值和 13 种方向对比，局部平均后把 4 × 4 个位置合成 256 维图块。'),
      t('Project a patch onto the filters. Combine its 224 normalized responses, 224 normalized squares and 96 position-sensitive features into a 544-row table H.',
        '把图块投影到滤波器上。把 224 个归一化响应、224 个归一化平方值和 96 个位置相关特征合成 544 行的表 H。'),
      t('G records which responses appear together. Round to bfloat16, multiply each pair of rows and accumulate into a 544 × 544 matrix across all five scales.',
        'G 记录哪些响应共同出现。读数舍入成 bfloat16，每两行取内积，再把五个尺度的结果累加到 544 × 544 矩阵。'),
      t('Normalize the whole matrix with the reciprocal square root estimate from the native program. Clear M, the running sum for this view.',
        '按原程序的平方根倒数近似值归一化整个矩阵，把当前视角的累积矩阵 M 清零。'),
      t('Update M to 1.25 × (M + G) and G to 3G − G Gᵀ, using the previous G in both expressions. Each of the seven updates computes a new row product.',
        '把 M 更新为 1.25 × (M + G)，把 G 更新为 3G − G Gᵀ，两者都使用更新前的 G。七次更新每次都重新计算行内积。'),
      t('Take even-numbered rows and odd-numbered columns, starting at zero. Normalize the 272 × 272 result and add it to this treatment’s vector v.',
        '从零开始编号，取偶数行和奇数列。把 272 × 272 的结果归一化，加进当前处理方式的向量 v。'),
      t('Round the six-view sum to bfloat16. The four maps show signed measurements, with positive in orange and negative in blue. Brightness scales to each table’s largest displayed magnitude. Four groups supply 295,936 numbers in all.',
        '把六个视角之和舍入成 bfloat16。四幅图中橙色为正，蓝色为负，四组合计 295,936 个数。'),
      t('Start from 100 learned integer scores. The test model was trained on 50,000 labeled photographs. It does not need the training images for inference.',
        '从 100 个学到的整数分数开始。测试模型用 50,000 张带标签的照片训练，推理时无需读取训练图像。'),
      t('Each of 289 pages has 64 rows. Mix 16 readings per row with a Walsh–Hadamard transform. Multiply by the page scale, round ties to even and clamp to ±127. Moving the page slider reuses this photo’s measurements.',
        '共 289 页，每页 64 行。每行把 16 个读数作沃尔什–哈达玛变换，乘本页倍率，恰好一半时向偶数舍入，限幅至 ±127。拖动页码时复用此图片已算出的特征。'),
      t('For each of 100 classes, each row picks one of 16 integers and adds or subtracts it. Update the leader after each page. Parameters shows the packed bytes and score for a single row.',
        '100 个类别分别在每一行从 16 个整数中选一个，加上或减去它。每页更新领先类别。“参数”面板显示单行的原始字节和分数。'),
      t('Choose the highest score. A tie goes to the lower class ID. The green label comes from the test set and plays no part in the vote.',
        '取分数最高的一类，同分时选编号较小的类。绿色标签来自测试集，不参与投票。')
    ]
  };
  return {lines,guide};
}
