export function guide(t,lines){
  const g={
    settings:[
      t('Read eight bytes','读取八个字节'),
      t('The inputs are the current lane and up to five rows of stars and rocks. A search over 181 programs selected [5, 11, 10, 10, 11, 10, 80, 3] in round five. The bytes encode depth, five star rewards, the impact cost and a terminal rule. The program itself takes more space.',
        '输入为当前道号和前方最多五排的星星与障碍位置。搜索评估了 181 个程序，选中了第 5 轮的 [5, 11, 10, 10, 11, 10, 80, 3]，依次代表前瞻深度、五排星星的奖励、碰撞代价和终点规则。8 字节只计算参数。')],
    prizes:[
      t('Limit the lookahead','限制观察范围'),
      t('A star earns 10 actual points. The internal planner gives it 11 in rows one and four. In the last four turns the view shrinks to the remaining rows.',
        '收集一颗星实际加 10 分，规划器给第 1、4 排的星星赋值 11。最后四步只看剩余的排数。')],
    terminal:[
      t('Price the final lane','给终点道号打分'),
      t('Rule 3 subtracts the squared distance from lane 3 after the last visible row. Ending in lane 5 costs four units. There is no extra move.',
        '第 3 号规则在视野最后一排扣掉离中间第 3 道的距离平方。落在第 5 道扣 4，不再多走一步。')],
    extend:[
      t('Work backward','从远到近回推'),
      t('Each cell adds a star reward, zero or −80 to the best continuation. Reachable continuations are the same lane and its neighbors. The last row adds the terminal value directly. The dotted path illustrates one maximizing continuation. Only its first step is decided.',
        '每格取星星奖励、零或 −80，再加上下一排本道与相邻道里的最高分。最远一排直接加终点分。虚线示意一条最优延续路径，实际只决定下一步。')],
    options:[
      t('Reachable lanes','可选道号'),
      t('The first row now holds the total values for all seven lanes. Only the current lane and its immediate neighbors are candidates.',
        '最近一排给出七个道号的总分。只允许选择本道和相邻道。')],
    proposal:[
      t('Propose a lane','提议道号'),
      t('The highest value wins. Ties favor staying, then moving left, then moving right. The proposal can still hit a rock if the longer view favors it.',
        '选总分最高的道。平分时依次优先保持、左移、右移。着眼于后几步的得分，这一步可能主动撞上障碍。')],
    safety:[
      t('Check two steps','检查两步安全性'),
      t('Tier 2 has a clear path through the next two rows, or through the last remaining row. Tier 1 clears only this step. Tier 0 hits a rock now.',
        '等级 2 表示能安全通过两排，或能安全通过仅剩的最后一排。等级 1 仅当前一步安全。等级 0 表示马上碰撞。')],
    safe:[
      t('Keep the safest tier','保留最高安全等级'),
      t('Keep every candidate at the best available safety level. If every move must hit, all stay eligible.',
        '保留安全等级最高的所有候选。如果每种选择都会碰撞，就全部保留。')],
    choice:[
      t('Commit one move','确定这一步'),
      t('Accept the proposal if it survived. Otherwise take the first survivor. Compare the result with native Rust. Each new turn reads a fresh recorded observation. The network marker and both point totals come from the native runs.',
        '提议在保留名单内就执行，否则选名单第一项。结果与原生 Rust 核对。下一步重新读取实测观测，网络标记及双方累计分均来自原生运行。')]
  };
  return Object.entries(g).map(([key,args])=>[lines[key],...args]);
}
