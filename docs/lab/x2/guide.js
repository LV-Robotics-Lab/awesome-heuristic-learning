import {text} from './world.js';

// Public inputs, including the two little-endian payloads. Float32 values
// below are printed as numbers that convert back to the exact original bits.
export function matrices(files){
  const bytes=files['controllers/x2/launch.dat'],buf=files['controllers/x2/rise.dat'];
  const launch=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length);
  const view=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  if(launch.length!==260||buf.length!==884)throw Error('X2 parameters');
  const row=(n,m,f)=>Array.from({length:n},(_,i)=>
    '['+Array.from({length:m},(_,j)=>f(i*m+j)).join(', ')+']').join('\n');
  return [
    '# launch.dat · int8[26, 10]',row(26,10,i=>launch[i]),
    '# controller.py · column divisors',[47,53,180,440,42,55,60,109,60,470].join(', '),
    '# rise.dat · float32[2, 38]',row(2,38,i=>view.getFloat32(i*4,true)),
    '# rise.dat · int16[10, 29] / 10000 · stored integers',row(10,29,i=>view.getInt16(304+2*i,true))
  ].join('\n');
}

export function listing(files,t,wall){
  const src=key=>text(files[key]);
  const original=['controllers/x2/controller.py','controllers/x2/estimator.c','controllers/x2/plan.c',
    'cbwbt/evaluate.py','cbwbt/sensors.py','cbwbt/plant.py','cbwbt/motion.py','cbwbt/randomize.py','cbwbt/score.py',
    'assets/x2.json'];
  const sections=original.map(key=>['# '+key,src(key)]);
  sections.splice(1,0,['# launch.dat + rise.dat',matrices(files)]);
  const raw=sections.map(([title,body])=>title+'\n'+body).join('\n\n');
  const index={},lines=[],notes=[];
  const ed=src('cbwbt/evaluate.py').split('\n'),cd=src('controllers/x2/controller.py').split('\n');
  function row(key,hint,short){
    const c=key[0]==='C',num=Number(key.slice(1));
    const code=(c?cd:ed)[num-1].trim().split('  #')[0];
    if(!code||short&&!code.startsWith(short.split('…')[0]))throw Error('X2 trace '+key);
    index[key]=lines.length;
    lines.push(short??code);
    notes.push((c?'controller.py':'evaluate.py')+' · '+num+'\n'+hint);
  }
  row('E135',t('Start the estimator from the first target pose. The hidden plant can start elsewhere. The referee has already sampled the first noisy IMU and encoders.',
    '估计器以参考动作第一帧为初值。实际机器人可能从偏离目标的姿态起步。评测器已采集第一组带噪声的惯导与编码器数据。'));
  row('E138',t('Test the 20 ms decision clock. When a timed call overruns, skip the occupied slots and keep collecting 5 ms readings.',
    '检查 20 毫秒决策时钟。计时模式下若计算超时，跳过被占用的决策周期，传感器仍每 5 毫秒采样。'));
  row('E139',t('Read the pelvis IMU, 31 joint encoders and earlier targets. The reference includes the present and up to 50 future frames. The controller cannot read contact, root position or the true delay.',
    '读取骨盆惯导、31 个关节编码器和历史目标。参考动作包含当前帧和至多 50 帧未来姿态。控制器看不到接触、根节点位置和真实延迟。'));
  row('C80',t('Check five arrays of reference data, including the pose and velocity of 14 tracked body sites.',
    '校验五组参考数据，其中包括 14 个被跟踪刚体的位姿和速度。'));
  row('C89',t('Validate the append-only command history and the number of new sensor readings. The first packet has one sample.',
    '校验历史指令只能追加，并检查新增采样数量。首包只有一行。'));
  row('C91',t('Pack gyro, accelerometer, orientation, joint angles and joint speeds into 72 doubles per sample.',
    '每行 72 个双精度数，依次是角速度、加速度、四元数、关节角和关节速度。'));
  row('C93',t('Only before the first command, replace the missing acceleration estimate with zero. Later samples use consecutive velocities.',
    '仅第一条指令前把缺失的加速度置零。之后用相邻速度计算加速度。'));
  row('C97',t('Run estimator.c on this packet. It estimates state and command lag. Open the call list for the actual C branches and counts. The returned lag is in 5 ms ticks.',
    '运行 estimator.c 估计机器人状态和指令延迟。展开调用列表可查看实际进入的 C 分支与次数。返回的延迟以 5 毫秒为单位。'),'lag = self.f(…)');
  row('C170',t('Copy the estimated state and calibration to a separate planning model. The coefficient shown is its inferred foot friction.',
    '把估计的状态和标定结果复制到独立规划模型。这里显示估计的脚底摩擦系数。'));
  row('C173',t('plan.c rolls the estimated plant forward and works backward to update motor targets. The call counter reports actual advance calls, including any extra sweep. The displayed robot stays still while the planner predicts.',
    'plan.c 用估计模型向前推演，再反向更新电机目标。调用次数包括额外搜索中的 advance 调用。规划预测期间，画面中的真实仿真机器人保持不动。'),'phase = self.run(…)');
  row('C184',t('Test for the palm-supported recovery branch. The two included clips normally start upright.',
    '检查手掌支撑起身分支。两个示例通常从直立姿态开始。'));
  row('C189',t('Correct the stored recovery action with feedback from the 74-component state error.',
    '根据 74 维状态误差修正起身控制量。'));
  row('C191',t('Check solver warnings, return code and command range before allowing this target to reach the drives.',
    '在下发前检查求解器警告、返回码和目标角范围。'));
  row('C196',t('If planning fails, use the estimated joint angles to neutralize the springs for one command.',
    '若规划失败，让弹簧目标等于估计关节角，暂时只保留阻尼。'));
  row('C103',t('The planning call has returned. Its largest absolute target angle is shown before the evaluator fixes the head.',
    '规划调用返回。此处显示评测器固定头部前的最大目标角绝对值。'));
  row('E143',t('Keep 29 joint targets and set the two head joints to zero. Read the proposed left and right knee angles here.',
    '保留 29 个关节目标，两个头部关节置零。这里是刚算出的左右膝关节目标角。'));
  row('E149',t('Queue the target at this physics tick plus hidden transport delay and any charge for computation. The display separates the two delays.',
    '下发时刻等于当前仿真步加隐藏传输延迟和计入的计算耗时。显示值分别列出这两种延迟。'));
  row('E151',t('Only the first command immediately fills the cleared delay line. The actuator target compensates for the encoder bias.',
    '首条指令立即填入刚清空的延迟队列。执行器目标会扣除编码器偏移。'));
  row('E152',t('Record the issued command so the estimator can model its effect in a later packet.',
    '保存已下发的指令，供估计器在后续数据包中建模。'));
  row('E154',t('The original push test adds 0.5 m/s to the horizontal velocity at a seeded time and direction. The controller gets no warning.',
    '原版推扰测试按随机种子选定时刻和方向，水平速度增加 0.5 米每秒。控制器不会提前收到通知。'));
  row('E157',t('Deliver each command that has reached its due tick. Earlier targets remain in force until then.',
    '接收所有到达执行时刻的指令。到期之前沿用先前的目标。'));
  row('E158',t('Limit drive torque using current joint speed. Full torque is available below 90% of the motor speed limit. The displayed bounds are for the left knee.',
    '根据当前转速限制扭矩。转速上限的 90% 以内可用全部扭矩。这里显示左膝扭矩上下限。'));
  row('E159',t('Advance the real MuJoCo 3.11.0 plant by 5 ms with contacts, joint stops and motor constraints. Four calls make one decision interval.',
    '用 MuJoCo 3.11.0 积分 5 毫秒，计算接触、关节限位和电机约束。四次调用对应一个决策周期。'));
  row('E161',t('Measure the new simulated pose and speed. Add the original bias, noise and heading drift. Save the row for the next packet.',
    '测量新的仿真姿态和速度。加入原版偏移、噪声和航向漂移，存入下一包数据。'));
  row('E165',t('Refresh contacts and forward dynamics for scoring without advancing the clock.',
    '更新接触和前向动力学供评分使用，此处不推进时钟。'));
  row('E169',t('Read the 14 tracked bodies for the judge. Compare measured and reference torso heights at the new frame.',
    '评测器读取 14 个刚体。比较新一帧的实际躯干高度和参考躯干高度。'));
  row('E176',t('Accumulate eight tracking errors. Body error is the running mean distance over the tracked origins.',
    '累加八种跟踪误差。位置误差是被跟踪刚体原点距离的累计均值。'));
  row('E178',t('Add the tracking reward after the physics step. The live ratio uses elapsed steps. The final result divides by 0.1 times all planned steps.',
    '物理更新后累加跟踪奖励。实时比值按已走步数计算，最终得分除以 0.1 乘以计划总步数。'));
  row('E182',t('Test the original torso height and tilt thresholds against this frame. A true result ends the episode.',
    '按原版规则检查当前帧的躯干高度和倾斜偏差。返回真则提前结束。'));
  row('E188',t('Report the evaluator’s done flag, including its lift and head-contact checks. It caps both clips at 500 decisions, including the first 10 s of the 14 s dance.',
    '按评测器的抬脚和头部接触条件给出完成标志。两段动作均最多运行 500 个决策周期，14 秒舞蹈取前 10 秒。'),'result = dict(…)');
  const title=t('X2 follows a moving target','X2 全身动作跟踪');
  const summary=t('The silver robot uses noisy sensors to follow the blue reference. Each highlighted statement has run. C calls expand in the call list. Original includes the Python and C sources and both decoded data files. ',
    '银色机器人根据带噪声的传感器数据跟踪蓝色参考动作。高亮语句均已执行，调用列表可展开 C 函数。原始代码包含 Python、C 和两份解码后的参数。')+
    (wall?t('This run charges active browser time in place of CPU time.','本局用浏览器实际执行耗时代替 CPU 时间。'):
      t('This run disables the CPU deadline and computation delay. The selected transport delay still applies.','本局关闭 CPU 截止时间和计算延迟。所选传输延迟保留。'));
  return {index,lines,raw,guide:{title,summary,notes}};
}
