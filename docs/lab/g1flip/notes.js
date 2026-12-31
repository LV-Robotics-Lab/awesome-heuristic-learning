// Each key is emitted at the point of execution in the solver or controller.
// The lines condense the TypeScript into statements that fit in the reader.
export function explain(turns,zh){
  const t=(en,cn)=>zh?cn:en;
  const single=turns===1;
  const rows=[
    ['sense','state = sense(data, pelvis, torso)',t(
      'At 1 kHz MuJoCo reports joint angles and rates, body rotations and center of mass velocity. Unwrapping the pitch lets the angle pass 360°. The opening frame follows 160 ms of contact settling.',
      'MuJoCo 每毫秒给出关节角与角速度、刚体姿态和质心速度。把相邻的俯仰角连起来，就能越过 360°。初始画面前已有 160 毫秒的接触稳定过程。')],
    ['sole','contacts, gap = probe(plane, feet)',t(
      'Four small spheres under each foot probe the actual floor normal. A gap of zero or less counts as support. A hand hitting the floor cannot trigger the landing code.',
      '每只脚下有四个检测球。沿地面法向测量间隙，非正值才算接触。手碰到地面不会被当作脚落地。')],
    ['limits','audit(joints, speeds, contacts)',t(
      'Track peak joint speed, any joint limit violation and contacts away from the soles. The motor torque limit is separate. The knees are capped at '+(single?120:139)+' N·m in this run.',
      '记录最大关节速度、是否越过关节限位、脚底以外是否发生接触。电机另有扭矩上限，本次膝关节限制为 '+(single?120:139)+' 牛·米。')],
    ['rest','if t < 0: servo(rest)',t(
      'The controller clock starts 240 ms after the visible clock. A proportional term corrects the difference between target and measured joint angles. A damping term resists motion.',
      '控制器的零时刻比画面晚 240 毫秒。比例项根据目标角与实际角度的偏差发力，阻尼项根据关节转速减缓运动。')],
    single&&['crouch','elif t < 605: servo(crouch(t))',t(
      'The robot bends from its starting stance toward the first push pose. The target changes smoothly over 565 ms. The joint angles still come from physics.',
      '从准备姿态下蹲到第一个蹬地目标，目标角在 565 毫秒内平滑过渡。实际关节角由动力学决定。')],
    ['drive',single?'elif launching: servo(push(t))':'elif launching: push(t, state, ctrl)',single?t(
      'The leg targets advance through a short push sequence. Takeoff needs upward speed, all eight points off the ground and more than 3 mm of clearance. The controller records this slightly after the last toe leaves the ground.',
      '关节目标依次经过一组蹬地动作。离地判定需要质心向上、八个点全部离开地面且间隙大于 3 毫米，通常略晚于最后一个脚尖离地。'):t(
      'The closest calibrated surface determines the launch table. The reference is interpolated at the current time. Measured pelvis pitch and pitch rate change the ankle torque as the robot pushes off.',
      '先按地面参数选出蹬地表，再按时间插值得到目标值。控制器会根据骨盆实测俯仰角及角速度调整踝关节力矩。')],
    ['air','if took_off: air = t - takeoff',t(
      'The time since detected takeoff selects a flight target until the robot is descending and the first foot contacts the floor. After landing this clock keeps running, but the motor targets switch to time since impact.',
      '离地计时用于选择空中目标。下降时一旦脚底着地，动作便改用落地后的时间。此处的离地计时仍继续增加。')],
    single&&['plan','if needs_plan: plan = predict(air)',t(
      'Once, on descent, the policy copies the simulation state and tests up to four ways of opening the legs. Each trial predicts ankle placement and foot angle. Only the selected timing and ankle correction are used on the live robot.',
      '下降时只触发一次。复制物理状态，最多试算四次展体，预测踝关节位置和足底角度。当前机器人只采用选出的展体时间与踝关节修正量。')],
    ['fly',single?'if flying: airborne(air, plan)':'if flying: fly(air, state, ctrl)',single?t(
      'The robot draws its knees toward the chest and then extends into a brace. Torques change the pose. The trajectory of the whole center of mass follows gravity.',
      '双膝向胸部收起，再按计划伸腿准备缓冲。电机力矩改变姿态，整体质心在重力下做抛体运动。'):t(
      'The time since takeoff selects a reference for the hips, knees, arms and waist. The program closes the loop on joint errors. Root position and orientation remain free throughout the jump.',
      '根据离地时间取髋、膝、臂和腰部的目标角，按实测关节误差计算力矩。整个腾空阶段，骨盆的位置和朝向都没有被写死。')],
    ['land',single?'if landed: brace(age, state.vx)':'if landed: land(age, state, ctrl)',t(
      'Knees soften at impact. As stiffness returns, forward speed corrects the ankle torque. Full support and low speed must persist before the final stability check can pass.',
      '落地时先屈膝缓冲，再恢复刚度。踝关节根据前进速度修正力矩。最后还须保持支撑并把速度降下来。')],
    ['phase','phase = update_result',t(
       'The controller reports the phase after writing all 29 motor torques. Inspect Calls to see which branch ran, including the private state used for a prediction.',
      '控制器返回这一拍实际使用的动作阶段。展开调用记录可以看到写入 29 路力矩时走了哪个分支，以及预测时使用的独立仿真。')],
    ['frame','record(state, ctrl, body_poses)',t(
      'Store the live observation and torques before integration. The renderer applies 30 body poses to the G1 meshes. These samples can be compared with the author’s solver output one millisecond at a time.',
      '积分前记录本拍的观测和力矩。渲染器把 30 个刚体的姿态应用到 G1 网格上。每一毫秒都可以和作者求解器的输出比较。')],
    ['step','mj_step(model, data)',t(
      'Advance the same free-floating robot by 1 ms with the limited motor torques, gravity and contacts. The last recorded frame has no following step.',
      '施加受限力矩、重力和接触力，使浮动基座机器人前进 1 毫秒。末帧只记录，不再向后积分。')],
    ['end','passed = completed(motion)',single?t(
      'The single flip includes rotation during takeoff and landing. The author checks for one uninterrupted flight, safe joint angles, no other contacts and a stable finish. The purely airborne angle can be below 360°.',
      '单周包含蹬地和落地时的转角。作者检查一次连续飞行、不超关节限位、无额外接触和最后站稳。纯腾空期间的转角可以小于 360°。'):t(
      'During one flight the pelvis and torso must both rotate at least '+turns*360+'°. There can be no second takeoff. The test also checks contact, speed and pitch over the last 200 ms.',
      '一次连续腾空期间，骨盆和躯干都要转满 '+turns*360+'°。落地后不允许再次腾空，最后 200 毫秒还要检查接触点数、速度和俯仰角。')]
  ].filter(Boolean);
  return {keys:new Map(rows.map(([key],i)=>[key,i])),lines:rows.map(x=>x[1]),guide:{
    title:t('When should G1 straighten its legs?','G1 在什么时候伸腿？'),
    summary:single?t('A single flip uses one short forecast on the way down. Watch the contact points disappear at takeoff and return as the feet brake the fall. The displayed code summarizes the live TypeScript solver.',
      '单周动作在下降时做一次短时预测。留意离地时消失的接触点，以及双脚落地缓冲时重新出现的接触点。右侧代码概括了实际运行的 TypeScript。'):t('One push must supply enough rotation for the whole flight. Ground-specific tables set the targets. The robot measures its joints every millisecond and corrects the torques. The displayed code summarizes the live TypeScript solver.',
      '一次蹬地要为整个腾空阶段提供足够的转动。地面参数决定参考表，机器人每毫秒读取关节状态并调整力矩。右侧代码概括了实际运行的 TypeScript。'),
    notes:rows.map(x=>x[2])
  }};
}
