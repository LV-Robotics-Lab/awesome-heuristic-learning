const steps=[
 [352,'Start and goal','起终姿态','Each pose contains seven joint angles per arm, in radians. The two rings mark the final gripper positions. A successful motion must match all fourteen angles.','每个姿态包含两臂各七个关节的角度，单位是弧度。圆环标出两侧夹爪的目标位置。终点要匹配全部十四个关节角。'],
 [35,'Build the shelf','建立货架','Each obstacle has a centre, three axes and three size fields. The last field distinguishes shelf panels from rounded objects. VAMP sorts them for collision checks.','每件障碍物用中心、三个轴和三个尺寸描述。最后一个尺寸能区分层板和圆头物件。VAMP 排序后再检查碰撞。'],
 [355,'Restart sampling','重置采样器','This resets a Halton sequence. The same query starts with the same sequence of trial joint angles.','重置 Halton 序列。同一个问题会从相同的候选关节角序列出发。'],
 [48,'Add room','加余量','Expand the obstacles by 0.7 mm initially. This asks the solver to leave a small gap along the way.','初始时把障碍物向外扩 0.7 毫米，给路径留一点间隙。'],
 [49,'Check both ends','检查起点和终点','Keep the padding if both endpoint poses still fit. Otherwise divide it by four and retry. After three failures use the original geometry.','起点和终点都能放下才保留余量。否则把余量缩到四分之一，三次都失败就用原始尺寸。'],
 [313,'Can both move directly?','双臂能直接到达吗','Interpolate all joint angles together. If VAMP rejects the move, the red lines show the attempted paths. The viewer samples the segment again to locate a collision.','同时插值全部关节角。若 VAMP 拒绝这条边，红线表示尝试的路线。显示器会独立加密采样，定位碰撞姿态。'],
 [315,'Move one arm first','先动一侧','Try a pose with one arm at its goal and the other at its start. A failed search can bring execution here again in the opposite order.','把一侧手臂设成终点，另一侧停在原位。搜索失败会回到这里，尝试相反顺序。'],
 [316,'Does that pose fit?','检查中转姿态','Checking a zero-length edge tests a single pose. An invalid intermediate pose rules out this order before searching for any path.','长度为零的边只检查一个姿态。中转姿态若发生碰撞，就不再尝试这个顺序。'],
 [169,'Grow two trees','从两端建树','One search tree starts at each end. Single-arm searches get a budget of 8,192. A final search can move all 14 joints together.','在当前子问题的两端各建一棵树。单臂搜索的预算是 8,192。最终兜底搜索可以同时动十四个关节。'],
 [170,'Test this shortcut','检查子路径直连','The two roots may already have a clear connection. Then the path between them needs just two poses.','若两棵树的根能直接连通，子路径就只需两个姿态。'],
 [187,'Draw a sample','取样','Read the first proposal from the sampler for this search. This pose is a target for exploration and can itself be in collision.','显示本次搜索从序列中取出的第一个候选点。它只提供探索的方向，也可能发生碰撞。'],
 [188,'Bias the moving arm','约束活动臂','On six out of eight draws, perturb a point between the endpoints. Give the shoulder and elbow more freedom than the wrist.','每八次取样有六次在两端之间取点并扰动。肩和肘允许的变化比手腕更大。'],
 [189,'Bias both arms','引导双臂','In a joint search the first hint starts near the midpoint of both poses. It bends both elbows and perturbs the shoulders more than the wrists.','联合搜索的首个引导点靠近两端姿态的中点。两肘弯曲，肩部扰动比腕部更大。'],
 [194,'Freeze seven angles','固定七个角','Copy the stationary arm from the start pose, so sampling can only change the moving arm.','从起点复制另一侧的七个关节角，保证采样只改变活动臂。'],
 [198,'Find the closest branch','寻找最近分支','Find the node closest to the sample in joint space. The distance is measured in joint angles, not metres between grippers.','在关节空间中找最近的已有节点。距离按关节角变化计算，单位为弧度。'],
 [201,'Limit the step','限制步长','Move from the closest node toward the proposal. Limit how far one extension can go before checking collisions.','从最近节点朝采样点前进一步，按最大步长截断，再检查碰撞。'],
 [202,'Reject an extension','拒绝扩展','The edge failed a collision test. The start node is marked blocked to discourage repeated long attempts from it.','这段路没通过碰撞检查。起始节点被标记，之后会减少从它出发的长距离探索。'],
 [203,'Keep the new node','保留新节点','The new edge fits. Save the new pose and its parent so the search can reconstruct the path later.','这段路通过检查。保存新姿态及其父节点，供稍后回溯路径。'],
 [209,'Connection blocked','反向连接受阻','The other tree tried to grow back toward the new node. Stop this connection at the first edge that fails.','另一棵树尝试朝新节点生长。遇到第一条没通过的边时停止这次连接。'],
 [218,'Extend the other tree','扩展另一棵树','Store a partial connection and continue toward the join. Later calls can start from this newly reached point.','保留已连通的部分，继续靠近汇合点。后续搜索可以从新到达的节点出发。'],
 [216,'Join the branches','合并两棵树','The fronts met. Trace parents on both sides and put the reconstructed path in start-to-goal order.','两侧汇合。沿两边的父节点回溯，按起点到终点的顺序拼出路径。'],
 [221,'Search exhausted','耗尽本次预算','No path was found in this search. The caller may still try another arm order or the joint search.','这次搜索没找到路。上层仍可换手臂顺序或尝试双臂联合搜索。'],
 [317,'First route','第一段路径','Keep the first arm’s candidate route if it reached the mixed pose. Empty output sends the search back to the arm order.','若第一只手臂到达中转姿态，就保留候选路径。输出为空时尝试另一个顺序。'],
 [319,'Second route','第二段路径','Hold the first arm at its goal and try to bring the second arm there as well.','第一只手臂保持在目标姿态，给第二只手臂找一条通向目标的路径。'],
 [116,'Shorten a detour','缩短绕路','With three or more poses, try cutting corners and then recheck the result at a finer sampling resolution.','路径有三个以上姿态时，尝试切掉绕路，再以更细间隔检查。'],
 [93,'Skip waypoints','跳过路点','Try the farthest reachable waypoint. When the shortcut fails, halve the index gap and try again.','尝试直接跳到最远的路点。若直连失败，就把索引间隔减半再试。'],
 [110,'Smooth a bend','抚平弯折','Remove a point when its neighbours can connect. Otherwise move it toward the straight route if both new edges pass. Reverse direction for the next pass.','相邻两段可以拉直时就移除中间点。否则尝试把它移向直线，确保两段都能通行。下一轮从另一端开始。'],
 [113,'Restore path order','恢复路径方向','After three alternating passes, restore the order of the input path.','交替执行三轮后，恢复传入路径的方向。'],
 [55,'Fine check failed','细查未通过','An edge failed the planner’s denser check. The caller may fall back to a more conservative shortcut or to sequential arm movement.','一段路径没通过更密集的检查。上层会尝试更保守的简化，或让两臂依次移动。'],
 [56,'Fine check passed','通过细查','VAMP accepted every edge in this candidate path at the planner’s finer resolution.','在规划器指定的更细分辨率下，VAMP 接受了这条候选路径的所有边。'],
 [306,'Merge progress marks','合并进度点','Give each arm a progress coordinate from zero to one along its own path. Combine all distinct progress values.','把每只手臂沿自身路线的累计距离转成零到一的进度，再合并两组不同的进度点。'],
 [308,'Move together','同步动作','At each progress value, interpolate each arm on its own route. Pair the two sets of seven angles. The two arms could still collide.','在各个进度点分别沿原路径插值，合并成十四个关节角。两臂同步运动时仍可能彼此碰撞。'],
 [325,'Accept synchrony','接受同步路径','The two arms can move at the same time. Return the checked joint path.','两只手臂同步运动通过检查，返回联合路径。'],
 [328,'Try one at a time','尝试依次运动','When the simultaneous route fails, keep the original order. Only one arm moves at a time.','同步路线失败时，按原来规划的顺序依次移动手臂。'],
 [229,'Inspect shoulder pitch','检查肩部俯仰','Test whether the shoulder has to leave a steep initial pose. This recovery search is also tried in reverse from the goal.','判断肩部是否需要离开过陡的起始姿态。从终点反向也会尝试这个过程。'],
 [233,'Straighten an elbow','伸直一侧肘部','Set the elbow angle to zero as a possible start for a local search. This uses one budget unit.','尝试把肘关节角设为零，作为局部搜索的起点。此处用掉一个预算单位。'],
 [249,'Retrace an exit','回溯脱困路径','Once the shoulder has turned far enough, collect the parent poses back to the initial position.','肩部转到所需角度后，沿父节点回溯到起点。'],
 [269,'No exit found','未能脱困','This local search did not find a way out. Other searches can still try.','这个局部搜索未找到出口，其他分支仍可继续。'],
 [338,'Join the exits','拼接脱困路径','Combine the two short end motions with a route connecting their free ends.','在两端的短路径之间搜索，再拼成完整的路径。'],
 [342,'Search all 14 joints','联合搜索十四个关节','Use the remaining budget for a coupled search. Both arms can move in every proposal.','把剩余预算交给双臂联合搜索。每次候选扩展都能同时移动两只手臂。'],
 [373,'Count search work','汇总搜索开销','Each tree search charges the larger of its sample count and total nodes. The budget also includes local recovery attempts.','每次建树按采样数和两树节点总数的较大者计费，另计局部脱困搜索的开销。'],
 [379,'Planner output','规划器输出','The C++ program returns the number of waypoints it wrote. Each contains fourteen angles. It does not set a motor speed.','C++ 程序返回写出的路点数。每个路点包含十四个关节角。程序没有指定电机速度。'],
 [22,'No path','未找到路径','The planner returned no usable path. The viewer leaves the robot at its last inspected pose.','规划器没有返回可用路径，画面停在上次检查的姿态。','audit.cpp'],
 [50,'Rejected in the viewer','独立核验未通过','A new check on the original obstacles rejected an interpolated pose. The player stops at that pose.','用原始障碍物重新检查时发现一个不合格的插值姿态。画面停在那里。','audit.cpp'],
 [59,'Independent check','独立核验','The viewer checks joint limits, endpoints and samples along every edge, at most 1/320 rad apart in joint space. It uses the same VAMP collision model without added padding.','页面另查关节范围、起终姿态，并沿每条边以最多 1/320 弧度的间距插值。使用相同的 VAMP 碰撞模型和未扩大的障碍物。','audit.cpp'],
 [26,'Follow the path','沿路径移动','The viewer interpolates the checked joint angles at constant joint-space speed over eight display seconds. The shelf stays fixed. This is kinematics without torque or dynamics simulation.','页面在八秒的展示时间内沿关节空间等速插值，货架保持不动。这是运动学展示，不模拟力矩和动力学。','travel.js']
];
export const lines=t=>steps.map(([n,a,b,c,d,f])=>[n,t(a,b),t(c,d),f||'baxter.cpp']);

