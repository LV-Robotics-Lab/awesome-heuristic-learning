import {rows} from './catalog.js';

export function steps(t){
  const labels=[
    [t('Open the crop','读取公式截图'),t('Pillow applies EXIF orientation, composites transparent pixels over white and converts to grayscale. The trace records the image as the file closes.','Pillow 按 EXIF 方向旋转，在白底上合成透明像素并转灰度。轨迹在关闭文件时记录图像。')],
    [t('Separate ink','提取笔画'),t('The border sets the polarity. A dark background is inverted before the recognizer crops the ink and thresholds it by contrast.','边缘的灰度决定是否反色。接着裁切笔画附近的图像，按对比度分出前景。')],
    [t('Uneven background','不均匀背景'),t('For a noisy background the alternative branch compares each pixel with its local Gaussian average. This line runs only for suitable crops.','背景噪声较强时才会执行此分支。每个像素与邻域高斯平均值比较。')],
    [t('Find components','查找连通域'),t('OpenCV returns a rectangle and area per connected patch of ink. One equals sign initially occupies two boxes. The observer reads stats immediately after this call.','OpenCV 返回每个连通区域的矩形框和面积。等号起初有两个框。观察程序在调用后立即读取 stats。')],
    [t('Describe a glyph','提取字形特征'),t('The crop becomes a 28 × 28 tile. Eight directional responses in 7 × 7 cells provide 392 values. An 11 × 11 ink map adds 121. The panels show these two parts of the returned vector.','字形归一到 28 × 28。7 × 7 个小格的八方向边缘响应给出 392 个值，11 × 11 的笔画密度再给出 121 个。左侧展示返回向量的两部分。')],
    [t('Rank symbols','符号打分'),t('Each vector is compared with 4,849 prototypes. The result combines the best match per class, fitted kernel and linear scores, priors and shape penalties. These are ranking scores. The three choices shown here belong to the first row in this batch.','每个向量与 4,849 个原型比较。每类的最佳匹配、拟合的核与线性打分、先验和形状惩罚共同决定排序。此处展示当前批次第一行的前三名。')],
    [t('Group the marks','合并与拆分'),t('The segmenter joins detached pieces, checks for touching characters and gives fraction bars and radicals a structural role. Select a box to inspect its local scores before layout parsing.','分割器拼合断开的笔画，检查粘连字形，并标出分数线和根号。点选方框可查看版面解析前的局部候选分数。')],
    [t('Read a region','解析区域'),t('The parser calls itself for roots, fractions, scripts and matrix cells. Orange boxes follow the atoms in each returning call. Its tokens still have spaces.','解析器递归处理根号、分式、上下标与矩阵单元。橙框标记本次返回的区域所含符号，此时词元之间保留空格。')],
    [t('Multiple rows','多行排版'),t('When row splitting succeeds the parser formats each row inside an array.','若识别出多行，解析器将各行放入数组环境。')],
    [t('Depth limit','递归上限'),t('Beyond twelve nested levels this branch returns the symbols directly.','嵌套超过十二层时，解析器直接返回符号。')],
    [t('Return LaTeX','输出 LaTeX'),t('The compact option removes spaces around scripts, braces and delimiters. Copy returns the exact string from LaTeXOCR.read.','紧凑模式删除上下标、大括号和定界符旁多余的空格。复制得到的是 LaTeXOCR.read 的原始返回字符串。')]
  ];
  return rows.map(([module],i)=>[i+1,...labels[i],module+'.py']);
}
