export const n=(a,d=2)=>Number.isFinite(a)?a.toFixed(d):'—';
export const sign=(a,d=1)=>(a>0?'+':'')+n(a,d);
export const pathOf=p=>p===506?'v00_greedy.py':p>400?'env.py':'v20_restart.py';
export const lineOf=p=>p===506?6:p>400?p-200:p;

export function glossary(t){
  const rows=[];
  const add=(p,en,zh,english,chinese)=>rows.push([p,t(en,zh),t(english,chinese),pathOf(p)]);
  add(506,'Face the wind','迎风对照','Each reference turbine faces its own vane. Both farms see the same wind, vane errors and power noise. The two runs keep separate histories.',
    '对照组的每一台风机直接朝向自己的风向标。两组风况、传感器误差与功率噪声相同，各自保存历史读数。');
  add(56,'Read the farm','读取风场','The policy gets the east and north coordinates in rotor diameters, wind measurements, and the previous applied headings and noisy powers. The first readings of power are empty.',
    '策略接收以叶轮直径为单位的东西与南北坐标、风速与风向的测量值、上一步实际机头方位和带噪功率。第一步还没有历史功率。');
  add(83,'Combine the vanes','合并各机风向','Unwrap angles around the first vane, limit deviations to 6° around the median and average. The shared error survives averaging.',
    '以第一支风向标为基准展开角度。将每个读数相对中位数的偏差限制在 6° 以内再平均。共同的测量误差无法通过平均消除。');
  add(59,'First interval','首个时段','Start a distribution over 25 directions from −12° to +12° around the vane estimate. This branch runs once per farm.',
    '围绕风向估计值，从 −12° 到 +12° 每度设一个可能方向，得到初始概率分布。每个风场只走一次这个分支。');
  add(93,'Locate the previous wake','反推上一步风向','A downstream loss of power is evidence for where the wake went. Compare measured and predicted log power, removing the common error and limiting outliers.',
    '下游功率下降能提示尾流朝向。比较实测和模型估计的对数功率，消掉共有误差并限制离群值的影响。');
  add(98,'Infer speed from power','用功率反推风速','Below rated output, power grows roughly as the cube of speed. Outside the 5 to 10.5 m/s range, discard this estimate.',
    '低于额定功率时，功率大致与风速的三次方成正比。估计风速不在 5 到 10.5 米每秒之间时，放弃这个估计。');
  add(65,'Account for drift','考虑风向漂移','Broaden the previous belief by 2° and weight it using the new vane direction. Only the policy’s own history enters this update.',
    '用 2° 的漂移扩大上一时刻的概率分布，再按当前风向标读数加权。更新只用这组风机自己的历史。');
  add(70,'Centre the forecast','更新风向中心','The mean of the updated distribution sets the centre of the next search. Directions are bearings clockwise from north, pointing into the wind.',
    '以更新后的平均风向为搜索中心。气象风向从正北顺时针计量，指向风吹来的方向。');
  add(71,'Blend wind speeds','合并风速估计','When available, the inferred speed carries 35% of the estimate. The remaining 65% comes from the anemometer.',
    '功率反推有效时，风速计读数占 65%，功率推算的速度占 35%，否则仅用风速计。');
  add(103,'Sample five directions','取五个风向','Evaluate offsets around the forecast, from −1.7 to +1.7 standard deviations. Each possible steering angle is tried against all five.',
    '从估计风向两侧取五个方向，最远相差 1.7 个标准差。每个候选偏角都在这五个风向下估算。');
  add(108,'Try one rotor','试转一台风机','Visit upstream turbines first. Each sweep refines the whole set of proposed offsets. Candidate changes span ±25°, then ±12° and finally ±3°. The offset stays within ±30°.',
    '从上风方向开始，先后用 ±25°、±12° 和 ±3° 范围内的候选变化量搜索三轮。每台候选偏角限制在 ±30°。');
  add(45,'Predict the wake losses','预测尾流损失','The compact farm function predicts power with a Gaussian wake. Before planning, it also checks which directions explain last interval’s readings. The environment evaluates the final commands separately.',
    '策略内的 farm 用高斯尾流近似预测各台功率。规划前它还会检验哪些风向能解释上一步的读数。最终指令由环境独立计分。');
  add(111,'Choose the best trade','选择全场收益最大的角度','Weight the five whole-farm power predictions and subtract a quadratic yaw cost. The highlighted turbine can lose power when its neighbours gain more. The scores include the cost.',
    '把五个风向下的全场功率加权，扣除随偏角平方增加的代价。只要邻机多发的电更多，就允许当前机组少发。面板分数已扣除代价。');
  add(72,'Send all headings','发出机头方位','Subtract the selected offsets from the estimated wind bearing. The output is an absolute direction for every turbine.',
    '由估计风向减去各台选定的偏角，得到所有机头的绝对方位角。');
  add(440,'Apply local angle limits','按本机读数限幅','The simulator keeps every heading within 30° of its own measured wind. This may change the policy’s command.',
    '环境要求机头与本机测得的风向相差不超过 30°，实际执行值可能与指令不同。');
  add(441,'Compute true yaw','计算真实偏航角','Only the simulator can subtract the applied bearing from the true wind direction. The wind arrow in the scene points downstream.',
    '只有仿真器能用真实风向减去实际机头方位。画面里的箭头沿下风方向，即风吹去的方向。');
  add(442,'Propagate the wakes','计算下游尾流','The browser evaluates the main PyWake model for uniform inflow. The offshore.py port calculates effective speed, deflection, local turbulence, thrust and power turbine by turbine.',
    '浏览器用 offshore.py 中移植的 PyWake 主模型，按上下游顺序计算均匀来流下各台的有效风速、尾流偏转、局部湍流、推力和功率。');
  add(443,'Sum turbine power','合计真实功率','Scoring uses the true sum before adding noise. One interval produces one sixth of this number in MWh because it lasts ten minutes.',
    '评分采用加噪前的全场真实功率。每步为十分钟，发电量等于兆瓦读数除以六，单位为兆瓦时。');
  add(446,'Report the next readings','返回下一组观测','The next controller call sees noisy power for each turbine. The comparison uses cumulative energy over identical completed intervals.',
    '下一次调用拿到的是每台风机的带噪功率。累计发电量只对比两边都已完成的时段。');
  return rows;
}

