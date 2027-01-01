import {matrices} from '../guide.js?v=x291';
import {text} from '../world.js?v=x291';

export function listing(files,t,wall){
  const names=['controllers/x2/controller.py','controllers/x2/estimator.c','controllers/x2/plan.c',
    'cbwbt/evaluate.py','cbwbt/sensors.py','cbwbt/plant.py','cbwbt/motion.py',
    'cbwbt/randomize.py','cbwbt/score.py','assets/x2.json'];
  const bodies=names.map(name=>text(files[name]));
  const sections=names.map((name,i)=>'# '+name+'\n'+bodies[i]);
  sections.splice(1,0,'# launch.dat + rise.dat\n'+matrices(files));
  const raw=sections.join('\n\n');
  const index={},lines=[],notes=[];
  function row(key,en,cn,short){
    const i=key[0]==='C'?0:3,n=+key.slice(1);
    const code=bodies[i].split('\n')[n-1].trim().split('  #')[0];
    if(!code||short&&!code.startsWith(short.split('…')[0]))throw Error('X2 trace '+key);
    index[key]=lines.length;lines.push(short??code);
    notes.push(names[i].split('/').at(-1)+' · '+n+'\n'+t(en,cn));
  }
  row('E159','Initialize two private X2 models from the first reference pose. The evaluator alone knows the exact initial pose, link delay and age of the readings.',
    '用参考动作首帧初始化估计器和规划器各自的 X2 模型。只有评测器知道实际初始姿态、链路延迟和传感器数据的滞后。');
  row('E164','A decision is due every 20 ms. A slow call can block the next one while physics and sensing continue.',
    '每 20 毫秒决策一次。计时模式下，超时会占用后续决策时隙，仿真和传感器采样仍会继续。');
  row('E165','Collect the latest sensor packet and up to 51 reference poses. The first number counts samples, followed by the latest angular speed and preview length.',
    '取最新传感器数据包和最多 51 帧参考动作。依次显示读数个数、最新角速度大小和预览帧数。');
  row('C115','Pack a window of up to 51 reference poses and velocities for 14 body parts. The controller sees this goal and the sensor packet. The simulator keeps the true pose private.',
    '打包最多 51 帧参考动作，包含 14 个刚体的位姿和速度。控制器只拿到目标动作和传感器数据，真实姿态保留在评测器中。');
  row('C117','Count previously issued motor commands. Each contains 31 double values and takes 248 bytes. Delivery is unknown.',
    '数一数已发出的指令。每条含 31 个双精度数，合计 248 字节。控制器不知道电机收到了哪些指令。');
  row('C118','Expect one sample at reset and four per 20 ms decision after that. When a call is skipped, the next packet contains all intervening samples.',
    '初始时只有一组读数，此后每 20 毫秒有四组。若跳过一次决策，下包会包含期间累积的所有读数。');
  row('C122','Serialize the commands so the controller can check that the earlier prefix has stayed intact.',
    '将指令历史转为字节，便于核对过去的指令是否保持原样。');
  row('C133','Combine gyro, accelerometer, orientation quaternion, 31 encoder positions and 31 rates. The readout shows the latest left knee angle and speed as measured by the sensors.',
    '合并角速度、加速度、姿态四元数、31 个关节位置和 31 个速度。这里显示传感器最近读到的左膝角和角速度。');
  row('C134','Check for the very first packet, when no commands have been sent.',
    '检查是否为尚未发出指令的第一帧。');
  row('C135','Zero the first accelerometer reading only. Subsequent readings carry motion information.',
    '只清零初始加速度读数。后续读数将用于估计运动。');
  row('C140','Run the observer, transfer its estimate to a second MuJoCo model and plan. The stance model uses three sole rows per foot. Calls counts actual forward passes. The two knee angles show the state estimate and command. Lag is the estimated delay, base is the hidden transport delay before jitter.',
    '先用观测器估计状态，再把估计传到另一套 MuJoCo 中规划。规划模型每脚只保留三排着地接触。展开调用可查看实际推演次数。依次显示左膝估计角和新目标角。下栏对比估计延迟和评测器隐藏的基础链路延迟，后者不计抖动。',
    'phase = p.drive(self.f, self.fixed, …, stop_at)');
  row('C143','A return of −91 means the observer ran out of time and −90 means planning ran out of time. Both share a 14 ms deadline in timed mode.',
    '−91 表示观测器超时，−90 表示规划超时。计时模式中两者共享 14 毫秒时限。');
  row('C145','Count deadline guards so far. The second number counts the ones triggered in the observer.',
    '累计超时次数。第二个数是其中观测器超时的次数。');
  row('C146','A timeout reuses the last issued target. With no prior command, use the observer’s joint angles.',
    '若超时，沿用上一次发出的指令。尚未发出指令时用估计的关节角。');
  row('C148','Finish the plan and check the result. The output is still a request. It has yet to travel through the delay queue.',
    '完成规划并检查输出。这里还是请求角度，尚未经过延迟队列送到电机。');
  row('E169','Keep the head neutral. Compare left and right knee targets in radians before communication delay.',
    '头部两关节保持零位。这里显示指令进入队列前的左右膝目标角，单位为弧度。');
  row('E174','Round the time spent computing up to 5 ms ticks and reserve any overrun. With the clock off the charge is zero.',
    '按 5 毫秒向上取整计算耗时，超时则占用后续时隙。关闭计时后此项为零。');
  row('E176','Add link jitter without allowing a newer command to overtake an earlier one.',
    '在链路延迟上叠加随机抖动，并保证先发的指令不会被后发的指令超越。','arrives = max(arrives, tick + lag + late + …)');
  row('E177','Simulate a dropped packet. False skips the queue insertion. The first command is always admitted.',
    '模拟指令丢包。若条件为假就不入队。首条指令始终入队。');
  row('E178','In hardware simulation, queue this command at the sampled arrival tick. A dropped packet skips this line.',
    '硬件扰动仿真按采样得到的抵达时刻排队。丢包时跳过此行。');
  row('E180','Other conditions use the base link delay plus the measured time charge.',
    '其他工况按基础链路延迟加计算耗时排队。');
  row('E182','The evaluator fills the initially empty delay line with the first command. It subtracts the actual encoder offset.',
    '评测器用第一条指令填充初始为空的延迟队列，并扣除实际编码器偏差。');
  row('E183','Add this decision to the command history. Its arrival time remains hidden.',
    '记下本次发出的指令。实际抵达时间对控制器保密。');
  row('E185','Inject a horizontal velocity change at the pelvis once. The arrow shows its direction in world coordinates.',
    '给骨盆一次水平速度突变。箭头指向世界坐标中的推扰方向。','data.qvel[:2] += (real.push if real else .5) * …');
  row('E188','Apply commands that have reached the motors. Read the new left knee setpoint and the remaining queue length.',
    '应用已抵达电机的指令。显示左膝当前设定角和剩余队列长度。');
  row('E189','Adjust torque limits for motor speed. The lower and upper bounds here belong to the left knee.',
    '依据电机转速调整扭矩限制。这里显示左膝扭矩的上下限。');
  row('E190','Advance the simulated X2 by 5 ms and read its actual left knee angle. The blue reference advances after the fourth substep.',
    '将左边的 X2 推进 5 毫秒，读取左膝实际角度。每四个子步更新一帧蓝色参考动作。');
  row('E192','Sample the IMU and encoders after this substep. These readings accumulate until the next call.',
    '在每个子步后采集惯导和编码器读数，积累到下次决策。');
  row('E198','Recompute contacts and body poses for scoring at the current time. The clock stays still.',
    '在当前时刻重算接触点和刚体姿态，供后面评分使用。时间保持不变。');
  row('E203','Measure pelvis height above the local floor and compare it with the target.',
    '按骨盆下方实际地面计算高度，与参考高度比较。');
  row('E212','Update normalized return and mean body position error over the completed frames. A higher return indicates closer tracking.',
    '累计已完成各帧的归一化回报和平均刚体位置误差。回报越高，跟踪越贴近参考动作。','total += score.reward(q, body, ref, k + 1, …)');
  row('E216','Test whether the robot fell before another decision. True ends this run.',
    '检查是否跌倒。若为真，本轮结束。');
  row('E222','Check survival, foot lift and time spent with the head on the floor. The final return uses all planned frames in its denominator.',
    '检查是否存活、脚部抬升幅度和头部触地时长。最终回报按计划总帧数归一化。','result = dict(clip=str(clip), seed=seed, …)');
  const title=t('How X2 follows a target','X2 如何跟踪参考动作');
  const summary=t('Compare the requested knee angle, the command that reached the motor and the measured knee bend. Only the evaluator advances the visible robot.',
    '依次对比规划的膝角、抵达电机的指令和仿真实测角度。只有评测器的物理步会推进画面中的机器人。')+
    (wall?t(' Active execution time on this device also delays commands.',' 当前设备的实际执行耗时也会推迟指令。'):'');
  return {index,lines,raw,guide:{title,summary,notes}};
}
