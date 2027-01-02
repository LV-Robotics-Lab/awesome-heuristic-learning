export const fileOf=()=> 'native/src/controller.cpp';
export const fileName=()=> 'controller.cpp';
export const placeOf=n=>n;
export const value=op=>op[1];

// The WebAssembly trace selects the source lines. Loop taps summarize the
// calls made across all joints or observation fields, in source order.
const helpers={
  234:['AnkleCoordinates::policy'],
  258:['feet'],
  259:['measure'],
  263:['update_support'],
  344:['std::clamp',3],
  399:['std::copy_n',85],
  402:['std::copy_n',17],
  413:['std::clamp',15],
  418:['Balance::infer_after_transfer'],
  419:['Balance::infer'],
  422:['Balance::in_rescue','damped::shape'],
  439:['std::clamp',29],
  445:['AnkleCoordinates::raw'],
  452:['AnkleCoordinates::policy','Balance::issued']
};
export function stack(n){
  const owner='Controller::step',ops=helpers[n]||[];
  const calls=ops.filter(name=>typeof name==='string').map(name=>({
    path:owner+' › '+name,n:typeof ops[1]==='number'?ops[1]:1
  }));
  return {owner,calls};
}

export function tip(n,t){
  switch(n){
    case 233:return t(
      'Copy this sample so the controller can adjust readings without changing the original recording.',
      '复制当前采样，控制器可以校正读数，原始记录保持不变。');
    case 234:return t(
      'Subtract 0.5° from each ankle pitch reading to account for the encoder offset. The other 27 angles stay unchanged.',
      '左右踝关节的俯仰角各减去 0.5°，补偿编码器偏差。其余 27 个角度保持原值。');
    case 258:return t(
      'Follow the six joints of each leg from the pelvis to the ankle. Their angles determine the position and orientation of each foot relative to the pelvis.',
      '从骨盆沿每条腿的六个关节算到脚踝，用关节角求出双脚相对骨盆的位置和朝向。');
    case 259:return t(
      'Use gravity to find vertical. Average the distances from the pelvis to the two soles and check whether the feet are level enough to trust the height estimate.',
      '用重力确定竖直方向，对骨盆到两脚底的垂直距离取平均，并检查双脚是否足够平稳，让高度估计可信。');
    case 263:return t(
      'Estimate how much weight the feet carry. The support logic uses this estimate to decide whether G1 can balance on the ground.',
      '估计双脚承受了多少重量，支撑逻辑据此判断 G1 能否进入地面平衡控制。');
    case 275:return t(
      'When ground support is uncertain, the controller guards the legs. It can still probe for contact before returning to normal balance control.',
      '地面支撑尚未确认时，控制器保护双腿。它可以先探测接触，再恢复常规平衡控制。');
    case 344:return t(
      'Limit how quickly forward, lateral and turning speeds approach the requested values. Acceleration and braking have separate limits.',
      '限制前进、侧移和转向速度每次向指令值靠近的幅度。加速和减速分别设限。');
    case 359:return t(
      'During continuous motion the gait clock advances by 0.025 of a cycle per tick. On restart, foot spacing and forward speed determine which leg leads.',
      '连续运动时，步态时钟每轮前进 0.025 个周期。重新起步时，用两脚前后间距和前进速度决定先迈哪条腿。');
    case 399:return t(
      'Fill all five slots of each observation history with the first reading. This gives the solver a complete initial history.',
      '把每项观测的首个读数复制到五个时间槽，给求解器一段完整的初始历史。');
    case 402:return t(
      'After dropping the oldest sample, append the current reading to each of the 17 observation histories. Each holds five samples.',
      '移走最早的采样后，给 17 组观测历史各补上最新读数，每组保留五次采样。');
    case 413:return t(
      'While waiting for support, work backwards through the smoothing filter to move each joint toward its hold angle in limited steps.',
      '等待支撑时，从平滑滤波公式反推输入，让各关节逐步靠近保护姿态，限制每次的移动幅度。');
    case 418:return t(
      'After ground support returns, resume the balance solver without the usual startup impulse.',
      '地面支撑恢复后重新启动平衡求解器，跳过通常的启动脉冲。');
    case 419:return t(
      'The balance solver uses the recent observations and a model of G1 to compute 15 raw actions for the legs and waist. Each action will be scaled to an angle.',
      '平衡求解器结合近期观测和 G1 机体模型，计算双腿和腰部的 15 个原始动作量。之后每个动作量会按比例换算成角度。');
    case 422:return t(
      'The damping logic can soften the change from the previous action as the feet take the load.',
      '双脚开始承重时，阻尼逻辑可以减缓新旧动作之间的突变。');
    case 425:return t(
      'Blend the previous action with the new one. A larger beta gives the new request more weight.',
      '将上轮动作与新动作加权混合。beta 越大，新动作占比越高。');
    case 426:return t(
      'Multiply the smoothed action by this joint’s scale and add the result to its nominal angle. The arms follow separate references.',
      '平滑后的动作量乘以该关节的缩放系数，再加上标称角，得到期望角。手臂另有参考指令。');
    case 439:return t(
      'Read the queued request, enforce the joint limits and cap how far the target can move in one tick.',
      '读取队列里的指令，先约束关节角度范围，再限制一轮内目标角可以改变多少。');
    case 445:return t(
      'Add 0.5° back to each ankle pitch target to express it in encoder coordinates. The controller checks the ankle limits once more.',
      '两个踝关节俯仰目标角各加回 0.5°，换回编码器坐标。随后再检查一次踝关节限位。');
    case 452:return t(
      'Pass consecutive target angles to the load estimator and motion predictor. These are requests, so the measured joint angles can still differ.',
      '把相邻两轮的目标角传给负载估计器和运动预测器。关节实测角可能与这些指令不同。');
    case 469:return t(
      'Keep the updated history, gait phase and targets for the next tick. The next set of sensor readings comes from the recording.',
      '保存更新后的观测历史、步态相位和目标角，供下一轮使用。下一组传感器读数来自实录。');
  }
}
