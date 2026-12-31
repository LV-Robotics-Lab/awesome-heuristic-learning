import {project,commit,space} from './pins.js';

export const repo='https://github.com/'+project+'/tree/'+commit;
export const blob='https://github.com/'+project+'/blob/'+commit+'/';
export const report='https://arxiv.org/html/2612.47867v1';
export const originalSpace='https://huggingface.co/spaces/Yesianrohn/ocr-without-neural-nets/tree/'+space;
export const media=[
  ['demo.png','cn','page','Mixed print','中英印刷体'],
  ['page2.png','en','page','Train ticket','英文车票'],
  ['page3.png','cn','page','Bookshop','书店告示'],
  ['crop1.png','en','line','English word','英文单词'],
  ['crop2.png','cn','line','Chinese phrase','中文短语'],
  ['crop3.png','en','line','Product code','商品编号']
];
export const languages=[
  ['cn','Chinese + Latin','中文与英文'],['en','English','英语'],['auto','Auto','自动'],
  ['fr','French','法语'],['de','German','德语'],['es','Spanish','西班牙语'],['it','Italian','意大利语'],
  ['pt','Portuguese','葡萄牙语'],['vi','Vietnamese','越南语'],['ru','Russian','俄语']
];
const labels=[
  ['input', 'ocr',16,'Read the image','输入灰度图',
    'Pillow applies the EXIF orientation and converts the image to grayscale. The reader receives pixels and a language choice.',
    'Pillow 按 EXIF 方向纠正图像并转成灰度。识别程序接收像素与语言选项。'],
  ['otsu','detect',33,'Separate ink','分离笔画',
    'Otsu thresholding separates dark and light pixels. A document must have enough foreground without covering most of the page.',
    '大津阈值法把前景与背景分开。程序再检查前景面积是否符合文档特征。'],
  ['bands','detect',50,'Find row bands','查找行带',
    'The horizontal projection counts ink in each row. Small gaps between occupied rows are joined. The program checks row heights before trusting this layout.',
    '逐行统计墨迹像素，合并相距很近的行带。程序还会检查行高分布，再决定是否采用这种布局。'],
  ['groups','detect',189,'Group strokes','组合笔画',
    'The page test did not yield enough regular lines. Local contrast provides another mask. The sweep groups connected components by height and baseline.',
    '页面投影没有得到足够规整的行，程序改用局部对比度提取前景，再按高度和基线组合连通域。'],
  ['regions','ocr',120,'Locate text','定位文字',
    'These are tentative regions in reading order, before padding, rotation checks and recognition.',
    '程序按阅读顺序列出候选区域。随后还会检查倾斜、补边和识别文字。'],
  ['auto','ocr',124,'Test the script','估计文字类型',
    'Auto mode tries the Han model on up to three large regions. It counts high-scoring Han characters before choosing the script.',
    '自动模式试读至多三个较大区域，根据高分汉字的数量选择字库。'],
  ['model','ocr',125,'Choose indexes','选择索引',
    'The Han index covers 6,878 classes, including 6,763 Chinese characters. Other languages use 78 Latin classes and, where requested, selected additional letters.',
    '汉字索引包含 6,878 类，其中有 6,763 个汉字。其余语言使用 78 类拉丁字库，必要时按语言引入扩展字母。'],
  ['rotation','ocr',128,'Check skew','检查倾斜',
    'Projection energy compares small angles. Rotation is applied only if the improvement clears the test in deskew.',
    '程序比较多个小角度的投影能量，达到 deskew 中的改善阈值才旋转。'],
  ['line','ocr',146,'Read a row','读取行区域',
    'This mask is the current row. Its coordinates precede the padding applied to the final box.',
    '下方显示当前行的真实前景。最终输出框还会加上边距。'],
  ['word','ocr',153,'Trim the span','裁紧文字区域',
    'The detector trims empty margins. English can split at word gaps. Chinese uses the complete row.',
    '去掉空白边缘。英文可按词间距切开，中文按整行处理。'],
  ['masks','ocr',90,'Try masks','尝试多种前景',
    'For a supplied crop, the program considers threshold choices, inverted contrast and rotation. Only distinct masks survive.',
    '对裁好的单词或一行文字，程序尝试不同阈值、极性和角度，只保留有区别的前景。'],
  ['cropmodel','ocr',93,'Choose the crop index','选择单行字库',
    'The selected script determines which of the fitted banks are used for the supplied crop.',
    '文字类型决定裁剪识别使用哪些已拟合的字库。'],
  ['parts','read',39,'Split into pieces','拆出笔画片段',
    'Vertical gaps and weak connections propose boundaries. A single character can occupy several adjacent pieces. Ticks below the mask mark these pieces.',
    '竖直空隙和薄弱连接给出初步分界。一个字可以覆盖相邻的多个片段，前景图下的刻度标出片段边界。'],
  ['tile','glyph',19,'Normalize the first span','归一化首个候选',
    'A span is fitted into a square tile while keeping width information. The first span of each decoding pass is shown here.',
    '把一个候选区域放入方格，保留宽度信息。这里显示每次解码的第一个候选。'],
  ['orient','glyph',25,'Measure edge directions','统计边缘方向',
    'After Gaussian smoothing, Sobel derivatives are projected onto eight directions. The grid is 8 × 8 for the Han model and 6 × 6 otherwise.',
    '先做高斯平滑，再用 Sobel 梯度计算八个方向的响应。汉字模型采用 8 × 8 网格，其余采用 6 × 6。'],
  ['density','glyph',26,'Measure ink density','测量笔画密度',
    'A second, finer grid measures how much ink occupies each cell. This complements the directional information.',
    '第二张更细的网格测量各格的墨迹比例，用来补充方向特征。'],
  ['matrix','read',108,'Stack descriptors','合并描述向量',
    'Rows correspond to proposed spans. Each descriptor has 656 values for the Han index or 388 for Latin and extended indexes.',
    '矩阵每行对应一个候选区域。汉字描述向量有 656 维，拉丁和扩展字库各有 388 维。'],
  ['linear','read',72,'Linear scores','线性打分',
    'The descriptor matrix is multiplied by a ridge-regression matrix. The bars show the first span of this batch. Select a class to inspect its fitted coefficient.',
    '描述矩阵乘以岭回归权重。条形图显示本批首个候选区域的分数，选择字符可检查对应的拟合系数。'],
  ['short','read',74,'Shortlist 12 classes','筛出 12 类',
    'For the large alphabet, argpartition selects twelve candidates. The display sorts these candidates by their measured linear score.',
    '大字库先用 argpartition 保留十二类。显示时再按线性分排序。'],
  ['template','read',79,'Compare templates','比对模板',
    'Each retained class has nine font and size templates. The best similarity is adjusted for shape and a clipped linear contribution. Scores can exceed one.',
    '每个入围字符有九个字体和字号模板。程序结合最佳相似度、形状惩罚和截断的线性贡献重新打分。分数可以大于 1。'],
  ['rbf','read',84,'Radial basis scores','径向基打分',
    'For smaller alphabets, all prototypes are used as radial basis functions before the kernel matrix is applied.',
    '对于较小的字库，每个模板都是一个径向基，随后乘以核回归矩阵。'],
  ['adjust','read',93,'Check shape','检查形状',
    'Character width, height, baseline and punctuation adjust the small-bank scores.',
    '按宽高比、高度、基线和标点类别调整小字库的分数。'],
  ['extend','read',117,'Merge alphabets','合并扩展字母',
    'Only the extra characters enabled for this language compete with the base alphabet.',
    '只让当前语言启用的扩展字符参与比较。'],
  ['trial','read',124,'Test a split','尝试一条切分边',
    'The trial adds the best local class score to the current prefix, then subtracts the per-character cost and gap penalty. A change is accepted only when it improves this endpoint.',
    '试算值等于当前前缀分加该区域的最高类别分，再扣除单字成本和间隙惩罚。只有高于当前终点的最佳分才会更新。'],
  ['update','read',126,'Keep a better prefix','更新最佳前缀',
    'The program stores the improved score and predecessor. A later edge can still replace this choice.',
    '程序记录更好的分数及前驱边。后续边仍可能替换这次选择。'],
  ['path','read',131,'Backtrack boundaries','回溯切分路径',
    'Following the saved predecessors from the final piece gives the chosen spans, now in reading order.',
    '从最后一个片段沿前驱回溯，再恢复阅读顺序。下方方框显示选定的字符范围。'],
  ['choose','read',150,'Rank the labels','确定类别',
    'Choose one class per recovered span. Smaller alphabets can first adjust for agreement in font, case and digit patterns.',
    '为回溯得到的每个候选区域选出一个类别。小字库还会先用字体、大小写和数字模式调整排序。'],
  ['labels','read',151,'Decode this pass','本轮解码',
    'The labels now form a string. A later mask or grayscale retry may still change the text.',
    '把选定的类别拼成文字。后续的前景候选或灰度重试仍可能改变结果。'],
  ['retry','ocr',75,'Resample a weak match','重新取样',
    'A weak match triggers a new candidate from the grayscale patch, restricted to the foreground neighborhood.',
    '匹配较弱时，程序在原始灰度图中重新取样，只考虑前景附近的像素。'],
  ['reread','ocr',81,'Read a new mask','重读新前景',
    'This reading competes against the previous transcription under a score and length check.',
    '程序检查分数改善和文字长度，决定是否替换前一结果。'],
  ['refine','ocr',154,'Retain a token','保留词段',
    'The original or revised reading is now available for assembly into a row.',
    '原始或改进后的读数现在可以用于组装整行。'],
  ['candidate','ocr',104,'Compare crop readings','比较候选读数',
    'The crop decoder combines similarity with penalties for punctuation, width and late masks.',
    '裁剪模式比较多个读数，考虑相似度、标点、宽度和候选顺序。'],
  ['kept','ocr',164,'Accept a line','接纳一行',
    'The finished row has passed the page or score check. The box uses input pixel coordinates. Two opposite corners define it, excluding the right and bottom edges.',
    '该行已通过版面或分数检查。输出框用原图像素坐标表示，右边和下边不计入框内。'],
  ['done','ocr',165,'Return the readings','返回读数',
    'Only the accepted rows are returned. Similarity is a ranking signal. It does not measure the probability of a correct transcription.',
    '输出只包含接纳的行。相似度用于排序，不能解释为识别正确的概率。'],
  ['detected','detect',214,'Return boxes','返回区域框',
    'The detector returns unpadded regions. Detection alone does not classify characters.',
    '检测器返回未补边的区域。单独检测时不做字符分类。']
];

