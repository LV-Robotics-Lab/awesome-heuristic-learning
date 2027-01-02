export const size=x=>String(x/10);
export const titles=t=>({bfd:t('Best fit','递减填箱'),pairs:t('Pairs','多次配对'),repair:t('Repair','重装')});

export function guide(t){
  const notes=new Map();
  function line(n,a,b,c,d){notes.set(n,{name:t(a,b),note:t(c,d)})}
  line(61,'Read the shipment','读取货物',
    'The solver reads every item before it starts. Divide total size by capacity and round up for the fewest boxes the volume alone could allow. The C++ integers are in tenths.',
    '开始前读入所有物品。总大小除以容量再向上取整，得到仅考虑体积时的箱数下界。C++ 用整数表示原单位的十分之一。');
  line(17,'Largest first','大件优先',
    'Best-fit decreasing starts with the largest remaining item. All three methods share this same first packing.',
    '按大小降序装入物品。三种方法共用这个初始方案。');
  line(22,'Pack one item','放入一件',
    'Pick the tightest box that fits this item, opening another only if necessary. The value shows remaining space after placement.',
    '在能装下当前物品的箱子里选最紧的。没有才开新箱。数值表示放入后的余量。');
  line(62,'Keep the first packing','记录起始方案',
    'Every item is now packed. A remaining gap costs a whole extra box when the other boxes cannot absorb those items.',
    '所有物品已入箱。如果其他箱子无法接纳最后几件，就得多用一整箱。');
  line(66,'Check for triples','检查三件套',
    'Repair checks four facts. Total volume fits exactly, there are three items per target box, and each size lies between one quarter (inclusive) and one half (exclusive) of capacity.',
    '修正版检查总体积刚好装满、件数等于目标箱数的三倍，并要求每件至少占四分之一且不足一半。');
  line(33,'Place an anchor','放入首件',
    'Start an empty box with a large item. Some attempts sample among the six largest to vary the packing order.',
    '每箱先放一件大货。某些轮次会从最大的六件中随机选一件，改变装箱顺序。');
  line(44,'Reserve space','预留容量',
    'Compare one item with pairs by scanning from both ends of the sorted list. The chosen sizes are still on the belt. The program has already deducted their combined size.',
    '从有序列表两端扫描，比较单件和成对搭配。程序扣掉选中物品的总大小，它们还在传送带上。');
  line(46,'Load the selection','装入选中物品',
    'If the choice was a pair, the higher index was removed first so the lower index stayed valid. The box now contains both.',
    '如果选中一对，先移动下标较大的物品，较小的下标仍然有效。此时选中的货物均已入箱。');
  line(48,'Close a box','完成一箱',
    'No remaining item fits, or all items are packed. Save this box and choose a fresh anchor if any items remain.',
    '已经没有物品可以放入这一箱。记录它，有剩余物品时再选下一个首件。');
  line(68,'Try ten starts','先尝试十轮',
    'On exact triples, repair runs ten anchor-based attempts before building a table of exact patterns. This stop is a better packing from one of those attempts.',
    '在三件恰好装满的题上，修正版先试十次首件法，再构造精确组合表。此处记录其中一次减少箱数的结果。');
  line(69,'List exact triples','列出满箱组合',
    'List size triples summing to capacity. The search checks that enough copies of each size still exist before using a triple.',
    '列出大小之和等于容量的三元组。选择组合之前还要检查每种尺寸的库存。');
  line(71,'Start a cover search','开始精确覆盖搜索',
    'Each attempt gets up to 240 expanded states. The deadline is checked every 16 calls as well as between attempts.',
    '每次尝试最多展开 240 个状态。每隔 16 步以及每次尝试之间都会检查时间。');
  line(134,'Pick a scarce size','优先难配尺寸',
    'Among sizes still on the belt, take the one with the fewest feasible triples per remaining copy. Shuffle its compatible triples before trying them.',
    '对每个尺寸，用可行组合数除以剩余件数，先处理比值最小的尺寸。随后打乱可用组合的尝试次序。');
  line(138,'Fill exactly','精确装满',
    'Move three items from stock to one full box. The next recursive call must pack every remaining item.',
    '从库存取出三件，恰好装满一箱。下一层递归继续处理剩余物品。');
  line(140,'Reopen the last box','撤回上一箱',
    'This branch did not finish. Restore the three copies to stock before trying another triple or returning to the previous choice.',
    '当前分支没有完成。把三件货物放回库存，再尝试另一组或返回上一级。');
  line(72,'Accept the exact cover','保留精确覆盖',
    'Every item was assigned to an exact triple. With no gaps, this packing attains the volume bound.',
    '所有物品均装入无空隙的三件组合，箱数达到体积下界。');
  line(77,'Choose a repair pass','选择重装方式',
    'Attempts 1–4 and then 245, 489 and so on rebuild from the full list. Other attempts reopen a subset of boxes.',
    '前四轮及之后每隔 244 轮会从全部物品重新开始。其余轮次从当前方案中选出部分箱子重装。');
  line(154,'Select boxes to reopen','选出待拆箱子',
    'Rank boxes by free space plus a small random offset. The outlined boxes are the ones about to be emptied. Their new numbering follows the partition order.',
    '按剩余空间加随机扰动筛选。轮廓高亮的是即将拆开的箱子。此时箱号按分区后的次序重新排列。');
  line(158,'Return items to the belt','送回传送带',
    'Keep the other boxes intact. The items from the selected boxes form one pool, ready for the same anchor and matching procedure.',
    '其余箱子保持原样。将选中箱子中的货物合并成一个池子，再调用首件和配对程序。');
  line(162,'Rejoin the two sets','合并新旧箱子',
    'Append the newly filled boxes after the untouched ones. Compare how many were opened with how many replaced them.',
    '将重装的箱子接在原样保留的箱子之后，比较拆出的箱数和新装出的箱数。');
  line(78,'Evaluate the attempt','评估当前尝试',
    'The candidate packing is complete. Compare its box count with the current starting point and the best packing so far.',
    '候选方案已经装完，接下来会和当前出发点及迄今最好方案比较箱数。');
  line(79,'Save the best packing','更新最佳方案',
    'Fewer boxes win. At equal counts, a larger sum of squared gaps wins because it concentrates free space in fewer boxes.',
    '优先选择更少的箱子。数量相同时，选余量平方和较大的方案，让空余空间更集中。');
  line(80,'Continue from this plan','从此方案继续',
    'The next attempt can start from this candidate. At equal counts the search occasionally accepts a less concentrated gap pattern.',
    '下一轮可以从这个候选方案接着尝试。箱数相同时，搜索有时也会接受余量更分散的方案。');
  line(81,'Restore the best','回到最佳方案',
    'Every 61 attempts reset the current packing to the best one found so far.',
    '每隔 61 次尝试，将当前方案重置为已找到的最佳方案。');
  line(85,'Save a smaller packing','保留更省箱的方案',
    'Pairs rebuilds from every item on each attempt. It saves a candidate only when the box count falls.',
    '多次配对每轮都从所有物品重新开始。只有箱数减少时才保留新方案。');
  line(87,'Return the packing','返回装箱结果',
    'The worker checks capacity and conserves every item. The 85 ms browser budget uses elapsed time. The published table used CPU time, so counts can vary.',
    '浏览器检查容量并核对每一件货物。这里按 85 毫秒实际经过的时间计时，论文记录按 CPU 时间计时，箱数可能不同。');
  return notes;
}

