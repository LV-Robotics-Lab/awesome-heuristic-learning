export const vec=v=>'['+Array.from(v,x=>x.toFixed(3)).join(', ')+']';
export const mask=n=>[1,2,3,4].filter(i=>n&(1<<(i-1))).join(' ')||'–';
export function reason(value,t){
  if(value==='finish')return t('Lap complete','完成一圈');
  if(value==='bounds')return t('Out of bounds','飞出边界');
  if(value==='clock')return t('Route ended','路线结束');
  if(value==='limit')return t('Time limit','时间到');
  if(value.startsWith('pole'))return t('Hit pole ','撞杆 ')+value.at(-1);
  if(value.startsWith('gate'))return t('Hit frame ','撞门框 ')+value.at(-1);
  return '';
}
function display(id,v){
  if(typeof v==='string')return v;
  if(id===180)return v[0].toFixed(4)+' s';
  if(id===87)return v[0].toFixed(3)+' · '+vec(v.slice(1));
  if(id===170)return 'G'+(v[0]+1)+' · '+vec(v.slice(1))+' m';
  if(id===176)return 'G'+(v[0]+1)+' · u '+v[1].toFixed(3)+' · '+vec(v.slice(2));
  return vec(v);
}
export function script(tracking,t){
  const lines=[],notes=[],keys=new Map();
  function row(id,label,en,cn){
    keys.set(id,lines.length);
    lines.push(label);notes.push(t(en,cn));
  }
  row('observe','obs = observations()','Read position and velocity in metres and metres per second, plus orientation. Each gate (G) or pole (P) reveals its true coordinates once the horizontal separation drops below 70 cm. The observation retains them.',
    '读取位置、速度和姿态。水平距离小于 70 厘米后才获得门 G 或杆 P 的真实坐标，后续观测一直保留该坐标。');
  row('init','Pilot(obs, info, config)','Build the clamped cubic spline through 24 points, including the four nominal gate centres. Gate 2 appears twice. The controller uses the nominal 43.4 g mass.',
    '根据 24 个点建立端点斜率为零的三次样条，包括四个标称门心。2 号门经过两次，控制器按标称质量 43.4 克计算。');
  row(180,'t = min(self.t * self.speed, end)','The pilot clock advances 20 ms per command. The reference trajectory runs at 1.28 times that speed.',
    '每次指令把飞行时钟推进 20 毫秒，参考轨迹上的时间按 1.28 倍速推进。');
  row(87,'p, v, a = self.plan(t), self.vel(t), self.acc(t)','Sample the base spline. The two route calls use the present time and the 110 ms preview respectively. Read the requested time and nominal xyz.',
    '先后按当前时刻和 110 毫秒后的时刻调用两次路线函数。此处显示采样时刻和未修正的目标位置。');
  if(tracking){
    row(104,'p += offset * (1 − cos(w * phase)) / 2','If the third pole pinches the exit, bend the route. Its measured gap controls the size and direction of this offset. A zero here means the measured geometry needs no change.',
      '在第 3 根杆挤占出口时绕行。测得的间隙决定偏移的方向和幅度，零表示当前几何条件下无需调整。');
    row(113,'p[0] += peak * (1 − cos(w * phase)) / 2','Brake earlier in a tight exit. The value is the maximum x correction in metres.',
      '若出口过窄，提前减速。显示沿 x 轴的最大修正量，单位为米。');
    row(125,'p[0] -= depth * (1 − cos(w * phase)) / 2','Use free space past gate 3, reserving 33 cm next to the pole. Read the maximum extra depth.',
      '利用 3 号门后的空隙，给立杆留出 33 厘米。此处为最大加深量。');
    row(138,'p[0] -= peak * (1 − cos(w * phase)) / 2','Hold the bank until the aircraft clears the upper frame. Gate and pole coordinates set the amplitude.',
      '结合门与杆的实测坐标，在越过上沿前维持转弯深度。');
    row(147,'p[0] += peak * (1 − cos(w * phase)) / 2','Cut back early when the post falls in the path of the climb. Zero means the timing branch ran with no shift.',
      '若爬升路线靠近杆，提前回切。零表示触发了这一时段的分支，但偏移幅度为零。');
    row(162,'p[1] -= peak * (1 − cos(w * phase)) / 2','Detour around pole 4 before entering the fourth gate. The lateral offset follows the observed pole location.',
      '飞向 4 号门之前绕开第 4 根杆，按实测杆位调整侧向偏移。');
    row(170,'shift = obs["gates_pos"][gate] − self.nominal[gate]','Subtract the mapped centre from the observed centre, in metres. Only seen gates inside the correction window reach this line. The next statement allows extra clearance at gate 4.',
      '计算观测门心与标称门心的三轴差值，单位为米。只有已观测且进入修正时窗的门才执行此行。第 4 号门后续可能增加侧向余量。');
    row(176,'p += shift * u² * (3 − 2u)','Apply the cubic weight u²(3 − 2u) to the gate shift. u is one at the gate. The program also adjusts velocity and acceleration using the first and second derivatives.',
      '用三次权重 u²(3 − 2u) 对门心位移做平滑插值，经过门时 u 为 1。程序还用一阶和二阶导数修正目标速度与加速度。');
  }
  row(177,'return p, v * speed, a * speed²',tracking?
    'Return the corrected reference and scale its derivatives by the route speed. Read the position in metres.':
    'Keep the original spline for the entire lap. Position, velocity and tilt still enter the feedback loop.',
    tracking?'返回修正后的参考点，按路线倍速调整导数。此处为目标位置，单位为米。':'整圈采用标称样条。实测的位置、速度和姿态仍然参与反馈。');
  row(182,'p, v, a = self.route(t, obs)','Keep the current position target. The map shows it as a crosshair. Compare it with the position at the first spline sample.',
    '保留当前时刻的目标位置，在地图上用十字标出。可与本轮第一次采样的原始样条位置对照。');
  row(184,'a[:2] = self.route(pred, obs)[2][:2]','Replace only horizontal acceleration with the preview result. This call uses the same observations, so no future sensor readings enter the calculation.',
    '只用前瞻结果替换水平加速度。两次调用读取同一份观测，未使用未来传感信息。');
  row(188,'error = p − pos; integral = clip(…)','Accumulate the three position errors in metres over 20 ms. Bound each integral within ±0.1 m·s.',
    '按 20 毫秒累积三轴位置误差，各轴积分限制在 ±0.1 米·秒内。显示三轴误差。');
  row(193,'bias = 0.94 * bias + 0.06 * clip(…)','After the first sample, compare measured vertical acceleration plus gravity with the last thrust estimate. Read the measurement and the updated bias in m/s².',
    '从第二次观测起，用实测垂向加速度加重力，对比上一步的推力估计。显示实测值与更新后的偏置，单位为米每二次方秒。');
  row(200,'f = a + kp * error + kd * Δv + ki * integral + g','Combine acceleration, position and velocity feedback. Gravity and vertical bias enter the z component.',
    '合并加速度、位置反馈、速度反馈和积分项。重力与偏置加在垂直方向上。');
  row(203,'roll, pitch, thrust = …','Convert desired acceleration to roll and pitch in radians and thrust per unit mass. The tilt correction denominator has a floor of 0.75.',
    '将目标加速度转为横滚角、俯仰角和单位质量推力。角度用弧度，倾角补偿的分母下限为 0.75。');
  row(205,'return [roll, pitch, 0, mass * thrust]','The pilot requests roll, pitch and yaw in radians, then total thrust in newtons. Roll and pitch are limited to ±0.55 rad.',
    '依次输出横滚、俯仰、偏航和总推力，前三项为弧度，末项为牛顿。横滚和俯仰限制在 ±0.55 弧度。');
  row('actuate','actuate(action)','Apply actuator limits and the seeded attitude and thrust disturbances once per decision. The four results remain fixed for ten physics steps.',
    '每次决策施加限幅和由种子确定的姿态、推力扰动。接下来十个物理步维持这组指令。');
  row('onboard','onboard()','The 500 Hz attitude controller measures quaternion and body rate errors and requests a speed for each of four motors. Values are rpm.',
    '500 赫兹姿态控制器根据四元数与角速度误差，计算四个电机的目标转速，单位为转每分。');
  row('integrate','integrate(dt=0.002)','Advance the rotors and rigid body by 2 ms. Motor lag, thrust, drag, spin, gravity, inertia and a fresh disturbance all affect the next state.',
    '旋翼和机体一起推进 2 毫秒。电机滞后、推力、阻力、自旋、重力、惯量与新扰动共同影响下一状态。');
  row('sense','sense()','Check contact and bounds, update the visible objects and count a forward crossing of the active gate. LSY accepts the centre within ±22.5 cm on each axis. The separate study check uses ±20 cm.',
    '检查接触和边界，更新可见物体，按顺序判定正向过门。LSY 的门心范围为各轴 ±22.5 厘米，作者另按各轴 ±20 厘米复核。');
  row('callback','Pilot.step_callback()','The callback checks the spline clock. LSY also stops on contact, bounds or one decision after pass five. Lap time uses the crossing step.',
    '回调检查路线时钟。接触、越界或完成第五次过门后的下一步也会结束模拟。圈速按最后过门时刻计算。');
  const title=tracking?t('When does the line move?','路线何时改变？'):t('A fixed line with feedback','固定路线上的反馈');
  const summary=t('Step into both calls to route(), then follow the motor requests at 500 Hz. Original highlights only the executed Python. The other rows run the browser simulator.',
    '单步进入两次 route() 调用，再跟踪 500 赫兹的电机控制。原始代码只高亮实际执行的 Python，其他行运行浏览器模拟器。');
  return {lines,guide:{title,summary,notes},emit:(id,value)=>({line:keys.get(id),value:display(id,value)})};
}
