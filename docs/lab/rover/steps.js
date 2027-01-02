const tau=2*Math.PI;
export const fixed=(x,n=1)=>Number.isFinite(x)?x.toFixed(n):'—';
const pct=x=>fixed(x*100)+'%', deg=x=>fixed(x*360/tau)+'°',xy=(x,y)=>fixed(x)+', '+fixed(y)+' cm';
export const motor=(w,v)=>fixed(w,2)+' PWM · '+fixed(v)+' cm/s';
export const fileOf=n=>n<0?'sim/sim.go':n>2000?'policy/hybrid.go':'policy/v20.go';
export const placeOf=n=>Math.abs(n)%2000;
export const fileName=n=>fileOf(n).split('/')[1];
export const branches=new Set([1290,1296,1299,1314,1348,1350,1358,1360,1373,1382,1384,1404,1411,1417,1450,1452,1488,1565,1577,1600,1637,1763,1810]);
const rotL=[1314,1350,1384,1452],rotR=[1348,1382,1450];
export const paused=n=>[1290,1411,1417].includes(n);
export function stopAt(s,n){
  if(n===-341||n===-334)return s('Contact','发生碰撞');
  if(paused(n))return s('Yield','等待让行');
  if(n===1565)return s('Localize','定位');
  if(n===1314)return s('Scan','转身扫描');
  if(rotL.includes(n)||rotR.includes(n))return s('Align','对准');
  if([1577,1600,1637,1763,1358].includes(n))return s('Back up','倒车');
  if([1373,1404].includes(n))return s('Replan','重新规划');
  if(n===1296||n===1299)return s('Stop','停车');
  if(n===1488||n===1810)return s('Drive','行驶');
  return s('Observe','观测');
}

// Present each recorded occurrence, including the two possible obstacle checks.
// Loop probes summarize one completed computation at the indicated Go line.
export function stack(n){
  const root='RunEpisode',step=root+' › Step',curve=step+' › curveStep';
  let owner=root,callee='';
  if(n>2000){owner=curve+' › PlanCurvePolicy';if([2195,2198,2202].includes(n))callee='planHybridPoses'}
  else if(n>0&&n<1200){owner=step+' › update';if(n===863)callee='predictRow';if(n===960)callee='resample'}
  else if(n===1520)owner=curve+' › dynamicObstacle';
  else if(n>=1260&&n<1490){owner=curve;if(n===1334)callee='PlanCurvePolicy';if(n===1266)callee='dynamicObstacle'}
  else if(n>0){
    owner=step;
    callee=({1524:'update',1581:'curveStep',1631:'planHybridClear',1645:'planPath'})[n];
  }else callee=({'-275':'observe','-277':'Step','-339':'Clearance'})[n];
  return {owner,calls:callee?[{path:owner+' › '+callee,n:1}]:[]};
}
export function value(op,t){
  const [n,a,b,c,d,e,f,g]=op;
  switch(n){
    case -275:return fixed(a)+'°/s · '+t('row ','行高 ')+(b<0?'—':fixed(b,3));
    case -277:return 't = '+fixed(a)+' s';
    case -278:case -280:case 1488:case 1583:case 1810:return motor(a,b);
    case -305:case -320:return xy(a,b)+' · '+deg(c);
    case -329:case -334:return t('person ','行人 ')+fixed(a)+' cm';
    case -339:case -341:return t('edge ','边缘 ')+fixed(a-28)+' cm';
    case 1524:case 960:return a+t(' particles',' 个粒子');
    case 819:return 'ω = '+fixed(b,2)+'°/s';
    case 863:return '#'+a+' · '+xy(b,c)+' · log L '+fixed(d);
    case 954:return 'σ '+fixed(a)+' cm · '+fixed(b)+'° · '+pct(c);
    case 959:return fixed(a)+' < '+b+' → '+(a<b);
    case 962:case 1581:return xy(a,b)+' · '+deg(c);
    case 1260:return fixed(a)+' cm';
    case 1520:return a+' ≥ 3 → '+(a>=3);
    case 1266:return a+t(' consecutive',' 次连续');
    case 1290:return a?t('clear since ','清空始于 ')+fixed(a)+' s':t('hold','保持停车');
    case 1304:case 1547:return pct(a)+' · '+fixed(b)+' cm · '+fixed(c)+'°';
    case 1314:return fixed(a)+'°';
    case 1334:return xy(a,b);
    case 1335:case 2196:case 2199:return a+t(' poses',' 个姿态');
    case 1370:return 'i = '+a+' · '+fixed(b)+' cm';
    case 1382:case 1384:case 1450:case 1452:return deg(a);
    case 1436:return fixed(a)+' cm · '+deg(b)+' → '+deg(c);
    case 1439:return fixed(a)+'° → '+deg(b);
    case 1441:return deg(a);
    case 1456:return [e*b,f*c,g*d].map(x=>fixed(x,3)).join(' + ').replaceAll('+ -','− ')+' = '+fixed(a,3);
    case 1457:return fixed(a,3)+' PWM';
    case 1478:return '['+a+'] '+fixed(b,3)+' → '+fixed(c)+' cm/s';
    case 1532:return 'stage '+a;
    case 1565:return 't < '+fixed(a)+' s';
    case 1577:return fixed(a,2);
    case 1604:return 'L '+fixed(a)+' · R '+fixed(b)+' · '+fixed(c,3);
    case 1631:case 1645:return xy(a,b)+' · '+c+t(' points',' 个点');
    case 1685:return deg(c)+' → '+fixed(d,1)+' PWM';
    case 2195:case 2198:case 2202:return fixed(a)+' cm';
    case 2204:return 'nil';
  }
  if(a!=null)return fixed(a)+' cm/s';
  if(rotL.includes(n))return motor(190,0);
  if(rotR.includes(n))return motor(110,0);
  if([1358,1600,1637,1763].includes(n))return motor(150,-5);
  if(n===1360)return t('fallback','后备路径');
  return motor(150,0);
}


