// Each jump points into the exact solution.h used to build this player.
export function guide(config,t){
  const {id,version,pachi,gnu,kata}=config;
  const describe={
    '62-start':{
      lines:[[34,t('Distance to nearby stones','到附近棋子的距离')],[70,t('Test captures and liberties','判断提子和气')],[129,t('Opening and tactical scores','布局和战术分数')],[178,t('Score legal moves','对合法落点评分')],[193,t('Filter moves and decide whether to pass','筛选候选点并判断是否停一手')]],
      start:178,
      rule:t('At each legal point, the program checks the distance to the edge, nearby stones, captures and liberties. It penalizes filling an eye and leaving a single liberty without a capture. It then adds a seeded random offset smaller than 0.45.','程序给每个合法落点评分，考虑到边线的距离、附近棋子、能否提子和落子后有几口气。填自己的眼，或下完只剩一口气又不能提子，都会扣分。最后加上一个由种子决定、小于 0.45 的扰动。'),
      count:t('It converts the score to an integer weight, floor(100 × exp(0.8 × min(score, 8))), with a minimum of 1. It keeps weights at least half the best, rounding the threshold down. A separate test can force a pass. No continuations are simulated.','分数转换成整数权重 floor(100 × exp(0.8 × min(分数, 8)))，最小为 1。保留权重达到最高值一半的点，门槛向下取整。另有规则决定是否直接停着。这版不推演后续棋局。')
    },
    '63-start':{
      lines:[[74,t('Build the simulation state','构造模拟局面')],[343,t('Score a candidate','候选点评分')],[435,t('Keep up to 96 moves','保留最多 96 个落点')],[490,t('Start a fresh tree','新建搜索树')],[517,t('Score simulated positions','评估模拟局面')],[536,t('Return root visits','返回访问次数')]],
      start:490,
      rule:t('Local patterns and liberties suggest up to 96 moves. The player starts a fresh search tree each turn. It explores promising moves, plays out continuations and updates the tree with their scores. Positions played later in a simulation can inform earlier choices.','局部棋形和气数帮助选出最多 96 个候选点。每手都从新树开始，沿有希望的分支试走，模拟后续棋局，再把结果传回。模拟中较晚出现的落点也会影响前面的选择。'),
      count:t('The player runs up to 1,650 simulations. If only one move remains, it gives that move a count of one and skips search. Otherwise the most visited move wins.','每手最多模拟 1,650 次。只有一个候选点时，直接给它计数 1 并跳过推演。其余情况下，访问次数最多的落点胜出。')
    },
    '62-selected':{
      lines:[[1653,t('Read the learned tables','读取学习得到的参数表')],[1890,t('Read a ladder','推演征子')],[2356,t('Build the candidate list','构造候选列表')],[2427,t('Simulate a continuation','模拟后续')],[2494,t('Search this position','搜索当前局面')],[2515,t('Read visit counts','读取访问次数')]],
      start:2494,
      rule:t('A pattern model scores possible moves. The player checks tactics such as ladders, then tests continuations with Monte Carlo tree search. A rollout policy plays ahead. The player uses estimates of who will own nearby points to guide later searches.','棋形模型给落点打分，程序检查征子等战术，再用蒙特卡洛树搜索试走。快速走子策略负责推演后续，程序还会估计各处最终的归属，用于指导搜索。'),
      count:t('The program can reuse a branch after a move. The number of new simulations depends on how many stones are on the board, up to 3,072. It chooses the legal move with the largest returned count.','落子后可以复用对应分支。每手新增的模拟次数取决于盘上棋子数量，最多 3,072 次。程序选择返回计数最大的合法点。')
    },
    '63-selected':{
      lines:[[1132,t('Load the fitted tables and evaluation forest','载入学到的参数表和评估树')],[1322,t('Score nearby patterns and tactics','计算局部棋形和战术分数')],[1439,t('Normalize candidate weights','将候选点权重归一化')],[1640,t('Search this position','搜索当前局面')],[1846,t('Handle passes and return counts','处理停着并返回计数')]],
      start:1640,
      rule:t('Local shapes and tactical tests give a prior weight to each candidate. The player explores continuations with Monte Carlo tree search and evaluates positions with learned tables and a forest of decision trees.','程序根据局部棋形和战术规则给候选点分配先验权重，再用蒙特卡洛树搜索推演后续，并用学到的参数表和决策树集合评估局面。'),
      count:t('The highest returned count wins. Counts usually reflect visits. Reused branches can carry earlier visits, and endgame rules can override a count. The limit is 3,072 new simulations per move.','程序选择最终计数最高的点。计数通常代表访问次数。复用分支时会带入此前的访问，收官时也有规则能调整计数。每手最多新做 3,072 次模拟。')
    }
  }[id];
  const verified={'63-selected':'105,412','63-start':'100,987','62-selected':'106,219','62-start':'120,951'}[id];
  const report='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/go/verification'+(id==='63-selected'?'':'-'+id)+'.csv';
  return {...describe,benchmark:t(
    `Jiayi Weng tested this player against three opponents, 512 games each. It won ${pachi} against Pachi 500, ${gnu} against GNU Go 10 and ${kata} against KataGo S65M.`,
    `Jiayi Weng 用这版程序分别对战三个对手，每组 512 局。对 Pachi 500 胜 ${pachi} 局，对 GNU Go 10 胜 ${gnu} 局，对 KataGo S65M 胜 ${kata} 局。`),
    proof:verified?`<p>${t(`Given Pachi’s moves, the color and the seed, Chrome matched all ${verified} decisions in the 512 recorded games. These checks use the recorded opponent replies.`,`只给定 Pachi 的落子、执子颜色和种子，Chrome 在这 512 局中重新算出的 ${verified} 手全部吻合。对手应手取自原棋谱。`)} <a href="${report}" target="_blank" rel="noopener">${t('Check each game','逐局核对')} ↗</a></p>`:''
  };
}
