export const actions=['Turn left','Turn right','Move ahead','Pick up','Put down','Open / toggle','Done'];
const actionsZh=['左转','右转','前进','拾取','放下','开关','完成'];
const colors=['red','green','blue','purple','yellow','grey'], cn=['红','绿','蓝','紫','黄','灰'];
const types=['unseen','empty','wall','floor','door','key','ball','box','goal','lava','agent'];
const kinds=['未知','空','墙','地板','门','钥匙','球','箱子','目标','熔岩','智能体'];
const intent={
  '':'No route','look':'Scout','open door':'Open door','open box':'Open box','take key':'Get key',
  goal:'Reach target',unlock:'Unlock',unblock:'Clear door','clear blocked passage':'Clear route',
  'free hand':'Free a hand','put down':'Put aside',stow:'Put aside',finish:'Complete task',
  explore:'Open door',key:'Get key',carry:'Carry item'
};
const meaning={
  '':'无路线','look':'探路','open door':'打开门','open box':'打开箱子','take key':'拿钥匙',
  goal:'到达目标',unlock:'解锁',unblock:'移开障碍','clear blocked passage':'疏通通道',
  'free hand':'腾出手','put down':'暂时放下',stow:'放在一旁',finish:'完成指令',
  explore:'开门探索',key:'拿钥匙',carry:'搬运物品'
};
export const action=(a,t)=>a==null?t('No move','没有动作'):t(actions[a],actionsZh[a]);
export const goal=(v,t)=>t(intent[v]??v,meaning[v]??v);
export function item(tile,t){
  const [k,c]=tile;
  return k===1?t('Empty','空手'):t(colors[c]+' '+types[k],cn[c]+'色'+kinds[k]);
}
export function jobs(list,t){
  if(!list.length)return t('All clauses cleared','已处理所有子任务');
  const [verb,what]=list[0],kind=what[1]==null?t(types[what[0]],kinds[what[0]]):item(what,t);
  return t(verb+' · ',{open:'打开',go:'靠近',pick:'拿起',put:'放置'}[verb])+kind+' · '+list.length;
}
const runner=p=>[126,141,153,160,194].includes(p);
export const file=p=>p>=400?'language.py':p>=200?'baby.py':runner(p)?'run.py':'explore.py';
export const line=p=>p>=400?p-400:p>=200?p-200:runner(p)?p-100:p;
export function glossary(isBaby,t){
  const rows=[];
  const add=(p,en,zh,english,chinese)=>rows.push([p,t(en,zh),t(english,chinese),file(p)]);
  add(isBaby?418:126,'Start a room','创建环境','Gymnasium creates a seeded room. The policy receives an English mission, a compass heading and a 7 × 7 grid of object types, colours and states. The full map belongs to the viewer.','Gymnasium 用指定种子生成房间。策略只能读英文指令、方向和 7 × 7 网格中的物品类型、颜色及状态。全景地图仅供观众查看。');
  add(21,'Read the heading','读取朝向','The four compass directions become 1, i, −1 and −i. Multiplication by i turns right on a screen with y pointing down.','四个方向分别表示为 1、i、−1、−i。屏幕的 y 轴向下，乘 i 就是向右转。');
  add(22,'Check the gripper','检查手中物','The tile at column 3, row 6 of the observation encodes the item held in the one available hand.','观测的第 3 列、第 6 行（从 0 数）是自身所在格，记录唯一一只手里拿的东西。');
  add(34,'Map visible cells','写入可见格','Each known cell rotates into the map relative to the start. Unseen cells stay unknown. The count groups the visible.add writes from this observation.','把能看到的格子旋转到以起点为原点的地图上。被挡住的格子保持未知。数字统计这次观测中写入可见集合的格子。');
  if(isBaby){
    add(248,'Read the instruction','拆解指令','Parse the clauses once. The word “after” reverses their order. Each object has a type and optional colour and position.','第一次观测把指令拆成子任务。遇到 after 就颠倒执行顺序。物品描述包括种类和可选的颜色、位置。');
    add(252,'Advance to the next clause','进入下一子任务','On the observation after a completed plan, remove the previous instruction from the queue. The environment checks success independently.','完成计划后的下一次观测会移除上一条指令。环境另行判断是否真正成功。');
  }
  add(isBaby?435:141,'Check for a loop','检查是否陷入循环','A third visit to the same planning state ends the attempt. Queued actions bypass this test.','第三次遇到相同的规划状态就停止。还有排队动作时不做此检查。');
  add(isBaby?294:75,'Find reachable cells','搜索可达格','A breadth-first search over position and direction returns the shortest list of turns and steps to face each reachable cell.','对位置和朝向做广度优先搜索，返回朝向各可达格所需的最短动作序列。');
  if(isBaby){
    add(298,'Match known objects','匹配记忆中的物品','Compare known objects with the current clause. A relative phrase such as “on your left” refers to the initial pose.','用当前指令筛选已知物品。“在你左边”等相对位置按开局时的朝向理解。');
    add(301,'Choose the next job','确定本次计划','A plan may have to clear a door or collect a key first. V2 can move blockers. V3 also checks access when it puts an object down.','先移开障碍或拿钥匙，才能完成当前指令。V2 能清障，V3 放下物品时还会检查是否堵住其他路线。');
  }else{
    add(129,'Choose a route','选择路线','The lowest cost wins. A route pays for every turn and step. A bonus makes a matching key or a visible goal worth a detour.','代价越低越好。转弯和前进都计入代价。匹配的钥匙和目标有额外奖励，值得为此绕路。');
    add(133,'Make space first','先腾出手','Only one item fits. V4 checks whether putting it down would block access before choosing a drop location.','一次只能拿一件物品。V4 在选择放下的位置时会检查会不会把路堵死。');
  }
  add(52,'Queue a plan','安排后续动作','Only an empty queue triggers planning. The dashed line joins the planned forward steps. Rings show the final target of the queue.','仅在动作队列为空时规划。虚线连接计划经过的位置，圆环标出这组动作的目标。');
  add(55,'Take one action','取出一个动作','Remove just the first action from the queue. The simulated robot has not moved yet.','从队首拿出单个动作，此刻模拟机器人还没有移动。');
  add(isBaby?447:153,'Return the command','返回指令','Pass this discrete command to the evaluator. An empty plan with no command stops the trial.','把离散指令交给评测程序。没有可用指令时本局停止。');
  add(isBaby?455:160,'Step the environment','执行环境步','Only this call changes the simulated room. The new view will be read on the next turn. A positive reward indicates success.','只有这次调用会改变环境。策略在下一个回合读取新视图。正奖励表示成功。');
  add(isBaby?476:194,'Report the result','读取本局结果','The evaluator returns its own verdict, action count and reward. Earlier completion earns more on a successful episode.','显示原评测程序给出的结果、动作数和奖励。成功时越早完成，奖励越高。');
  return rows;
}
export function read(e,t){
  if(e.last)return (e.win?t('Solved','成功'):t('Stopped','未完成'))+' · '+e.steps+' · '+e.reward;
  if(e.mission)return e.frame.w+' × '+e.frame.h+' · '+t('7 × 7 input','7 × 7 观测');
  if(e.heading!=null)return t(['East','South','West','North'][e.heading],['东','南','西','北'][e.heading]);
  if(e.bag)return item(e.bag,t);
  if(e.visible)return e.visible.length+' / '+e.total+t(' visible / mapped',' 可见 / 已知');
  if(e.jobs)return jobs(e.jobs,t);
  if(e.repeat)return e.repeat+' / 3';
  if(e.reach!=null)return e.reach+t(' cells',' 个格子');
  if(e.matches!=null)return e.matches+t(' matches',' 个匹配');
  if(e.decision)return goal(e.decision,t)+(e.options?' · '+e.options+t(' options',' 个候选')+' · '+e.cost:'');
  if(e.path)return goal(e.label,t)+' · '+e.path.length+t(' commands',' 个动作');
  if(e.frame)return ' #'+e.frame.turn+' · '+action(e.action,t)+' · '+Number(e.score.toFixed(3));
  return action(e.action,t)+(e.left==null?'':' · '+e.left+t(' left',' 个待执行'));
}