export function tip(n,t){
  if(n<0){
    if(n===-275)return t('Read 61 floor boundaries from a 64° field of view, plus yaw rate and the target bearing and width when visible. The room view shows ground truth for inspection.','读取 64° 视场内 61 个地面分界点、转动角速度和可见目标的方位与视角。房间全景中的真实坐标只用于核对。');
    if(n===-277)return t('Pass this observation into the controller. It knows the fixed map and the requested destination.','只把本次观测传给控制器。它已知固定地图和目的地。');
    if(n===-278)return t('Receive the requested steering and speed before the simulator limits either.','读取控制器返回的转向和速度，此时仿真器还没有限幅。');
    if(n===-280)return t('Limit steering to 110–190 and speed to ±10 cm/s. The motor panel shows these commands. Bias and speed loss are applied in the simulator.','将转向限制在 110–190，速度限制在 ±10 cm/s。面板显示限幅后的指令，偏差和速度损失由仿真器施加。');
    if(n===-305)return t('Zero speed and full steering rotate the vehicle by 2.5° in place. The simulator returns directly to the next observation.','速度为零且打满方向时原地转 2.5°。原仿真器随后直接进入下一轮观测。');
    if(n===-320)return t('Integrate one 100 ms step. Speed and steering curvature determine the new pose. The dots still show the observation that caused this motion.','用速度和转向曲率把车推进 100 毫秒。观测点仍显示引发这次运动的那一帧。');
    if(n===-329||n===-334)return t('The simulator checks the two centres after motion. The car radius is 28 cm and the person radius is 15 cm. The policy never receives these coordinates.','仿真器在移动后检查圆心间距。车身半径 28 厘米，行人半径 15 厘米。控制器读不到行人坐标。');
    return t('Subtract the 28 cm footprint radius from the distance to the nearest wall or piece of furniture. A negative margin ends this leg.','到最近墙面或家具的距离减去车身半径 28 厘米就是净间隙，小于零则本段结束。');
  }
  if(n>2000||n===1334||n===1335)return t('Search for a sequence of poses to the next waypoint. First try a 33 cm clearance, then relax the margin or arrival angle if necessary.','搜索通往下一路点的姿态序列。先尝试保留 33 厘米中心间距，失败后再放宽间距或抵达方向。');
  if(n===1524||n===819)return t('Move the candidate poses using the previous command and this yaw measurement. Each candidate represents a possible location and heading.','用上次的动作和本次转动读数推进候选姿态。每个粒子代表一种可能的位置和朝向。');
  if(n===863)return t('Project the map from each candidate. The blue dots show the candidate with the largest measurement likelihood. A skipped column has no blue dot.','从每个候选姿态投影地图。蓝点显示观测似然最高的粒子的投影。跳过的列不画蓝点。');
  if(n===954||n===962)return t('Combine likely poses to estimate the car’s position and heading. The mint outline marks the estimate, the solid vehicle marks the simulator pose.','组合高权重粒子估计位置和朝向。薄荷色轮廓是估计姿态，实体小车是模拟器中的真实姿态。');
  if(n===959||n===960)return t('Resample if the effective number of particles falls below half the population. The room shows 36 sampled particles from before resampling.','有效粒子数不足总数一半就重新采样。房间中展示重采样前按等间隔抽取的 36 个粒子。');
  if(n===1260)return t('Measure the range from the estimated pose. The simulator judges arrival separately using the true centre and a 10 cm tolerance.','由估计姿态计算到目标的距离。仿真器用真实车身中心单独判定是否进入 10 厘米目标区。');
  if(n===1520||n===1266)return t('Look for columns where the floor ends much closer than the static map predicts at the estimated pose. Three hits trigger one detection. Two detections in sequence can stop the car.','从估计姿态推算静态地图中地面的尽头，寻找观测中明显更近的列。至少三列算一次检测，连续两次检测会触发停车。');
  if(paused(n)||n===1404)return t('Wait for the unexpected obstacle to clear, then plan again. The policy can yield without classifying a person.','停车等待地图外障碍消失，再重新规划。不需要先识别出行人类别。');
  if(n===1314||n===1304||n===1547||n===1565)return t('While uncertainty is high, the car can wait or turn to bring different walls into view. The decision uses particle mass and position and heading spread.','定位不确定时，可先停车或转身观察不同的墙面。依据是粒子权重占比、位置和朝向的分散程度。');
  if(n===1456||n===1457)return t('Combine the current heading error, its accumulated value and its rate of change. Clamp the result before converting to steering ticks around 150.','将当前朝向误差、累积误差和误差变化率加权相加。结果限幅后换算为以 150 为中心的转向指令。');
  if(n===1436||n===1370||n===1441)return t('Locate the nearest point on the route. Correct the tangent for lateral error and compare the desired heading with the estimate.','找到轨迹上最近的点，用横向偏差修正切线方向，再跟估计的车头朝向相比较。');
  if(n===1439)return t('Use the visible target bearing to refine the desired heading.','用可见目标相对车头的方位修正朝向。');
  if(n===1581||n===1583||n===1488||n===1360)return t('Try the curve follower. If it handles this observation, its steering and speed go back to the simulator. Otherwise a fallback takes over.','尝试跟随曲线。若该分支接管，转向与速度会返回仿真器。否则继续执行后备策略。');
  if(n===1532||n===1631||n===1645||n===1685)return t('Advance the waypoint planner and aim for a point ahead on the path.','更新路点规划，朝路径前方的瞄准点转向。');
  if(branches.has(n))return t('This branch ends with a command. The simulator interprets speed zero with centred steering as a stop and full lock as a turn in place.','这条分支返回动作。速度为零时，方向居中表示停车，打满方向表示原地转动。');
  return t('Apply the speed limit selected by this branch. Check the original condition above this line to see what triggered it.','使用当前分支决定的限速。打开原始代码可查看本行上方触发限速的条件。');
}
