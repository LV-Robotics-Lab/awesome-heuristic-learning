import {revision,repository,chairRevision} from './manifest.js';

export const root='https://github.com/'+repository;
export const chair='https://github.com/mbzuai-metaverse/XMem2/tree/'+chairRevision+'/example_videos/chair';
export const license='https://creativecommons.org/licenses/by/4.0/';
export const link=(file,line)=>root+'/blob/'+revision+'/'+file+(line?'#L'+line:'');

// Compact reading guide. Line numbers below map to the two pinned sources.
// Runtime events carry the actually executed location and expression span.
export function program(t,variant){
  const ref=variant==='refine',rows=[];
  const add=(kind,core,extra,statement,en,zh,english,chinese)=>{
    rows.push({kind,index:rows.length,source:ref?extra:core,file:variant+'.py',
      statement,title:t(en,zh),note:t(english,chinese)});
  };
  add('seed',14,14,'m, memory = one_hot(labels₀)','First annotation','初始标注',
    'Resize the indexed mask by nearest neighbor. Each object and the background get one channel on a 480 × 270 grid. The tracker remembers their initial areas.',
    '最近邻缩放首帧标注，在 480 × 270 网格上为背景和各个目标建立独立通道，记住初始面积。');
  add('input',15,15,'for image in frames:','Read the frame','读取画面',
    'The reader verifies the RGB pixels and passes an 8-bit BGR array to track. Only the first frame has labels.',
    '核对 RGB 像素后，把 8 位 BGR 数组交给 track。只有第一帧带标注。');
  add('resize',16,17,'  x = resize(image, 480, 270)','Working image','工作图像',
    'Shrink every frame to the same working grid. The preview samples one pixel out of each 3 × 3 block.',
    '将每帧缩放至统一工作网格。预览从每个 3 × 3 小块中取一个像素。');
  add('color',18,19,'  k = color_bins(x, 16)','Color bins','颜色分箱',
    'Assign each channel to one of 16 levels. Together these form a 12-bit key. The preview shows the center color of each bin.',
    '三个颜色通道各量化为 16 档，组成 12 位索引。预览显示每个分箱的中心颜色。');
  add('texture',19,20,'  j = texture_bins(x, gray)','Local texture','局部纹理',
    'Combine local average color with one of eight contrast levels. Brighter pixels in this view have higher contrast around them.',
    '把局部平均色与八档对比度组合。此视图中，像素越亮表示邻域对比度越高。');
  add('grid',20,21,'  Y = resize(gray, 160, 90)','Motion grid','运动网格',
    'Reduce luminance to 160 × 90 for patch comparisons. These are the grayscale values used by the search.',
    '将亮度缩至 160 × 90，供运动匹配使用。画面显示实际参与搜索的灰度值。');
  add('anchor',39,45,'  if first: learn_histograms(k, j)','First-frame memory','首帧记忆',
    'Store color and texture histograms per object. Each pair of plots pools 4,096 bins into 64 groups of 64. Height shows the strongest square-root-scaled bin in each group.',
    '为各个物体保存颜色和纹理直方图。每张小图把 4,096 个分箱分成 64 组，每组 64 项。高度表示组内最大的归一化权重平方根。');
  add('target',22,23,'  else: S, M = area_and_prior(m)','Expected area','预期面积',
    'Use 85% of the last area and 15% of the initial area. The previous soft mask shrinks to the motion grid before sampling.',
    '上帧面积占 85%，初始面积占 15%。先把上帧软掩码缩至运动网格，再按位移采样。');
  add('search',28,29,'    costs, masks = lookup_row(Δy)','121 possible offsets','121 种位移',
    'Each stop finishes eleven horizontal shifts at one vertical offset. A 5 × 5 patch cost includes a distance penalty. Brighter means a lower cost among these eleven candidates.',
    '每次停顿完成同一个纵向偏移下的 11 次横移。代价来自 5 × 5 邻域差异和位移惩罚。越亮表示本行 11 个候选中的最小代价越低。');
  add('softmax',29,30,'    B = softmax(−costs)','Match probabilities','匹配概率',
    'Normalize the 121 exponentiated negative costs at each grid point. The preview shows the largest probability at each point.',
    '在每个格点上对 121 个负代价取指数，再归一化。画面显示每处最大的匹配概率。');
  add('affinity',29,30,'    B = spatial_agreement(B)','Neighbor agreement','邻域一致性',
    'A 7 × 7 filter favors offsets with support nearby. Compare peak probabilities before and after the filter.',
    '7 × 7 滤波提高邻近格点共同支持的位移权重。可与上一步的最大概率图比较。');
  add('votes',30,31,'    Z = sampled_masks × B','Mask votes','掩码投票',
    'Weight each displaced mask by its match probability. The colors show these votes summed over 121 offsets for each object.',
    '将各个偏移位置的掩码乘以匹配概率。每种颜色表示该物体在 121 个偏移上的投票之和。');
  add('support',31,32,'    G = offset_support(Z)','Motion by object','物体运动',
    'Compare the votes for each offset across labels after area correction. Each 11 × 11 grid spans lookup offsets in the previous image. The marker identifies the largest entry.',
    '按面积修正权重后，比较各标签对每个位移的支持。每张 11 × 11 图的坐标指向上一帧的采样位置，标记表示最大值。');
  add('consistency',32,33,'    L = agreement(B, G)','Motion consistency','运动一致性',
    'Check whether local matches favor the same offsets as the whole object. This factor later weights color and texture evidence.',
    '比较各个局部匹配与物体整体位移是否一致。稍后用这一因子加权颜色与纹理证据。');
  if(ref)add('pool',0,34,'    K = object_totals(Z)','Whole-object votes','整物体投票',
    'Pool each object’s votes across the image. The grid displays each object relative to its own maximum. Refined uses this extra motion proposal.',
    '对每个物体汇总全图的位移票数。小图按各自最大值缩放，改进版将这一路结果用于运动提议。');
  add('prior',33,35,'    m = transport(previous, Z)','Transport the mask','传递掩码',
    ref?'Mix local matches, object-level motion and the last field in a 70 / 20 / 10 ratio.':'Mix 85% local transport with 15% of the last soft mask.',
    ref?'局部匹配、整物体运动及上一帧软掩码按 70 / 20 / 10 混合。':'局部传递结果占 85%，上帧软掩码占 15%。');
  add('evidence',34,36,'    u = evidence(k, j, m, L, memory)','Appearance evidence','外观证据',
    'Combine the two histograms with motion support, a local neighborhood and recent spatial memory. Each displayed channel is divided by its maximum.',
    '结合两类直方图、运动支持、邻域信息和近期的空间记忆。显示时按各通道最大值缩放。');
  add('balance',35,37,'    u = area_correction(u, S)','Area correction','面积校正',
    'Compare soft area with the expected amount. Clamp the correction and normalize across all labels, including background.',
    '比较软掩码面积和预期值，将修正系数限制在一定范围内，再连同背景一起归一化。');
  add('smooth',36,38,'    m = regularize(u, m)',ref?'Smoothed field':'Posterior',ref?'平滑后的分布':'后验概率',
    'Encourage nearby pixels to agree. Blend the resulting distribution with 15% of the motion prior. The displayed layer retains foreground channels.',
    '让邻近像素的类别趋于一致，混入 15% 的运动先验。可视化保留各前景通道。');
  if(ref)add('align',0,39,'    m = align(m, luminance)','Posterior','后验概率',
    'Use local covariance with luminance to move probability toward image edges. Clip and renormalize the channels.',
    '利用与局部亮度的协方差调整边界处的概率，再裁剪并归一化各通道。');
  add('update',37,40,'    memory = update(memory, m)','Short-term memory','短期记忆',
    'Keep a decaying spatial trace. Update the recent histograms with 20% new evidence while retaining the initial histograms.',
    '空间记忆逐帧衰减。近期直方图以 20% 的权重加入新证据，首帧直方图仍保留。');
  if(ref)add('lift',0,41,'    Q = full_resolution_labels(m)','Provisional edges','初步边界',
    'After interpolation, the strongest channel gives a provisional class. Refined uses the full camera image to adjust these boundaries once more.',
    '插值后先由最大通道给出临时标签。改进版还会借助原尺寸画面的亮度再校正一次边界。');
  add('output',38,44,ref?'    yield refine_edges(Q, image)':'    yield full_resolution_labels(m)','Predicted labels','预测掩码',
    'The tracker yields one indexed label for each input pixel. The colored boundary, area and centroid are measured from that returned array.',
    '跟踪器为原图每个像素输出一个标签。画面中的彩色轮廓、面积和质心都从返回数组计算。');
  add('previous',40,46,'  previous_gray = pad(Y, 8)','Ready for the next frame','准备下一帧',
    'Pad the luminance grid by eight samples at each edge. The next search can look near a border without losing candidates.',
    '灰度网格四周各扩展八个采样点，下一帧搜索靠近边界的位置时仍能检查全部候选。');
  return rows;
}

const compact=n=>n.toLocaleString('en-US',{maximumFractionDigits:1});
const vector=v=>v.map(compact).join(' / ');
export function value(e,t){
  if(e.kind==='output')return vector(e.regions.map(r=>r[0]))+' px';
  if(e.kind==='search')return 'Δy '+e.dy+' · '+e.count+'/121 · '+t('cost ','代价 ')+e.mean.toFixed(2);
  if(e.mass)return 'Σ '+vector(e.mass);
  if(e.dimensions)return e.dimensions.join(' × ');
  if(e.active!=null)return compact(e.active)+t(' active bins',' 个活跃分箱');
  if(e.shift)return 'Δ(x,y) '+e.shift.map(pair=>'('+pair.join(', ')+')').join(' / ');
  if(e.mean!=null)return (e.kind==='grid'?t('Mean ','均值 '):t('Mean peak ','平均峰值 '))+e.mean.toFixed(4);
  if(e.bins)return e.bins.map(compact).join(' + ')+t(' bins',' 个分箱');
  return '';
}
