// Executed stops. The display shortens tensor expressions. Original files
// and the line numbers in each explanation refer to the verified inputs.
export function program(method,t,code){
  const model=method==='adaptive'||method==='fixed',gate=method==='threshold';
  const stops=[
    ['change','scale_bodies(mass, inertia, factor)',t('The evaluator changes seven bodies together. This line runs once before the controller sees the next observation. No positions or velocities are reset.','评测器只在切换时执行一次，同步缩放七个刚体的质量和转动惯量，保留姿态与速度。'),'inertia/world.py 33–40'],
    ['obs','o = observe() + noise[t]',t('The actor receives eight positions and nine clipped velocities. Values shown are height, pitch and forward speed. The mass and switch time are hidden from the actor.','输入为八项位置和九项限幅后的速度。此处显示高度、俯仰角与前进速度。程序看不到质量和切换时间。'),'inertia/world.py 41'],
    ...model?[
      ['begin','self.mass = Mass()',t('Start with half the prior weight at normal mass. The remaining half spans 48 alternatives from 0.76× to 1.24×. The flag shows whether the start looked noisy.','标准质量的初始权重为一半，另一半分配给 0.76 至 1.24 倍间的 48 个候选值。标志显示初始观测是否像有噪声。'),'inertia/policy.py 11–14'],
      ['response','active = detect_ankle_error()',t('The direct controller compares torque estimated from a swinging foot with the average of its last two ankle commands. A discrepancy above 0.115 activates correction.','根据腾空脚的运动反推踝力矩。与前两步踝指令均值相差超过 0.115 时启用修正。'),'direct/policy.py 62–71'],
      ['measure','posterior.observe(impulse, commands)',t('One accepted impulse reweights all 49 possible masses. Multiple measurements can arrive in one step. The values are the updated mean, standard deviation and number of observations accepted so far.','每个有效冲量更新 49 个候选质量的概率。一步可能接收多次测量。依次显示更新后的均值、标准差和累计有效测量数。'),'inertia/posterior.py 58–76'],
      ['posterior','m, sd, n = posterior.summary()',t('The latest estimate can stay unchanged during ground contact or when a speed saturates. Calls shows the torso and foot checks actually made.','着地或速度饱和时可能没有新证据。可在调用中检查当步的躯干和足部计算。'),'inertia/policy.py 26'],
      method==='fixed'?['fixed','FixedMass.compensate()',t('This ablation still estimates mass but never uses that estimate to change the gain. Noise, delay and pose corrections remain available.','去掉质量补偿后仍估计质量，增益保持为 1，噪声、时延和姿态修正照常运行。'),'inertia/world.py 11–14']:
      ['gain','scale = m**.82 if abs(m-1) > .02 else 1',t('A departure above 2% updates the gain. Three accepted readings and a gap larger than both 5% and three standard deviations activate correction. A gain only affects motors when correction is active.','估计值偏离 2% 时调整增益。累计三次有效观测且偏差同时超过 5% 和三个标准差时启用修正。修正开启后增益才作用于电机。'),'inertia/policy.py 29–34'],
      ['residual','error = motion - integrated_velocity',t('Compare the measured change in height and pitch with the prediction from two successive velocity samples.','用连续两帧的速度预测位移，与实测高度和俯仰角变化做差。'),'inertia/policy.py 51–52'],
      ['trigger','active |= noisy or lag > .5',t('The flags show whether noise was detected, how likely a delayed response is and whether the correction is on.','依次显示噪声标志、时延估计和修正开关。'),'inertia/policy.py 61–62'],
      ['filter','x = filter_clipped_sensors(o)',t('Fuse a motion prediction with the reading, allowing for velocities clipped at 10. Only the noisy branch runs this filter.','只在检测到噪声后融合运动预测与传感器读数，同时处理速度限幅。'),'inertia/policy.py 63–79'],
      ['choose','cfg = select_feedback(noisy, scale)',t('The selected set controls lead, sensor gain, bias, output and command history. See inertia/settings.py in Original for every coefficient.','本组参数控制超前、传感器增益、偏置、输出和历史指令。原始代码中的 inertia/settings.py 列出所有系数。'),'inertia/policy.py 87–93'],
      ['adapt','x = correct_sensors(x, cfg)',t('The selected gains transform the inputs to the underlying gait. Here are the corrected height and pitch.','按所选参数变换基础步态输入。这里显示修正后的高度与俯仰角。'),'inertia/policy.py 94–97']
    ]:gate?[
      ['gate','clean = likelihood_ratio >= 1',t('Use height and pitch errors to decide if this frame looks clean. There is no mass inference.','用高度与俯仰角误差判断这帧是否有噪声，不估计质量。'),'review/torso.py 24–33'],
      ['height','z = predict_z + .35*(o[0]-predict_z)',t('Configuration 1 corrects only torso height when the frame fails the test.','配置 1 仅在检测到噪声时修正躯干高度。'),'review/torso.py 38–42']
    ]:[],
    ['reach','reach = foot_position(thigh, shin)',t('Compute the horizontal reach of the right and left feet relative to the hips.','计算右脚与左脚相对髋部的水平距离。'),'walker.py 21'],
    ['support','load = clip(1 - 8*gap, 0, 1)',t('Foot clearance estimates how much each leg supports the body. These are dimensionless support weights.','由脚底离地间隙估算双腿各自的支撑权重，无量纲。'),'walker.py 29'],
    ['phase','lead, swing = compare_legs()',t('Foot reach and hip velocities set stride timing. A short initial bias breaks the symmetry.','足部位置和髋关节速度决定迈步时机。短暂的起步偏置打破左右对称。'),'walker.py 32–35'],
    ['hip','drive = hip_feedback()',t('Two hip commands before saturation. Torso lean, speed and opposite-leg support all affect these values.','限幅前的两个髋关节指令，受身体倾斜、速度和对侧腿支撑状态影响。'),'walker.py 38–51'],
    ['knee','bend = knee_feedback()',t('The knees bend to clear the ground, then extend to support the torso.','膝关节屈曲让脚越过地面，伸展支撑躯干。'),'walker.py 53–76'],
    ['ankle','toe = ankle_feedback()',t('The two ankle signals control toe-off. Six joint outputs are then bounded with tanh.','踝关节信号调节蹬地，随后对六个关节输出用 tanh 限幅。'),'walker.py 78–100'],
    ...model?[
      ['base','action = Walker2d(x, step)',t('The base walker has returned a bounded command for each right and left hip, knee and ankle.','基础控制器已经算出左右腿髋、膝、踝的六项限幅指令。'),'inertia/policy.py 98'],
      ['mix','action = mix(action, previous, scale)',t('Apply the selected output gains and history, rescale the result and clip each motor to ±1. This branch runs only when active.','仅在启动修正时，将输出增益与上一帧指令混合，再按质量增益缩放并限制到 ±1。'),'inertia/policy.py 100'],
      ['history','prior, previous = previous, action',t('Keep two actual commands for the next impulse check.','保留最近两次指令供下一步冲量估计。'),'inertia/policy.py 101']
    ]:[],
    ['command','data.ctrl[:] = command',t('Write the six returned signals to the right leg first, then the left. Each actuator uses a gear of 100.','按右腿、左腿顺序写入六项电机指令，传动比为 100。'),'Walker2d-v5'],
    ['physics','mj_step(model, data, nstep=4)',t('Four 2 ms substeps advance the pose by 8 ms. The displayed speed uses horizontal displacement over this interval.','四个 2 毫秒的物理子步推进姿态。显示的速度由这 8 毫秒内的水平位移得到。'),'Gymnasium 1.2.3'],
    ['reward','total += vx + healthy - .001*(u @ u)',t('Height must stay strictly between 0.8 and 2 m and pitch within ±1 radian. The published completion metric counts episodes reaching step 1,000.','躯干高度必须严格在 0.8 到 2 米之间，俯仰角绝对值小于 1 弧度。发布统计按是否达到第 1,000 步计算。'),'Walker2d-v5']
  ];
  const title=t('Can it feel a change in weight?','它能察觉体重变化吗？');
  const summary=t('Only motion reaches the controller. Step through the switch and watch which measurements change the commands. Each row groups a calculation in the original files.','控制器只接收运动观测。逐步查看质量切换，观察哪些测量真正改变了指令。每行对应原文件中的一组计算。');
  // Take the executed expressions from their authenticated files. Model
  // setup, the four-step evaluator and multi-line updates have short labels.
  const direct={
    response:['direct/policy.py',70],measure:['inertia/posterior.py',74],
    gate:['review/torso.py',33],height:['review/torso.py',42],
    ...Object.fromEntries(Object.entries({reach:21,support:29,phase:35,hip:51,knee:76,ankle:99})
      .map(([k,n])=>[k,['walker.py',n]])),
    ...Object.fromEntries(Object.entries({begin:13,posterior:26,gain:34,residual:52,trigger:62,
      filter:79,choose:93,adapt:97,base:98,mix:100,history:101}).map(([k,n])=>[k,['inertia/policy.py',n]]))
  };
  const lines=stops.map(([key,fallback])=>{
    if(!direct[key])return fallback;
    const [file,n]=direct[key];
    return code[file].split('\n')[n-1].trim();
  });
  return {ids:Object.fromEntries(stops.map(([key],i)=>[key,i])),lines,
    guide:{title,summary,notes:stops.map(([, ,note,src])=>note+' · '+src)}};
}
