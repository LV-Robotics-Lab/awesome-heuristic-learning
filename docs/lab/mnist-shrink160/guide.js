export function program(t){
  const stroke='stroke.hpp';
  return {size:'5,576 B',file:'digit.hpp',lines:[
    [17,t('Read one digit','读入数字'),t('The original WebAssembly entry takes 784 grayscale bytes from its input buffer. Test labels stay outside the detector.','原版 Wasm 从输入区读取 784 个灰度字节。测试标签留在分类器外。'),'demo/inference.cpp'],
    [7,t('Use the frozen model','选定模型'),t('The validation choice uses six rows, four columns and 160 pair products. This page runs the integer predictor. The separate CNN in the same binary stays idle.','验证集选定的模型使用六行四列区域和 160 个乘积。本页调用整数分类器，同一二进制内的 CNN 保持闲置。'),'primary.hpp'],
    [71,t('Locate packed values','定位打包参数'),t('Ten 32-bit integers hold nine biases and a scale. Then come 3,168 signed weights, 320 indices and a 2,048-byte lookup table. Open Weights to read them all.','十个 32 位整数包含九个偏置和一个倍率。之后依次是 3,168 个有符号权重、320 个索引和 2,048 字节查表值。点“参数”查看完整内容。')],
    [74,t('Measure the strokes','测量笔画'),t('Eight direction bins for each of 24 overlapping regions give 192 features. Each spoke shows the direction of rising brightness across an edge.','24 个重叠区域各有 8 个方向，共 192 个特征。辐条表示跨越边缘时亮度增加的方向。')],
    [55,t('Build histograms','统计方向'),t('The third template argument is false. The original grayscale pixels are used without a slant correction.','第三个模板参数是 false。直接读取原始灰度像素，不做倾斜校正。')],
    [132,t('Vote for edge directions','方向投票'),t('At each site two differences across a four-pixel window split the edge response among eight compass directions. One stop shows ten sites in a row.','每处比较四像素窗口内的横向和纵向差分，向八个方向分票。每次显示一行十个测量点。'),stroke],
    [136,t('Pool across columns','横向汇聚'),t('Each horizontal window adds four neighbors with weights 1, 3, 3, 1. A row now holds four groups of votes.','相邻四处按 1、3、3、1 加权求和，每行得到四组方向票。'),stroke],
    [141,t('Pool across rows','纵向汇聚'),t('Repeat the same weighted sum vertically. The result has six rows, four columns and eight directions.','沿纵向再次按相同权重求和，得到六行、四列、八方向的统计量。'),stroke],
    [60,t('Normalize each region','区域归一化'),t('Divide by the local total plus 4,096 with fixed-point arithmetic, then use the square-root table. Each output lies between 0 and 127.','用定点运算除以局部总量加 4,096，再查平方根表。每个输出介于 0 和 127 之间。')],
    [75,t('Multiply selected pairs','计算特征乘积'),t('Each tile is a measured product of two indexed responses. Select one to see its two regions and directions on the digit. Brighter tiles have larger products.','每格为一对指定特征的实测乘积。点选可在数字上查看对应区域与方向，越亮代表乘积越大。')],
    [81,t('Store the digit score','保存类别分数'),t('For each of 0–8 the program adds its bias, scaled weighted edge features and weighted pair products. Digit 9 is the reference, with score zero. The bars show signed integer scores.','0 至 8 各自的分数为偏置、按倍率缩放的加权边缘特征与加权乘积之和。数字 9 是零分基准。条形图表示带符号整数分数。')],
    [84,t('Choose the largest score','选择最高分'),t('Digit 9 wins if all other scores are negative. Equal scores favor the smaller digit. Test labels are used only to check the answer.','当其余分数均为负时，数字 9 胜出。同分时较小数字优先，测试标签只用于核对答案。')]
  ]};
}
export function value(t,e){
  if(e.pos===17)return '28 × 28';
  if(e.pos===7)return '6 × 4 · 160';
  if(e.pos===71)return '3,528 + 2,048 B';
  if(e.pos===74)return '192';
  if(e.pos===55)return 'Tilt = 0';
  if(e.pos===60)return '#'+e.i+' · '+e.data.join(' ');
  if(e.pos===75)return '#'+e.i+'–'+(e.i+15)+' · max '+Math.max(...e.data);
  if(e.pos===81)return e.i+' → '+e.score.toLocaleString('en-US');
  if(e.last)return String(e.result);
  return t('Row ','行 ')+(e.i+1)+' · max '+Math.max(...e.data);
}

export function weights(d,t,params){
  const {bias,weight,index,root}=params;
  d.querySelector('pre').textContent=[
    t('Biases','偏置')+'\n'+bias.slice(0,9).join('   '),
    t('Scale','倍率')+'  '+bias[9],
    ...Array.from({length:9},(_,i)=>t('Weights for digit ','类别权重 ')+i+'\n'+weight.slice(i*352,(i+1)*352).join(' ')),
    t('Pair indices','配对索引')+'\n'+Array.from({length:160},(_,i)=>'#'+i+' ['+index.slice(i*2,i*2+2).join(', ')+']').join('   '),
    t('Square-root table','平方根表')+'\n'+root.join(' ')
  ].join('\n\n');
  d.showModal();
}