export const lineList=t=>labels.map(([tag,module,number,en,zh,a,b],line)=>
  ({tag,module,number,title:t(en,zh),note:t(a,b),line}));
const decimal=x=>Number(x).toFixed(4);
export function describe({tag,data:d},t){
  if(d.size)return d.size.join(' × ')+' · uint8';
  if(tag==='otsu')return d.count+t(' ink pixels',' 个前景像素');
  if(tag==='bands')return d.bands.length+t(' bands',' 条行带');
  if(tag==='groups')return d.count+t(' groups',' 个组件组');
  if(tag==='regions')return d.regions.length+t(' regions',' 个区域')+' · '+(d.page?t('page','版面'):t('scene','场景'));
  if(tag==='auto')return d.han?t('Han','汉字'):t('Latin','拉丁字母');
  if(tag==='model'||tag==='cropmodel')return d.bank+' · '+d.classes+(d.extra?' + '+d.extra:'')+t(' classes',' 类');
  if(tag==='rotation')return d.changed?t('Rotated','已校正'):t('Unchanged','保留原角度');
  if(tag==='line'||tag==='word')return d.box?d.box.join(' · '):d.ink.slice(0,2).join(' × ');
  if(tag==='parts')return d.parts.length+t(' pieces',' 个片段');
  if(tag==='masks')return d.count+t(' distinct masks',' 种前景');
  if(tag==='trial'||tag==='update')return d.i+' → '+d.j+'   '+decimal(d.proposal);
  if(tag==='path')return d.path.length+t(' spans · ',' 个区域 · ')+decimal(d.value);
  if(tag==='kept')return d.row.text+' · '+decimal(d.row.similarity);
  if(d.rows)return d.rows.length+(tag==='done'?t(d.rows.length===1?' line':' lines',' 行'):t(d.rows.length===1?' box':' boxes',' 个框'));
  if(d.text!=null)return d.text+(d.value!=null?' · '+decimal(d.value):'');
  if(d.ranks||d.picks)return (tag==='short'?'12 · ':'')+(d.ranks||d.picks).slice(0,2).map(([c,v])=>c+' '+decimal(v)).join('  ');
  if(d.shape)return d.shape.join(' × ');
  if(d.value!=null)return decimal(d.value);
  return '';
}