export function reading(e,t){
  const v=n,fl=a=>n(a[0],1)+'°';
  switch(e.pos){
    case 506:return e.action.length+' × °';
    case 56:return e.vane.length+' · '+n(e.anemo)+' m/s';
    case 83:return v(e.centre)+'° ± '+v(e.width)+'°';
    case 59:return 'σ '+v(e.sigma)+'°';
    case 45:return e.width+' × '+n(e.low,1)+'–'+n(e.high,1)+' MW';
    case 93:return sign(e.delta,0)+'°';
    case 98:return e.inferred==null?t('Discard','忽略'):v(e.inferred)+' m/s';
    case 65:return sign(e.shift)+'°';
    case 70:return v(e.wd)+'°';
    case 71:return v(e.ws)+' m/s';
    case 103:return '±'+v(e.dev[4])+'°';
    case 108:return 'T'+(e.turbine+1)+' · '+e.trials.map(x=>n(x,0)).join(' ');
    case 111:return 'T'+(e.turbine+1)+' · '+sign(e.picked,0)+'° · '+v(e.scores[e.index]);
    case 72:return 'T1 '+fl(e.action);
  }
  const prefix=e.baseline?'v00 · ':'v20 · ';
  return prefix+({440:()=> 'T1 '+fl(e.heading),441:()=> 'T1 '+sign(e.yaw[0])+'°',
    442:()=> 'T1 '+v(e.field.inflow[0])+' m/s',443:()=>v(e.mw)+' MW',446:()=> 'T1 '+v(e.power[0])+' MW'}[e.pos]());
}