export function valueFor({line,args:[a,b,c]},t){
  const bins=x=>x+t(' boxes',' 箱'),free=x=>size(x)+t(' free',' 余量');
  switch(line){
  case 61:return a+t(' items · ≥ ',' 件 · ≥ ')+bins(c);
  case 17:return size(b)+' → '+size(c);
  case 22:return '#'+(b+1)+' +'+size(a)+' · '+free(c);
  case 62:return bins(a)+' · ≥ '+b;
  case 66:return a?t('Exact triples','恰好三件'):t('Mixed sizes','混合尺寸');
  case 33:return '+'+size(a)+' · '+free(b);
  case 44:return size(a)+(b?' + '+size(b):'')+' → '+free(c);
  case 46:return '+'+size(a)+' · '+free(c);
  case 48:return free(b)+' · '+a+t(' left',' 件待装');
  case 69:return a+t(' patterns',' 种组合');
  case 71:return t('Try ','第 ')+a+t('',' 次');
  case 134:return size(a)+' × '+b+' · '+c+t(' fits',' 组可用');
  case 138:case 140:return [a,b,c].map(size).join(' + ');
  case 77:return '#'+a+' · '+bins(b);
  case 154:return b+' / '+bins(a);
  case 158:return c+t(' items back',' 件放回');
  case 162:case 78:return (line===162?a:b)+' → '+bins(line===162?b:a);
  case 79:case 85:case 68:case 72:return a+' → '+bins(b);
  case 80:case 81:return bins(a);
  case 87:return bins(a)+' · '+b+t(' tries',' 次');
  }
}
