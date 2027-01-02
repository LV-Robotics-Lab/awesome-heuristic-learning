export function labels(t){
  return {
    order:t('A* + blockers','A* 加障碍代价'),anchored:t('A* baseline','基础 A*'),
    directed:t('Clear blockers','定向清障'),lock:t('Lock pairs','锁定相邻块'),
    gn1:t('Random · GN1','随机 · GN1'),gn4:t('GN4 · Best of 4','GN4 · 四次取优')
  };
}
export function describe(t){
  const items=[
    [126,'Read the task','读取任务','The table supports any number of stacks. The goal specifies one complete tower. The first label in the goal is the bottom block, numbered 0.',
      '桌面可同时摆放任意多摞积木。目标是指定顺序的一座塔，编号 0 表示塔底。'],
    [127,'Minimum moves','最少搬运次数','s[b] identifies the block under b. A value of −1 means table. q counts the stable bottom prefix. The lower bound counts one move for every unfinished block plus unavoidable temporary moves.',
      's[b] 表示 b 下面的积木，−1 表示桌面。q 是从底部开始已放对的连续块数。下界为未就位块数加上无法避免的临时移动次数。'],
    [31,'Extra lifts','额外搬运','Trace the supports below an unfinished block. If it sits above a block needed earlier, it must get out of the way before it can take its final place.',
      '沿未就位积木的支撑链向下看。如果压住了更早需要的块，就必须先临时挪走，再搬回最终位置。'],
    [46,'Remaining moves','估计剩余代价','The baseline counts unfinished blocks. The revised A* adds the number of forced detours. Both methods generate the same legal successors.',
      '基础 A* 只计未就位块数。改进版还计入不可避免的临时移动。两者生成候选动作的规则相同。'],
    [47,'Queue priority','搜索优先级','g is the number of moves already made. v estimates the remaining moves. The heap orders states by g + v, then by v, then by insertion time.',
      'g 是已走步数，v 是剩余步数估计。优先队列按 g + v 排序，再按 v 和入队次序打破平局。'],
    [50,'Inspect a state','查看候选局面','The queue returns the most promising state. The three numbers are its priority, estimated remaining cost and number of queued alternatives. The blocks show the state under consideration.',
      '取出优先级最高的局面。三个数依次表示总估计代价、剩余估计代价和队列内的其余候选数。左侧是当前考虑的局面。'],
    [59,'Expand a state','展开一个局面','Count one expansion when looking for successor states. Both A* variants stop after at most 2,500 expansions.',
      '开始查找后继局面时计一次展开。两个 A* 版本都至多展开 2,500 次。'],
    [61,'Try a move','尝试移动','Move a clear block b onto support t. When the next goal block and its support are free, choose that placement. Otherwise move an exposed obstruction to the table.',
      '移动上方无遮挡的块 b 到 t。如果下一块及其目标位置都腾空，优先直接就位。否则先把挡路的顶块挪到桌上。'],
    [63,'Remember the path','保存前驱','Keep the shorter path to this candidate and add it to the queue. The displayed number is the new queue size.',
      '记录通往这一候选状态的更短路径并压入队列。显示的是入队后的队列大小。'],
    [57,'Recover the plan','还原计划','The full tower has been found. Reverse the chain of parent moves to recover the order of pickup and placement.',
      '找到完整的塔后，逆序读取前驱动作，得到搬运顺序。'],
    [64,'Budget exhausted','用尽搜索预算','This run stopped without a plan. Keep the same instance and switch to A* + blockers to compare the search under the same cap.',
      '搜索在规定预算内未产生计划。保持题目不变，切到加入障碍代价的 A*，可在相同上限下比较。'],
    [70,'Candidate moves','可选移动','Constructive placements take priority. If none is possible, the solver lists accessible blocks that can move to the table.',
      '能直接搭入目标塔时优先就位，否则枚举可移到桌面的顶块。'],
    [72,'Random choice','随机选择','GN1 uses a fixed random seed for each problem. GN4 tries four seeds on the same starting stacks.',
      'GN1 按原题号使用固定种子，GN4 在同一初始局面尝试四个种子。'],
    [73,'Only legal choice','唯一候选','Exactly one candidate survives the move generator’s restrictions. Select it directly.',
      '在动作生成器的限制条件下只剩一个可选动作，直接采用。'],
    [78,'Clear a blocker','定向清障','Find the block needed next or its intended support. Follow the stack upward and move its top block to the table.',
      '从下一块或它的目标支撑块开始向上找，把最顶端的阻挡块临时挪到桌面。'],
    [79,'Locked pair','局部正确却被锁死','The two highlighted blocks are adjacent in the right order. An error below them makes this pair temporary. Locking it prevents the next move.',
      '高亮两块之间的相邻顺序正确，但更下方的支撑链仍有错误。必须先拆开它们，锁定规则阻止了这一步。'],
    [80,'Apply a choice','应用候选','Append this move to the trial and update its simulated stack. An arrow to the table marks a temporary clearing move or the placement of the base.',
      '将移动加入试探方案并更新积木状态。移向桌面表示清障或放置塔底。'],
    [81,'Trial length','单次尝试长度','The two numbers identify the trial and the moves it took. All four trials contribute to the GN4 work count.',
      '两个数是试验序号及搬运次数。GN4 的工作量包括全部四次试验。'],
    [84,'Compare four plans','比较四种方案','The four recorded move counts come from independent restarts of the same decision rule.',
      '在相同局面上使用不同种子运行四次，比较四种方案的实际长度。'],
    [85,'Keep the shortest','保留最短方案','Select the shortest of the four trials. The total work still includes the other attempts.',
      '选用四次中最短的方案，总工作量仍计入其他尝试。'],
    [132,'Plan ready','计划就绪','The planner has selected a path. Return to the initial arrangement to read the primitive actions in order.',
      '已经选好路径。回到初始布局，按顺序读取基本抓放指令。'],
    [91,'Lift','抓取','Read the exact pickup action. Pick-up lifts a block from the table. Unstack frees its old support. The gripper holds just one block.',
      '读出原始抓取指令。pick-up 从桌面抓取，unstack 从另一块积木上取下。夹爪一次只拿一块。'],
    [92,'Place','放置','Put-down places the held block on the table. Stack places it onto a clear support. A pickup and a placement together count as one move.',
      'put-down 把手中积木放到桌上，stack 把它叠到无遮挡的支撑块上。一次抓取和一次放置合计一次搬运。'],
    [93,'Update supports','更新支撑关系','Commit the new support to the state for the next pickup. In a finished tower each block numbered b sits on b − 1, with block 0 on the table.',
      '把新支撑关系写入状态，为下一次抓取做准备。完成时，编号 b 的积木都在 b − 1 上面，0 号在桌面。']
  ];
  return new Map(items.map(([n,en,zh,x,y])=>[n,{name:t(en,zh),note:t(x,y)}]));
}
export function valueFor(e,labels,t){
  const {line,b,t:dest,value}=e;
  const move=labels[b]+' → '+(dest<0?t('table','桌面'):labels[dest]);
  if(line===126)return 'IPC #'+value;
  if(line===127||line===57||line===132)return value+t(' moves',' 次搬运');
  if(line===46)return 'v = '+value;
  if(line===47)return 'g + v = '+value;
  if(line===79)return labels[b]+' / '+labels[e.state[b]];
  if(line===61||line===72||line===73||line===78||line===80)return move;
  return value;
}
