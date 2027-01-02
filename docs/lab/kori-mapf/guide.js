export function guide(t){
  const rows=[
    [16,t('Shortest distances','最短距离'),t('From each destination, breadth-first search counts the fewest moves back to every reachable cell. Ignore other robots for now.','从各终点做广度优先搜索，算出它与各可达格子的最少步数，暂时不考虑其他机器人。')],
    [52,t('Who could get cut off?','谁可能被堵住？'),t('Imagine all other robots already parked. A robot is at risk if it can no longer reach its destination.','假设其他车已经停在各自终点。此时没有路可走的车会被标成高风险。')],
    [75,t('Risk first','风险优先'),t('Schedule at-risk robots first, longest route first. Order the rest from shortest to longest.','先安排高风险车，路程长的排在前面。剩余车辆按路程从短到长安排。')],
    [84,t('Shortest first','短路优先'),t('The s_repair option calls order with the short rule. It begins with the shortest trips.','s_repair 调用 short 排序，最短的任务排最前面。')],
    [61,t('Longest prefix','长路优先组'),t('Volume gives priority to as many robots as the risk group contains, choosing the longest trips. Shorter trips go first among the rest.','volume 与高风险组取相同数量的车，但选择路程最长的车。其余从短到长排列。')],
    [121,t('Move the failed robot up','把失败的车调到队首'),t('Move only the failed robot to the front. Discard the old reservations and try again, at most four attempts in total.','把找不到路线的车调到队首，清空上次的预约后重试，最多四轮。')],
    [123,t('Remaining search budget','剩余搜索预算'),t('All attempts share one budget of 240,000 node expansions.','所有尝试合用 240,000 个节点的扩展预算。')],
    [125,t('Plan one robot','为一辆车规划'),t('Prioritized planning (PP) calls Safe Interval Path Planning (SIPP) for the next start and goal. Robots still in the queue have no reservations.','优先规划（PP）为下一辆车调用安全区间路径规划（SIPP）。还没排到的车没有预约。')],
    [29,t('Look up safe intervals','查询安全区间'),t('Each free interval is a stretch of time when a cell is safe. Count includes repeated lookups.','安全区间是一格连续空闲的时段。次数包含对同一格的重复查询。'),'sipp.h'],
    [59,t('Expand search nodes','扩展搜索节点'),t('The queue favors earlier arrival plus fewer remaining steps. A node pairs one cell with one safe interval.','节点表示一个格子和它的一段安全区间。优先扩展到达时刻加剩余步数较小的节点。'),'sipp.h'],
    [73,t('Consider delayed arrivals','考察延迟进入'),t('Count candidate moves whose safe interval opens later than the next tick. Only some candidates make the final route.','统计安全区间晚于下一步才开放的候选移动。只有部分候选会进入最终路线。'),'sipp.h'],
    [75,t('Reject head-on swaps','排除迎面对换'),t('Count rejected moves into a neighboring cell as its occupant moves into ours.','统计被拒绝的迎面对换，即两辆车想沿同一条边交换位置。'),'sipp.h'],
    [64,t('Reconstruct the path','回溯路线'),t('Read the route backward from a goal that stays free. Repeated cells represent waits. The number includes waits and excludes the initial cell.','从永久可用的终点倒推路线。重复的格子表示等待。显示的步数计入等待，扣除起点。'),'sipp.h'],
    [126,t('No path found','未找到路线'),t('This attempt stops here. The previous reservations may have cut off this robot.','本次尝试到此结束，之前的预约可能已经堵住了这辆车。')],
    [128,t('Reserve the path','预约路线'),t('Reserve one cell per tick and keep the final cell indefinitely. The count includes the initial cell.','每一步预约一格，终点将一直保留。格数含起点。')],
    [136,t('Total expansions','总扩展数'),t('This is the total across all attempts. The next section checks the planned paths simultaneously in the browser.','这是所有尝试的累计扩展数。接下来浏览器会逐步检查所有车的同步移动。')],
    [13,t('Check the schedule','检查时刻表'),t('The viewer walks through the completed C++ paths in time order. The checker here follows the rules of judge.py.','浏览器按时间顺序读取已规划的 C++ 路径，根据 judge.py 的规则核对。'),'traffic.js'],
    [17,t('Read each robot’s cell','读取每辆车的位置'),t('A finished robot remains at its goal. Read this tick and the previous tick for each robot.','已到达的车继续占据终点。每辆车分别读取这一步和上一步的位置。'),'traffic.js'],
    [20,t('Check cells and swaps','检查占格与对换'),t('No shared destination at this tick and no simultaneous traversal of one edge in opposite directions.','本步不能有两车占据同一格，或同时沿同一条边相向对换。'),'traffic.js'],
    [24,t('Count waiting robots','统计等待车辆'),t('Count repeated cells before arrival. Choose Next wait to examine a case where the next distinct cell is occupied right now.','到终点前重复停在一格记为等待。点“下次让行”可查看下一格此时被占据的实例。'),'traffic.js'],
    [34,t('Arrived','已到达'),t('The numerator counts all parked robots. The final tick is the makespan. Total cost sums every robot’s arrival time.','分子是已停靠的车辆数。最后一辆车到达的时刻是总用时，所有车的到达时刻之和是总代价。'),'traffic.js']
  ];
  return {rows,lines:rows.map(([n,title,note,path],i)=>[i+1,title,note,path])};
}
