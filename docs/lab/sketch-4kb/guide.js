import {src,loop,readable,link,repo,sha} from './pins.js';
import {spans} from './trace.js';
const blocks='mix3_4096.js · @ bytes';
const helper='engine.js · @ bytes';
const visible=s=>s.replace(/[\x00-\x09\x0b-\x1f\x7f]/g,k=>'\\x'+k.charCodeAt(0).toString(16).padStart(2,'0'));
const raw=path=>'https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path;

export function sources(files){
  const section=spans.map(([a,b],i)=>files[i<8?src:loop].slice(a,b).trim());
  const result={
    [blocks]:{link:raw(src),text:section.slice(0,8).join('\n')},
    [src]:{link:link(src),text:visible(files[src])},
    [loop]:{link:link(loop),text:files[loop]},
    [helper]:{link:raw(loop),text:files[loop].trimEnd()+'\n\n'+section.slice(8).join('\n')}
  };
  if(files[readable])result[readable]={link:link(readable),text:visible(files[readable])};
  return result;
}

export function program(t,hand){
  const rows=[
    [1,t('Decode figures','解码图形'),
      t('The 4,066 bytes include the learned integers. Each stroke contains six coordinate pairs. N decodes twelve values and one continuation flag. Stops show the figures decoded so far. The @ numbers identify byte offsets in the one-line logic, split here for reading.',
        '4,066 字节包含全部学到的整数。每笔是六对坐标，N 解出十二个值和一个续笔标志。停点只展示已经解码的图形。紧凑版逻辑写在同一行，这里的 @ 表示各段在原文件中的起始字节。')],
    [9,t('Simplify the pen path','精简手绘路径'),
      t('The author’s separate demonstration helper reduces mouse or touch samples using the size of the visible ink. This also runs on strokes accepted in earlier rounds. The benchmark skips this step.',
        '作者另附的演示程序根据可见笔迹大小精简鼠标或触控采样。后续轮次也会处理已接纳的笔画。标准测试不经过这一步。')],
    [2,t('Measure visible ink','测量已画笔迹'),
      t('F receives an ordered list of strokes. Each point carries its distance along its stroke. X and Y sum the visible coordinates. The last point marks the pen. The worker never receives a category or a hidden drawing.',
        'F 接收按顺序排列的笔画，逐点量出沿该笔走过的长度。X 和 Y 累计可见坐标，最后一点是笔尖位置。工作线程收不到类别和被遮住的图。')],
    [3,t('Try both directions','尝试正向与镜像'),
      t('A figure with too few strokes is skipped. For each remaining figure, test both mirror directions and six hypotheses about the last stroke, from complete down to a quarter complete. One stop can cover several figures.',
        '跳过笔画不足的模板。其余每个模板都试正向与镜像，末笔进度从完整到四分之一，共六档。这里每次停下可能已遍历多个图形。')],
    [4,t('Sample each curve','采样曲线'),
      t('The small function p evaluates the chord and four sine bends at each observed arc fraction. The first eligible fit pauses here. I(k) in the call list denotes the per-point function returned by I. Later calls accumulate in the live call list.',
        '短函数 p 根据已画弧长比例，用一条弦和四个正弦项算出对应点。首个可比模板在此暂停。调用列表中的 I(k) 表示由 I 返回的逐点函数。后续调用累计在调用列表中。')],
    [5,t('Keep a better fit','更新最佳匹配'),
      t('C is the fitted scale. A positive scale can replace the leader if its score rises. The variance includes a penalty of 3 per point. Fit divides this score by the spread of the ink. Bars show the negative log of the unexplained fraction. Neither measures category confidence.',
        'C 是拟合比例。仅当比例为正且分数提高时才更新。方差分母包含每点 3 的惩罚项。拟合值用可见点的总离差归一化，条形图显示未解释比例的负对数。两者均与分类置信度无关。')],
    [6,t('Align to pen tip','对齐笔尖'),
      t('I places the proposed curve in drawing coordinates. K and J give the offset needed to continue at the pen. This correction tapers off along the unfinished stroke.',
        'I 把候选曲线放到画布坐标中。K 和 J 是接回笔尖所需的偏移，修正量沿未完成的笔画逐渐归零。')],
    [7,t('Propose the missing strokes','提出补全方案'),
      t('Z is replaced each time a better figure wins. Each new stroke uses twelve points. The pale lines are the actual current proposal and may change before the search ends.',
        '每找到更好的模板，Z 就会更新。每笔有十二个点。浅色线条展示此刻实际生成的候选，搜索过程中还会改变。')],
    [8,t('Return the completion','返回补全'),
      t('The test calls F once and checks its output against the untouched 4,066-byte file. After return, the viewer measures normalized point distance. Lower is better. In the whole-stroke test only the first proposal counts. No recognition network runs here.',
        '标准测试只调用一次 F，并与未插入停点的 4,066 字节原件核对。返回后页面才计算归一化点集距离，越低越好。整笔预测只评第一笔。这里没有运行识别网络。')],
    [10,t('Accept one stroke','接纳一笔'),
      t('The drawing helper keeps the first usable stroke, joins a continuation at the tip and feeds the new ink back to F. Later calls can select a different figure. Their inner loops are grouped.',
        '手绘循环只接纳第一笔可用的输出，如果续在笔尖则合入前一笔，然后把新笔迹交给 F。下一轮可能改选模板。后续轮次的内部循环合并展示。')],
    [11,t('Finish the loop','结束续画'),
      t('The helper stops on an empty continuation or after twenty rounds. The accepted strokes must agree with the original finish function. A personal drawing has no hidden reference and gets no test score.',
        '没有可用的续笔或运行满二十轮时停止，逐笔核对原版 finish 函数的返回值。自由手绘没有隐藏的人类参考图，因此不计测试分数。')]
  ];
  return {size:'4,066 B',file:blocks,lines:rows.filter(([id])=>hand?id!==8:id<=8)
    .map(([id,title,note])=>[id,title+' · @'+spans[id-1][0],note,id<9?blocks:helper])};
}
export const fmt=n=>String(+n.toFixed(2));
export function watch(e,t){
  const p=e.best;
  switch(e.kind){
    case 'unpack':return 'G '+e.decoded+' · '+t('strokes ','笔画 ')+e.strokes;
    case 'clean':return t('Reduced to ','精简至 ')+e.prepared.flat().length+t(' points',' 点');
    case 'input':return e.points+t(' points · pen ',' 点 · 笔尖 ')+e.pen.map(fmt).join(', ');
    case 'scan':return e.figure+'/97 · '+e.tries+t(' fits',' 次拟合');
    case 'probe':return 'p ×'+e.count+' · V '+fmt(e.variance);
    case 'score':return '#'+p.id+' · C '+fmt(p.scale)+' · D '+fmt(p.score);
    case 'align':return 'K '+fmt(e.dx)+' · J '+fmt(e.dy);
    case 'candidate':return '#'+p.id+' · Z '+e.guess.length+t(' strokes',' 笔');
    case 'append':return t('Kept ','接纳 ')+e.accepted.length+t(' strokes · call ',' 笔 · 调用 ')+e.round;
    case 'result':return t('Original matched · ','与原件一致 · ')+e.result.length+t(' strokes',' 笔');
  }
  throw Error('Unknown sketch event');
}
