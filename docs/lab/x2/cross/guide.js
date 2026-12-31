import {text} from './world.js';
import {robots} from './robots.js';

export function listing(files,t,robot,spec,level,wall){
  const src=k=>text(files[k]);
  const config='robots/'+robot+'/robot.json';
  const order=['controller/controller.py','controller/robot.h','controller/estimator.c','controller/plan.c',config,
    'cbwbt/evaluate.py','cbwbt/plant.py','cbwbt/sensors.py','cbwbt/motion.py','cbwbt/randomize.py','cbwbt/score.py'];
  const raw=order.map(key=>'# '+key+'\n'+src(key)).join('\n\n');
  const joint=spec.shape[2],driven=spec.driven;
  const docs={C:src(order[0]).split('\n'),E:src('cbwbt/evaluate.py').split('\n')};
  const index={},lines=[],notes=[];
  function row(key,en,zh,short){
    const num=Number(key.slice(1));
    const code=docs[key[0]][num-1].trim().split('  #')[0];
    if(!code||short&&!code.startsWith(short.split('…')[0]))throw Error('CBWBT statement '+key);
    index[key]=lines.length;
    lines.push(short??code);
    notes.push((key[0]==='C'?'controller.py':'evaluate.py')+' · '+num+'\n'+t(en,zh));
  }
  row('E159','Reset the estimator to the first reference pose. The simulator can start elsewhere. The delay and sample age shown here belong to the judge.',
    '用参考动作首帧初始化估计器。仿真机器人可以从偏离目标的状态起步。这里的延迟和采样滞后由评测器记录。');
  row('E164','The judge requests a new command every 20 ms. In timed mode a slow decision can occupy the next slot. The robot keeps moving and sampling.',
    '每 20 毫秒请求一条指令。计时模式下，计算超时会占用后面的决策周期，机器人仍会运动和采样。');
  row('E165','Read the IMU, '+joint+' joint encoders and earlier commands. The reference window includes up to 50 future frames. The policy cannot read the true root position or contacts.',
    '读取惯导、'+joint+' 个关节编码器和历史指令。参考动作最多包含未来 50 帧。控制器看不到真实根节点位置或接触信息。');
  row('C237','Read target poses, speeds and 14 tracked body frames. The blue robot shows the current target.',
    '读入目标姿态、速度和 14 个刚体的参考数据。蓝色机器人显示当前帧目标。');
  row('C240','Count issued commands n, the 20 ms step index and the new 5 ms observations k. The first packet has one sample.',
    'n 是已下发指令数，step 是 20 毫秒周期编号，k 是本次收到的 5 毫秒采样数。首包只有一个样本。');
  row('C249','Pack angular velocity, acceleration, orientation, joint angles and joint velocities. A row contains '+(10+2*joint)+' numbers.',
    '拼接角速度、加速度、朝向、关节角和关节速度。每行 '+(10+2*joint)+' 个数。');
  row('C251','Zero the three acceleration readings only for the first command.',
    '仅在第一条指令前清零三个加速度分量。');
  row('C256','The C estimator uses the packet and command history to infer the floating base state and delay. The low four bits store control lag in 5 ms ticks. Bits 4 and 5 store sample age. Bit 6 marks a low delay loss.',
    'C 估计器根据传感器包和指令历史推断基座状态和延迟。低四位是控制延迟，第 4、5 位为采样滞后，单位均为 5 毫秒。第 6 位表示延迟估计损失较小。','lag = self.f(…)');
  row('C309','Update the planner’s internal model using estimated friction. The displayed coefficient is for a foot contact.',
    '用估计出的摩擦系数更新规划模型。这里显示的是一处足底接触的摩擦系数。');
  row('C311','Plan joint targets in a separate simulation. The call list counts the planner’s internal advances. These leave the robot on the left at its current time.',
    '在独立的仿真里规划关节目标。调用列表会统计规划器内部的试算次数。这些试算不推进左侧机器人的时间。','phase = self.run(…)');
  row('C323','Check whether the planner reported a guarded update. On the first call this branch holds the estimated joint positions.',
    '检查规划器是否触发保护。首条指令遇到此分支时会保持估计的关节角。');
  row('C326','Hold the current joint estimate until the next usable plan.',
    '维持当前估计的关节角，等待下次可用的规划。');
  row('C328','Check the return code, physics warnings and command magnitude. A fault resets the planner.',
    '检查返回码、仿真警告和指令幅度。出现故障时重置规划器。');
  row('C333','Set the position targets to the estimated angles after a fault. The motors still damp motion.',
    '出现故障后把位置目标设为当前估计关节角，保留电机阻尼。');
  row('C262','Return the planned command. The readout shows its largest absolute target angle.',
    '返回规划结果。数值显示绝对值最大的关节目标角。');
  row('E169','Write '+driven+' controlled angles into '+joint+' motor slots. Passive head targets stay at zero where present. The readout follows the two knees.',
    '将 '+driven+' 个受控角写入 '+joint+' 个电机槽。若机型含被动头部，其目标保持为零。数值显示左右膝关节目标。');
  row('E174','Charge the measured computation time in 5 ms units when timing is on. The judge can skip a decision if the previous one took more than four ticks.',
    '开启计时后，将用时向上取整到 5 毫秒的整数倍。若一次决策耗时超过四拍，可能跳过下一次决策。');
  row('E177','In the hardware simulation, commands can be lost. The first is guaranteed. A dropped command still appears in the sent history.',
    '硬件扰动仿真中指令可能丢失。首条一定送达。丢失的指令仍会进入已发送历史。');
  row('E178','Queue a surviving command with latency and jitter. The arrival tick cannot overtake the last delivery.',
    '成功发送的指令按延迟和抖动排队，到达时间不会早于上一条。');
  row('E180','Schedule a target using the fixed transport lag and any timed computation cost.',
    '按固定传输延迟和启用计时后的计算用时安排目标到达时刻。');
  row('E182','Initialize the empty queue with the first command, accounting for encoder offsets.',
    '首次下发时用第一条指令补齐初始延迟，并扣除编码器偏移。');
  row('E183','Append the target to the history available in the next packet.',
    '将本次目标写入历史，供下一包观测使用。');
  row('E185','Apply one horizontal change in root velocity. The arrow shows its world direction. The controller has to detect the change from later measurements.',
    '给根节点一次水平方向的速度突变。箭头显示其世界坐标方向。控制器要等后续传感器数据才能发现变化。','data.qvel[:2] += …');
  row('E188','Deliver commands whose time has arrived. Compare the applied knee angle with the earlier target.',
    '应用已到达的指令。可将此时的膝关节控制值与之前发出的目标对照。');
  row('E189','Limit torque as joint speed approaches the motor limit. The readout gives the left knee’s torque range.',
    '关节速度接近电机上限时收紧扭矩范围。这里显示左膝的扭矩上下限。');
  row('E190','Advance the actual MuJoCo model by 5 ms. Four steps make a decision interval. The display shows the measured left knee angle.',
    '把左侧 MuJoCo 模型向前积分 5 毫秒。四步构成一个决策周期。数值显示左膝的实际角度。');
  row('E192','Sample the simulated IMU and encoders after this physics step. Save the readings for the next packet.',
    '在这次物理更新后采集仿真惯导和编码器数值，留给下一包观测。');
  row('E199','Recompute contacts and dynamics at the new pose without advancing time.',
    '按新姿态重算接触和动力学，不推进时间。');
  row('E204','Compare measured and target torso heights above the local floor.',
    '比较躯干相对当地地面的实际高度与目标高度。');
  row('E212','Accumulate eight tracking errors. Body error averages the distances between corresponding body origins over 14 bodies and all steps so far.',
    '累计八种跟踪误差。位置误差是 14 个对应刚体原点间距离在已运行各步的平均值。','for name, value in score.errors(…).items():');
  row('E214','Update return from pose, velocity, command smoothness and joint limits. The running value divides by 0.1 times the completed steps.',
    '根据姿态、速度、指令平滑度和关节限位更新回报。实时值以已完成的步数乘 0.1 为分母。');
  row('E218','Stop on excessive torso height or tilt error relative to the target.',
    '躯干高度或倾斜程度与目标相差过大时终止。');
  row('E227','Report the original verdict with its foot lift and head contact checks. Final return divides by 0.1 times the planned 500 decisions.',
    '按原版规则检查抬脚和头部触地并给出完成标志。最终回报以计划的 500 步乘 0.1 为分母。','result = dict(…)');
  const title=robots[robot]+t(' follows a reference',' 跟踪参考动作');
  const summary=(level?t('The controller scales constants using leg length, mass, stance and center of mass. ',
    '控制器根据腿长、质量、站宽和质心调整控制常数。'):t('The controller keeps the X2 tuning constants. It still plans in the selected robot’s model. ',
    '控制器保留 X2 的固定常数，仍使用所选机器人的模型规划。'))+
    t('Each highlighted line has executed. Original includes the Python, C, header and robot parameters. ',
      '高亮行均已执行。原始代码里有 Python、C、头文件和机型参数。')+
    (wall?t('Timing includes active browser computation and trace overhead.','计时包含浏览器运算和跟踪开销。'):
      t('Clock limits and CPU delay are off. Transport delay follows the selected condition.','已关闭 CPU 时限与计算延迟，传输延迟取决于所选条件。'));
  return {index,lines,raw,guide:{title,summary,notes}};
}
