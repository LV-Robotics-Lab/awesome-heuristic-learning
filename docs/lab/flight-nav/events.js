const labels={
  start:['Begin tick','开始控制周期'],state:['Read flight state','读取机体状态'],reset:['Reset memory','清空策略记忆'],
  compute:['Call the pilot','调用飞控'],setpoint:['Track the setpoint','跟踪控制目标'],force:['Compute thrust','计算合力'],
  mix:['Command four rotors','计算四路指令'],plant:['Integrate 2 ms','推进 2 毫秒'],scan:['Collect LiDAR hits','收集雷达回波'],
  grid:['Inflate occupied cells','膨胀占用栅格'],image:['Render depth','渲染深度图'],obstacles:['Add moving columns','叠加移动柱'],
  advance:['Read the new speed','读取新速度'],sphere:['Check fixed obstacles','检查静态碰撞'],sweep:['Test moving columns','检查移动柱'],
  goal:['Check goal radius','检查到达半径'],finish:['End tick','完成控制周期'],relative:['Vector to goal','指向终点的向量'],
  slab:['Group by bearing','按方位分组'],circle:['Fit a cylinder','拟合圆柱'],remember:['Update obstacle memory','更新障碍记忆'],
  bias:['Choose a side','计算横向偏好'],choose:['Try velocity commands','试算速度指令'],score:['Score one path','评估一条候选路径'],
  ref:['Return control','返回控制目标'],track:['Update tracks','更新运动轨迹'],route:['Plan a path','规划航线'],aim:['Choose a waypoint','选择航点'],
  age:['Age obstacle tracks','移除过期记录'],horizon:['Read the horizon','读取视平线处像素'],vertical:['Check vertical slices','检查垂直切片'],
  survey:['Decide how far to scan','判断扫视范围'],side:['Bend the route','修正侧向路径'],sample:['Test three speeds','测试三档速度'],
  velocity:['Choose velocity','选择速度'],yaw:['Adjust heading','调整航向'],accel:['Request acceleration','计算期望加速度'],
  pan:['Scan before moving','起飞前扫视'],coastCheck:['Test the direct path','检查直线路径'],
  position:['Read position','读取位置'],climb:['Check height band','检查高度范围'],lead:['Preview a position','计算前瞻位置'],
  lookahead:['Look ahead','预测前方位置'],rawCmd:['Compute feedback','计算反馈量'],brake:['Brake for clearance','为避免碰撞制动'],
  protect:['Limit the command','限制指令'],stride:['Sample pixels','采样深度图'],surveying:['Check scan mode','是否扫视'],
  escapeGoal:['Choose a new destination','选择目标机航点'],escapeScan:['Scan for the target drone','目标机扫描'],
  escapeCommand:['Compute evasive motion','计算目标机动作'],tape:['Record target pose','记下目标机位置'],escape:['Update the target','更新目标机'],
  mapDelta:['Count new map cells','统计新增栅格'],trackingRef:['Request pursuit','请求追踪动作'],detect:['Queue a detection','检测结果入队'],
  localMap:['Scan local terrain','扫描局部地形'],sight:['Project the target','投影目标机'],filter:['Update the filter','更新滤波器'],
  visible:['Count visible frames','统计可见帧'],limit:['Limit the command','限制指令'],avoid:['Check both clearances','检查两种净空'],
  crash:['Identify collision','确定碰撞类型'],measurement:['Read delayed estimate','读取延迟后的估计'],innovation:['Estimate acceleration','估计目标加速度'],
  correction:['Correct target position','校正目标位置'],predict:['Extrapolate target','外推目标位置'],estimatePos:['Use target estimate','使用位置估计'],
  pursuit:['Close the gap','控制跟随距离'],crosswind:['Steer sideways','计算横向调整'],patch:['Find nearby obstacles','筛选附近障碍'],
  sightline:['Check future sight line','检查未来视线'],recover:['Restore line of sight','设法恢复视线'],arc:['Preview a pursuit step','预演追踪'],
  surveyClock:['Check scan interval','检查扫描间隔'],rays:['Read ray endpoints','读取射线端点'],newVoxels:['Collect changed cells','提取变化栅格'],
  threshold:['Check 95% coverage','检查覆盖率'],explored:['Stop exploration','结束探索'],timeUp:['Reach time limit','到达时限'],
  surveyRef:['Request exploration','请求探索动作'],limitedPos:['Limit the position step','限制位置步幅'],limitedVel:['Limit speed and thrust','限制速度与加速度'],
  limitedYaw:['Limit yaw rate','限制偏航角速度'],jerk:['Accumulate jerk','累计加加速度'],crashCheck:['Check clearance','检查净空'],
  local:['Use local coordinates','切换局部坐标'],memory:['Update the map','更新地图'],planTick:['Check planning interval','检查规划间隔'],
  feedback:['Compute feedback','计算反馈'],toward:['Steer toward a waypoint','朝航点运动'],thrust:['Compensate drag','补偿阻力'],
  swing:['Sweep the heading','航向扫掠'],nextPlan:['Set next planning tick','指定下次规划时刻'],scout:['Advance the guide point','推进引导点'],
  filtered:['Smooth the guide point','平滑引导点']
};
export const label=(t,k)=>t(...(labels[k]||['Ready','就绪']));
export const status=(t,task,n)=>{
  if(n===1)return task===3?t('95% mapped','覆盖 95%'):t('Goal reached','到达终点');
  if(n===2)return t('Collision','碰撞');
  if(n===3)return task===1?t('20 s complete','完成 20 秒'):t('Time limit','到达时限');
  return '';
};
const num=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
export const vec=(a,size=3,d=2)=>Array.from(a.subarray(0,size),x=>num(x,d)).join('  ');
export function describe(e,t){
  const [a,b,c,d]=e.v,fmt=e.def.fmt;
  switch(fmt){
    case 'time':return num(a,3)+' s';
    case 'step':return a+'/10  ·  '+num(b)+' m/s';
    case 'tick':return num(a,3)+' s'+(b?' · '+status(t,e.def.file==='tracking.cpp'?1:e.def.file==='exploration.cpp'?3:0,b):'');
    case 'vector':return vec(e.v)+' N';
    case 'xy':return vec(e.v,2);
    case 'xyz':return vec(e.v);
    case 'rpm':return vec(e.v,4,0);
    case 'scan':return a+'  ·  '+b+' m';
    case 'int':return String(a);
    case 'pair':return num(a,Number.isInteger(a)?0:2)+'  ·  '+num(b,Number.isInteger(b)?0:2);
    case 'limits':return num(a)+' m/s  ·  '+num(b)+' m/s²';
    case 'score':return '#'+a+'  '+num(b,3)+(d?'  ★':'');
    case 'pan':return (a?t('Wide','大范围'):t('Narrow','小范围'))+'  '+num(b)+' / '+num(c)+' m';
    case 'target':return a+'  ·  '+vec(e.v.subarray(1));
    case 'sight':return !a?t('Outside view','视野外'):!b?t('Occluded','被遮挡'):num(c,1)+', '+num(d,1)+' px';
    case 'detection':return (a?t('Sent','已发送'):b?t('Lost','随机丢包'):t('No detection','未检出'))+'  ·  '+num(d)+' m';
    case 'estimate':return a?(b?t('New','有更新'):t('Predicted','预测'))+'  ·  '+num(c*1000,0)+' ms':t('No estimate','无有效估计');
    case 'ratio':return a+' / '+b;
    case 'clip':return (a?t('Clipped','限幅'):t('Kept','未限幅'))+'  '+num(b)+' rad';
    case 'margins':return num(a,3)+' / '+num(b,3)+' m';
    case 'pass':return '#'+a+'  ·  '+num(b,2)+' s  ·  '+num(c)+' m';
    case 'coverage':return a+' / '+b+'  ·  '+num(c)+'%';
    case 'passVector':return '#'+a+'  ·  '+vec(e.v.subarray(1));
    default:return num(a,3)+(e.key==='goal'?' m':'');
  }
}