export function display(t,pos,s){
  const {x,mark:m,p,report}=s;
  const number=p?.length/14,pts=number+' '+t('poses','个姿态');
  const arm=k=>k<0?t('both arms','双臂'):k?t('right','右臂'):t('left','左臂');
  const checks=n=>n.toLocaleString('en-US')+' '+t('checks','次检查');
  const good=m?t('clear','可行'):t('blocked','受阻');
  const used=k=>t('budget used ','已用预算 ')+k.toLocaleString('en-US');
  switch(pos){
    case 352:return 'q[14] → q[14]';
    case 35:return m+' '+t('obstacles','件障碍物');
    case 355:return t('Halton · reset','Halton · 重置');
    case 48:return (1000*x).toFixed(4)+' mm';
    case 49:return good+' · '+(1000*x).toFixed(4)+' mm';
    case 313:return good+(s.contact?.hit?' · '+(s.contact.fraction*100).toFixed(1)+'%':'');
    case 315:return arm(m)+' '+t('first','先动');
    case 316:return arm(x)+' · '+good;
    case 169:return arm(m)+' · '+x.toLocaleString('en-US');
    case 170:return arm(x)+' · '+good;
    case 187:case 188:case 189:case 194:return arm(m);
    case 198:case 201:return (pos===198?'d = ':'h = ')+x.toFixed(4)+' rad';
    case 202:case 203:case 209:case 218:return t('tree ','树 ')+m+' · '+t('draw ','采样 ')+x;
    case 216:return pts+' · '+t('draw ','采样 ')+x;
    case 221:return arm(m)+' · '+x+' '+t('draws','次采样');
    case 317:case 319:case 249:return arm(m)+' · '+pts;
    case 110:return m+'/3 · '+pts;
    case 55:return t('edge ','边 ')+m;
    case 56:return pts+' · '+t('resolution ','分辨率 ')+m;
    case 306:return m+' '+t('knots','个进度点');
    case 229:case 233:case 269:return arm(m)+' · '+used(x);
    case 342:return x+' '+t('remaining','剩余');
    case 373:return used(m);
    case 22:return used(s.used);
    case 50:case 59:return checks(report.checks)+' · '+report.length.toFixed(3)+' rad';
    case 26:return s.frame+'/'+s.total+' · '+s.d.toFixed(3)+' rad';
    default:return pts;
  }
}
