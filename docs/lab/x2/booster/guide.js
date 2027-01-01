import {text} from '../world.js?v=booster1';

export function listing(files,t,wall){
  const names=['controllers/t2/controller.py','controllers/t2/estimator.c','controllers/t2/plan.c',
    'cbwbt/evaluate.py','cbwbt/sensors.py','cbwbt/plant.py','cbwbt/motion.py',
    'cbwbt/randomize.py','cbwbt/score.py','assets/t2.json'];
  const bodies=names.map(name=>text(files[name]));
  const raw=names.map((name,i)=>'# '+name+'\n'+bodies[i]).join('\n\n');
  const index={},lines=[],notes=[];
  function row(key,en,cn,short){
    const i=key[0]==='C'?0:3,n=+key.slice(1);
    const code=bodies[i].split('\n')[n-1].trim().split('  #')[0];
    if(!code||short&&!code.startsWith(short.split('…')[0]))throw Error('Booster T2 trace '+key);
    index[key]=lines.length;lines.push(short??code);
    notes.push(names[i].split('/').at(-1)+' · '+n+'\n'+t(en,cn));
  }
  row('E159','Initialize two private T2 models from the first reference pose. The evaluator alone knows the exact initial pose, link delay and age of the readings.',
    '用参考动作首帧初始化估计器和规划器各自的 T2 模型。只有评测器知道实际初始姿态、链路延迟和传感器数据的滞后。');
  row('E164','A decision is due every 20 ms. A slow call can block the next one while physics and sensing continue.',
    '每 20 毫秒决策一次。计时模式下，超时会占用后续决策时隙，仿真和传感器采样仍会继续。');
  row('E165','Collect the latest sensor packet and up to 51 reference poses. The first number counts samples, followed by the latest angular speed and preview length.',
    '取最新传感器数据包和最多 51 帧参考动作。依次显示读数个数、最新角速度大小和预览帧数。');
  row('C73','The controller sees the decision index t, n previous commands, k fresh sensor readings and h preview poses.',
    '控制器读取当前控制帧 t、已发出的指令数 n、新读数个数 k 以及可预览的参考帧数 h。');
  row('C75','Read all commands sent so far, including any lost in transit. The controller must estimate what the motors received.',
    '读取已经发出的全部指令，包括途中丢失的指令。控制器需要估计电机实际收到了什么。');
  row('C76','Each row holds angular velocity, acceleration, a quaternion and 31 pairs of joint positions and velocities.',
    '一行含三轴角速度、三轴加速度、四元数以及 31 个关节的位置与速度，共 72 个数。');
  row('C77','Is this the first call? Only the first packet has a single sample. Later packets usually contain four.',
    '是否首次决策？首个数据包只有一组读数，此后通常每包四组。');
  row('C78','Clear just the initial accelerometer reading. Other readings are retained.',
    '仅将初始加速度计的读数清零，保留其他读数。');
  row('C80','Pass contiguous buffers to C. The reference specifies joint motion and 14 body poses and velocities. The output has room for 31 targets.',
    '把连续内存传给 C。参考动作包含关节运动，以及 14 个刚体的姿态和速度。输出缓冲区容纳 31 个关节目标。','args = (buf(rows, k, 72), sent, …)');
  row('C82','Estimate state and delay, then plan motor targets in a separate simulation. Calls shows which C functions ran, including the actual number of planner advances. Read the planned left knee bend and left hip yaw. The visible T2 has yet to move.',
    '先估计状态和延迟，再在独立仿真中规划关节目标。展开调用可查看执行过的 C 函数和内部推演次数。角度为左膝和左髋偏航的目标值，画面中的 T2 尚未执行它。',
    'status = lib.drive(s.fixed, …, 4*t, k, n, h, deadline)');
  row('C86','Accumulate controller stops at its internal time limit. The evaluator measures the full call separately.',
    '累计控制器触发内部时限的次数。评测器另行统计完整调用耗时。');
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
  row('E190','Advance the physical T2 by 5 ms and read its actual left knee angle. The blue reference advances after the fourth substep.',
    '将左边的 T2 推进 5 毫秒，读取左膝实际角度。每四个子步更新一帧蓝色参考动作。');
  row('E192','Sample the IMU and encoders after this substep. These readings accumulate until the next call.',
    '在每个子步后采集惯导和编码器读数，积累到下次决策。');
  row('E199','Recompute contacts and body poses for scoring at the current time. The clock stays still.',
    '在当前时刻重算接触点和刚体姿态，供后面评分使用。时间保持不变。');
  row('E204','Measure trunk height above the local floor, then compare it with the reference height.',
    '按躯干下方实际地面计算高度，与参考高度比较。');
  row('E213','Update normalized return and mean body position error over the completed frames. A higher return indicates closer tracking.',
    '累计已完成各帧的归一化回报和平均刚体位置误差。回报越高，跟踪越贴近参考动作。','total += score.reward(q, body, ref, k + 1, …)');
  row('E217','Test whether the robot fell before another decision. True ends this run.',
    '检查是否跌倒。若为真，本轮结束。');
  row('E223','Check survival, foot lift and time spent with the head on the floor. The final return uses all planned frames in its denominator.',
    '检查是否存活、脚部抬升幅度和头部触地时长。最终回报按计划总帧数归一化。','result = dict(clip=str(clip), seed=seed, …)');
  const title=t('How T2 follows a target','T2 如何跟踪参考动作');
  const summary=t('Compare the requested knee angle, the command that reached the motor and the measured knee bend. Only the evaluator advances the visible robot.',
    '依次对比规划的膝角、抵达电机的指令和仿真实测角度。只有评测器的物理步会推进画面中的机器人。')+
    (wall?t(' Active execution time on this device also delays commands.',' 当前设备的实际执行耗时也会推迟指令。'):'');
  return {index,lines,raw,guide:{title,summary,notes}};
}