export function owner(e,task,tick){
  const {file,fn}=e.def;
  const name=fn.replace(/^LiDARPolicy/,file.endsWith('_perf.hpp')?'PerfLiDARPolicy':'LiDARPolicy')
    .replace(/^DepthPolicy/,file.endsWith('_perf.hpp')?'PerfDepthPolicy':'DepthPolicy')
    .replace(/^HLPolicy/,file.endsWith('_perf.hpp')?'PerfHLPolicy':'HLPolicy')
    .replace(/^ExplorationPolicy/,file.endsWith('depth_compact.hpp')?'CompactDepthExplorer':
      file.endsWith('depth_perf.hpp')?'DepthExplorer':file.endsWith('lidar_perf.hpp')?'PerfExplorer':'ExplorationPolicy');
  const top=task===1?'Tracking::tick':task===3?'Explorer::tick':'Planner::tick';
  const chain=tick?[top]:[task===1?'Tracking::Tracking':'Explorer::Explorer'];
  if(!tick&&task===1&&e.key!=='escapeGoal')chain.push('Episode::reset');
  if(e.actor)chain.push('Tracking::flyEvader');
  if(e.key==='escapeGoal')return [...chain,'Tracking::nextGoal'].join(' › ');
  if(tick&&task===1&&!e.actor&&file!=='tracking.cpp'&&(!file.endsWith('.hpp')||file.endsWith('loop.hpp')))chain.push('Episode::step');
  if(task===0&&(fn==='Planner::run'||file.endsWith('.hpp')&&!file.endsWith('loop.hpp')))chain.push('Planner::command');
  if(file.endsWith('.hpp')&&!file.endsWith('loop.hpp')){
    if(task===0)chain.push('Planner::run');
    chain.push('Session::compute');
    const base=name.split('::')[0]+'::compute';
    if(name!==base)chain.push(base);
  }
  if(e.key==='detect')chain.push('Episode::observe');
  if(chain.at(-1)!==name)chain.push(name);
  if(e.key==='plant')chain.push('Quadrotor::step');
  if(e.key==='mix')chain.push('getControl');
  if(e.key==='setpoint')chain.push('SO3Control::calculateControl');
  if(e.key==='filter')chain.push('Estimator::update');
  if(e.key==='escapeCommand')chain.push('HLPolicy::compute');
  if(e.key==='escapeScan'||e.key==='grid')chain.push('LiDAR::sense');
  if(e.key==='scan')chain.push('dynamic_oa::lidar');
  if(e.key==='obstacles')chain.push('dynamic_oa::depth');
  if(e.key==='localMap')chain.push('Episode::scan');
  if(e.key==='rays')chain.push('Scanner::scan');
  if(e.key==='sight')chain.push('project');
  return chain.join(' › ');
}
