export function titles(t){
  return {cover:[t('Scan','遍历'),t('Local','局部'),t('Repair','修补'),t('Price','限价')],
          cut:[t('Tabu','禁忌'),t('Start','初始化'),t('Repeat','重复'),t('Fuse','合并')]};
}

export function guide(t){
  const notes=new Map(),add=(line,en,zh,p,q)=>notes.set(line,{name:t(en,zh),note:t(p,q)});
  // These two source files have no common breakpoint line numbers.
  add(86,'Connect the panel','接线',
    'Each switch buys a set of lamps for one fee. Discard a switch if its lamps could be bought more cheaply one at a time. Initially all lamps are dark.',
    '开一个开关就要付一笔费用，它接通一组灯。如果逐灯购买更便宜，就先筛掉这个开关。开始时所有灯都熄灭。');
  add(45,'Find candidates','找候选',
    'u is a dark lamp. The first pass and mode 0 compare all retained switches. Later passes in the other modes search only the switches wired to u.',
    'u 是未亮的灯。第一遍和模式 0 都会比较所有保留开关。其余模式在后续轮次只看连到 u 的开关。');
  add(50,'Skip a costly switch','跳过高价开关',
    'Mode 5 skips a switch whose fee exceeds twice the cheapest way to light u. The shorter search lets the solver test more repairs within its budget.',
    '模式 5 跳过收费高于点亮 u 最低费用两倍的开关。让每次修补少比较一些候选，就有机会在限时内多试几轮。');
  add(58,'Choose a switch','选择开关',
    'b has the largest number of newly lit lamps per unit cost, with a small random multiplier after the first pass. The switch is still off here.',
    'b 的得分最高。它按每单位费用能多点亮几盏灯来打分，从第二轮起再乘一个随机系数。此时开关还未合上。');
  add(20,'Switch on','合上开关',
    'Pay the fee once, then count one more supply for every lamp on that switch. A lamp leaves the missing list as soon as it has its first supply.',
    '付一次费用，让该开关所连的每盏灯多一条供电路径。得到第一条路径的灯随即从未覆盖列表中移除。');
  add(25,'Switch off','断开开关',
    'Pruning removes a redundant supply while keeping every lamp lit. The destroy step can turn lamps off. Each lamp that loses its last supply must be covered again.',
    '剪枝只会移除冗余路径，所有灯仍然亮着。主动破坏则可能让灯熄灭。每盏失去最后一条路径的灯都需要重新覆盖。');
  add(34,'Keep this cover','保留方案',
    'All lamps are lit. Save the switches if the total price is lower. A one-in-three tie break also admits equal cost, giving the next repair a different starting point.',
    '所有灯都亮了。若总费用更低就保留方案。平价时也有三分之一的概率替换，给后续修补换一个起点。');
  add(65,'Restore the best','回到最优方案',
    'Modes 0 and 1 restore the saved cover before each search. Modes 2 and 5 usually continue from the last repair and restore the best every eleventh round.',
    '模式 0 和 1 每轮都从保留的最优方案重新出发。模式 2 和 5 平时沿用上轮的修补结果，每 11 轮才重置一次。');
  add(69,'Open a gap','主动拆除',
    'Choose a random number of switches to turn off. Every 37th round removes all of them. The saved solution stays available throughout the repair.',
    '随机决定要断开多少开关，每 37 轮全部断开一次。修补期间一直保留已找到的最好方案。');
  add(96,'First full cover','首次全部点亮',
    'The greedy pass and pruning have finished. The initial price is the baseline for the timed repairs that follow.',
    '贪心构建和剪枝已经结束。首次完整覆盖的价格用来衡量后续限时修补带来的变化。');
  add(98,'Return the lowest cost','返回最低费用',
    'At the deadline return the best complete solution. An interrupted repair may still contain dark lamps, so only the saved switches count.',
    '到达时限时返回已保存的完整方案。最后一次修补可能还没做完，只统计完整方案中的开关。');

  add(108,'Set both sides','随机分组',
    'Each switch is a graph vertex. A cable contributes its signed weight only when its ends are on different sides. The first assignment is random.',
    '开关代表图中的顶点。只有两端位于不同组的线缆才按正负权重计分。最初随机分组。');
  add(186,'Round the vectors','向量分组',
    'Relax assigns each vertex a three-dimensional unit vector. A random plane separates them into A and B. The screen shows one candidate and its score, before selecting the best plane.',
    '松弛过程为每个顶点分配三维单位向量。随机平面把它们分到 A 和 B 两组。这里显示正在比较的一个候选和得分。');
  add(121,'Start a search','启动搜索',
    'Initialize the gain and tabu lists. Mode 1 uses random or perturbed starts. Mode 2 uses relaxation once. Modes 3 and 4 repeat relaxation every fourth restart.',
    '重置增益和禁忌列表。模式 1 从随机或扰动方案开始，模式 2 首次使用松弛，模式 3 和 4 每隔四次重新启动就再松弛一次。');
  add(55,'Pick a switch','挑选开关',
    'gain is the change in score if this switch moves to the other side. Check the highest gains first. A blocked switch can move early only if it would beat the record.',
    'gain 表示把这个开关拨到另一组的分数变化。优先选增益高的开关。如果能刷新纪录，暂时禁用的开关也能提前启用。');
  add(46,'Change sides','拨到另一侧',
    'Flip one switch. Every cable attached to it changes whether it counts. The gain of reversing this move now has the opposite sign.',
    '改变一个开关的分组。与它相连的每条线缆都会在计分和不计分之间切换。反向拨回时增益符号也会翻转。');
  add(47,'Update neighbors','更新相邻增益',
    'Recompute the gain of each neighbor from this one changed connection. Bucket membership determines how quickly the next eligible move can be found.',
    '用改变的这条连接更新相邻开关的增益。按增益分桶，下一步就能快速找到允许的操作。');
  add(93,'Compare two cuts','比较两种分组',
    'Mode 4 compares this restart’s best partition with the best one saved so far. Swapping both side names leaves the score unchanged, so align their signs first.',
    '模式 4 比较本轮最好的分组和全局记录。把 A、B 对调不影响得分，因此先对齐两种分组的方向。');
  add(103,'Swap a component','整组翻转',
    'Switches that disagree form connected components. Each can be flipped independently. Adopt a positive gain, and toss a coin for a tie. Only cables on the boundary affect the score.',
    '把两种方案分组不同的开关分成连通分量。每个分量都能独立翻转。正增益就翻，平分时随机决定。只有跨出该分量的边会改变得分。');
  add(105,'Check the merge','核对合并',
    'Compute the full score after recombination. The C++ assertion checks that the merged result scores at least as well as both parents.',
    '重新计算合并后的总分。C++ 会检查合并结果是否至少与两个原方案一样好。');
  add(23,'Save the best cut','记录最佳分组',
    'The search has found its final record for this run. The saved side of every switch stays available while the search continues.',
    '搜索取得本次运行的最终最高分。记录每个开关所在的一侧，在后续搜索中保留整套方案。');
  add(145,'Return the best cut','返回最佳分组',
    'Recalculate the score on the saved partition. The output restores the original vertex numbering after the internal shuffle.',
    '对已保存的分组重新计分。输出时把内部打乱的顶点编号还原成数据集中的顺序。');
  return notes;
}
export const keyFor=(task,n)=>task==='cut'&&n===86?186:n;
export const signed=x=>x>0?'+'+x:String(x);
export function valueFor(e,t){
  const {line,focus:i,args:[a,b,c],score,step}=e,h='#'+(i+1),k=e.stack.at(-1)==='relax'?186:line;
  switch(k){
    case 86:return a+t(' lamps',' 灯')+' · '+c+'/'+b;
    case 45:return 'u '+(a+1)+' · '+b+t(' options',' 个候选');
    case 50:return h+' · '+b+' > '+c;
    case 58:return h+' · '+t('fee ','费 ')+b;
    case 20:return h+' · '+signed(a);
    case 25:return h+' · −'+a;
    case 34:case 65:case 96:return t('Cost ','费用 ')+score;
    case 69:return '−'+a+t(' switches',' 开关');
    case 98:return c+' → '+score;
    case 108:return a+' · '+b+t(' wires',' 条线');
    case 186:return '×'+a+' · '+score;
    case 121:return '#'+a+' · '+score;
    case 55:case 46:return h+' · Δ '+signed(a);
    case 47:return a+t(' neighbors',' 个邻点');
    case 93:return t('Merge ','合并 ')+a;
    case 103:return a+t(' changed',' 个开关')+' · '+signed(b);
    case 105:return 'Δ '+signed(a);
    case 23:return t('Best ','最优 ')+score;
    case 145:return step+t(' flips',' 次翻转');
  }
}
