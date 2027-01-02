export const bestLine=task=>task==='tsp'?106:222;
export const methodName=(task,mode,t)=>mode===-1?t('Restart','多次重启'):task==='cvrp'?t('Repair','局部修复'):mode===1?t('Bridge','双桥交换'):t('Relocate','重定位');
export const summaryLine=task=>task==='tsp'?111:229;

export function describe(task,t){
  const make=(rows)=>{
    const map=new Map();
    for(const [numbers,owner,name,note,value] of rows){
      for(const n of numbers)map.set(n,{owner:owner?'main › '+owner:'main',name,note,value});
    }
    return map;
  };
  const len=(a,b,c,d,e)=>t(e.routes.length+' routes',e.routes.length+' 条路线');
  const style=a=>a?t('New start','重新构造'):t('Modify','局部修改');
  const move=k=>[null,t('Reverse','翻转'),t('Relocate','移动'),t('Exchange','对换'),t('Swap tails','交换尾部')][k];
  const score=x=>x>=1e8?t('Invalid','无效'):String(x);
  const best=t('Best so far','更新最短路线'),record=t('Keep this plan because its total length beats every earlier feasible plan. The solver never sees the known optimum.',
    '仅当当前总路程优于所有已找到的可行方案时，保存这份路线。求解器看不到已知最优值。');
  const closed=t('Finish the search','搜索结束'),final=t('The candidate budget has run out. The program prints its best cost, counters and elapsed time. Browser time varies and is excluded from the score check.',
    '候选预算用尽。程序打印最优路程、计数器和耗时。浏览器运行时间因设备而异，不计入核对。');
  const print=t('Read the final route','输出最终路线');
  if(task==='tsp')return make([
    [[95],'',t('Sort neighbors','按距离排序'),t('Each city gets a list of other cities ordered by distance. Edges use Euclidean distance rounded to the nearest integer.',
      '为每座城市按距离排列邻居。边长取两点欧氏距离四舍五入后的整数。'),a=>a+t(' cities',' 座城市')],
    [[101],'',t('Choose a start','决定出发方式'),t('Restart builds a fresh tour each time. The bridge methods perturb the current tour after the first attempt.',
      '重启法每次重新构造路线。双桥方法从第二轮开始扰动已有路线。'),style],
    [[24],'start',t('First city','首座城市'),t('Start from one city in the shuffled list. seen records which cities are already on the route.',
      '从打乱的城市列表里选一座出发。seen 记录哪些城市已经进入路线。'),a=>'v = '+a],
    [[29],'start',t('Visit a neighbor','连接邻居'),t('Append the first unseen neighbor of the requested rank. Most starts choose the nearest. Later randomized starts sometimes take the second nearest.',
      '按名次加入一个未访问邻居。通常选最近的城市，后续随机重启偶尔会选第二近的。'),(a,b)=>'#'+b+' → '+a],
    [[32],'start',t('Close the tour','闭合回路'),t('All cities are in the tour. Its final city connects back to the first.',
      '所有城市都已加入，末座城市连回首座城市。'),a=>a+t(' stops',' 个站点')],
    [[76],'kick',t('Cut the tour','切分路线'),t('The rotated tour is divided at three positions into four segments. The inside of each segment remains intact.',
      '旋转路线的起点后，在三个位置切开路线，保留四个片段内部的顺序。'),(a,b,c)=>[a,b,c].join(' · ')],
    [[81],'kick',t('Double bridge','双桥重连'),t('Reassemble the four segments in order 1, 4, 3, 2. A temporary increase in length can lead to a better local solution.',
      '按 1、4、3、2 的顺序重连。暂时绕远可能找到更好的局部解。'),()=> '1 → 4 → 3 → 2'],
    [[103],'',t('Get a candidate','取得候选回路'),t('The candidate comes from start or kick. Compare it with the route after local improvement.',
      '候选路线来自 start 或 kick。可与局部优化后的结果进行对比。'),style],
    [[48],'improve',t('Reverse a segment','翻转一段路线'),t('Replace two edges with a shorter pair and reverse the section between them. This is a 2-opt exchange.',
      '换用总长度更短的两条边，并翻转中间的路线。这是一次 2-opt 交换。'),(a,b,c,d)=>a+'–'+c+' · '+b+'–'+d],
    [[65],'improve',t('Relocate a city','重插一个城市'),t('Take one city out and insert it after a nearby city when the saving beats the insertion cost. Bridge mode alone skips relocation.',
      '移出一座城市。如果节省的距离超过重新插入的代价，就把它放到附近城市后面。单独的双桥模式跳过这一步。'),(a,b,c)=>b+' → '+a+' → '+c],
    [[104],'',t('End local search','结束局部搜索'),t('The attempted improving exchanges have run out. Check the new total length.',
      '没有找到可以继续缩短距离的交换，接下来计算总路程。'),a=>a?'2-opt + move':'2-opt'],
    [[21],'cost',t('Count every edge','计算总路程'),t('Sum the rounded edge lengths, including the return to the starting city.',
      '对每段取整后的边长求和，也计入回到出发城市的最后一段。'),score],
    [[105],'',t('Evaluate tour','评估回路'),t('Record the candidate length and increase the completed attempt count.',
      '记录本轮候选路程，已完成尝试次数加一。'),(a,b)=>'#'+b+' · '+a],
    [[106],'',best,record,score],
    [[107],'',t('Accept a candidate','接受候选路线'),t('Keep a shorter or equal tour. Relocate mode also occasionally keeps a slightly longer tour close to the record.',
      '接受更短或等长的路线。重定位模式有时也允许接近最优记录、但稍长的回路。'),score],
    [[108],'',t('Return to the best','回到当前最优'),t('In mode 3 one draw out of fifteen restores the best tour for the next iteration.',
      '模式 3 每轮有十五分之一的机会以当前最优路线开启下一轮。'),score],
    [[111],'',closed,final,score],
    [[112],'',print,t('The solver prints each zero-based city ID in order. The map follows that output, closing the loop when the program writes a newline.',
      '求解器按顺序输出从零编号的城市。地图跟随输出推进，换行时闭合路线。'),(a,b,c,d)=>d?t('Return','返回')+' · '+a:'#'+c+' → '+a]
  ]);
  return make([
    [[204],'',t('Set the budget','设定预算'),t('n counts customers, k the available trucks and Q the capacity per truck. Every savings edge, insertion, local move and customer score consumes budget.',
      'n 是客户数，k 是车辆数，Q 是单车容量。每个合并候选、插入位置、局部移动和客户评分都消耗预算。'),(a,b,c)=>'n '+a+' · k '+b+' · Q '+c],
    [[211],'',t('Start or repair','重启或修复'),t('Restart always rebuilds from the depot. Repair usually modifies the current solution and starts over with probability 1/8 after the first valid plan.',
      '重启法每轮重新构造。修复法得到首个可行解后，通常局部调整，每轮有八分之一的概率重启。'),style],
    [[54],'savings',t('Separate trips','逐客往返'),t('Initially every customer has a separate trip from the depot. These are fragments to combine before dispatch.',
      '起初每个客户都单独从仓库往返一次。它们是准备合并的初始片段。'),a=>a+t(' trips',' 趟')],
    [[62],'savings',t('Sort by savings','按节省量排序'),t('Rank pairs by how much distance a direct connection could save. The first pass uses the standard Clarke–Wright rule. Later attempts vary the weights.',
      '根据直接连接可能节省的路程对客户对排序。首轮使用标准 Clarke–Wright 规则，后续尝试会改变权重。'),(a,b,c)=>'λ '+a+' · '+c+t(' pairs',' 对')],
    [[72],'savings',t('Merge two routes','合并路线'),t('Join the two endpoints when both routes fit in one truck. Keep the depot on the outside.',
      '如果两条路线的货物可装进一辆车，则将两个端点相连，仍从仓库出发和返回。'),(a,b,c,d)=>a+' ↔ '+b+' · '+d],
    [[79],'savings',t('Keep heavy trips','保留重载路线'),t('Keep k routes with the most cargo. The remaining customers wait for reinsertion.',
      '保留载货量最高的 k 条路线，其余客户等待重新插入。'),(a,b)=>a+t(' kept · ',' 条 · ')+b+t(' out',' 待插')],
    [[48],'insert',t('Reinsert a stop','插回站点'),t('Try every insertion position. Add the distance change and a penalty for excess load. The chosen trip can be temporarily overloaded before repair.',
      '遍历所有插入位置，将新增路程与超载惩罚相加。在修复前，某辆车可能暂时超载。'),(a,b,c)=>a+' → T'+(b+1)+' #'+(c+1)],
    [[81],'savings',t('Complete assembly','完成初始构造'),t('All customers have been assigned. The solver can now repair or shorten these routes.',
      '所有客户已分配，接下来修复或缩短初始路线。'),len],
    [[156],'shake',t('Find a neighborhood','选择邻域'),t('Pick a random customer and the number of stops to reconsider.',
      '随机选一个中心客户，决定本次重排的站点数。'),(a,b)=>'v '+a+' · '+b],
    [[163],'shake',t('Remove nearby stops','移除附近站点'),t('Temporarily remove the selected cluster. The unassigned stops remain visible on the map.',
      '临时移除选中的一簇客户。地图仍保留这些未分配的站点。'),(a,b)=>'−'+b],
    [[165],'shake',t('Rebuild the cluster','重建局部路线'),t('Shuffle the customer order before reinsertion to try a new combination.',
      '将移出的客户打乱后再插入，探索新组合。'),(a,b)=>'+'+b],
    [[212],'',t('Get a candidate','取得候选方案'),t('Use the merged routes or the repaired neighborhood as the starting plan for local search.',
      '将合并路线或局部修复后的结果交给局部搜索。'),style],
    [[92,95,97,101],'descend › Move::apply',t('Change route order','修改路线顺序'),t('A move can reverse part of a route, relocate one stop, exchange two stops or swap route tails. The map highlights changed connections.',
      '一次移动可翻转一段、重插一站、交换两站，或对换两条路线的尾部。地图高亮改动的连接。'),(a,b,c,d,e)=>move([92,95,97,101].indexOf(e.line)+1)+' · T'+(a+1)+' → '+(b+1)],
    [[151],'descend',t('Apply the best move','执行最佳移动'),t('Each candidate includes a load penalty. Apply the move that reduces this penalized cost the most.',
      '每个候选都计入超载惩罚。执行使带惩罚代价下降最多的移动。'),(a,b)=>move(a)+' · Δ '+b],
    [[146],'descend',t('End a pass','结束本轮'),t('No improving move remains at this penalty. A later pass may use a higher penalty.',
      '当前惩罚下没有发现更优移动，后续可能使用更高的超载惩罚。'),a=>'pen = '+a],
    [[214,216],'',t('Repair overloads','修复超载'),t('An optional low penalty allows exploration. The final pass uses a penalty of 1,000 per excess unit.',
      '可选的低惩罚允许探索。最后一轮对每单位超载加 1,000 惩罚。'),(a,b,c,d,e)=>e.line===214?'pen ≤ 4':'pen = 1000'],
    [[217],'',t('Score the plan','计算方案代价'),t('Sum every depot-to-depot route. The cost function rejects empty and overloaded routes.',
      '累加每辆车自仓库出发并返回的总里程。空车或超载路线会使方案无效。'),score],
    [[222],'',best,record,score],
    [[224,225],'',t('Select the next plan','选择下一轮方案'),t('Repair may keep an improved or occasionally slightly worse plan. It also sometimes goes back to the incumbent best.',
      '修复法接受改进方案，偶尔接受略差方案，也会随机返回历史最优方案。'),score],
    [[229],'',closed,final,score],
    [[230],'',print,t('One printed row corresponds to one truck. A customer ID marks a delivery. The newline closes the trip at depot 0. The map follows this output order. Vehicle speed is illustrative.',
      '输出一行对应一辆车。每输出一个客户编号，地图演示一次配送。换行表示返回仓库 0。车辆速度仅用于展示。'),(a,b,c,d)=>'T'+(b+1)+' · '+(d?t('Depot','仓库'):'#'+c+' → '+a)]
  ]);
}
