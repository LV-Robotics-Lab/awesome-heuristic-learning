// Stops identify source file plus line in the verified original. The generator
// decides which of the branch-specific yield expressions actually runs.
const entry=[88,91,93,103,115,121,128,130];
const trim=[177,191,220,222],approach=[352,374,376,396,405,407,471,475];
export function stops(version){
  const first=version==='first';
  return [first?228:479,first?233:486,...(first?[]:approach),...entry,...trim,231,234,241,252,277,298];
}

export function explain(t,n){
  if(n===228||n===479)return [t('Read the pose','读取车身状态'),t('x and y are the chassis position in metres, h is yaw in radians and v is signed speed. The policy receives exact simulator state. It ignores the measured wheel angle and reads the limited steering command st instead.','x、y 是车身位置（米），h 是航向角（弧度），v 为有符号车速。策略接收仿真真值，略过实测轮角，读取限速后的转向指令 st。')];
  if(n===233||n===486)return [t('Resume the plan','继续执行计划'),t('act refreshes the state before resuming a Python generator. Its loops and local variables persist across calls. Round 2 can drive from a distant start to a suitable entry pose.','每次调用 act 都先更新状态，再恢复 Python 生成器的循环和局部变量。第二版会从远处先开到适合倒车的区域。')];
  if(approach.includes(n))return [t('Approach the slot','接近车位'),t('Round 2 checks whether the car can start its parking manoeuvre. If necessary it drives or shuttles into position. The last field stays zero to defer the final hold.','第二版先检查能否直接入库。必要时先行驶或来回挪动，最后一项设为零，暂不计入最终停稳时间。')];
  if([...entry,...trim].includes(n)){
    const title=n<100?t('Set up the turn','调整起点'):n<121?t('Reverse into the slot','倒入车位'):n<=130?t('Countersteer','反打方向'):t('Align and stop','摆正并停稳');
    return [title,t('This yield returns a steering target between −1 and 1, throttle and brake between 0 and 1, gear (+1 forward or −1 reverse), and permission to count a stop. The highlighted line is where the generator paused.','此处 yield 输出转向目标（−1 到 1）、油门和刹车（0 到 1）、挡位（+1 前进，−1 倒退）和停稳计分许可。高亮行是生成器实际暂停的位置。')];
  }
  switch(n){
    case 231:return [t('Apply controls','应用指令'),t('At 10 Hz, the steering input can change by at most 0.15. The gearbox ignores shifts above 0.05 m/s. Idle throttle can creep the car forward or backward.','每秒下发 10 次指令，单步转向变化不超过 0.15。车速高于 0.05 米/秒时不接受换挡。怠速油门可让车缓慢移动。')];
    case 234:return [t('Advance the wheels','推进车轮动力学'),t('Chrono synchronizes the engine, steering rack and four TMeasy tires every 2 ms. The display uses the resulting spindle transforms. Contact can end a cycle before its 50th step.','Chrono 每 2 毫秒同步发动机、转向机构和四个 TMeasy 轮胎。画面读取实际轮轴位姿。若发生碰撞，本周期会提前结束。')];
    case 241:return [t('Check clearance','检查间隙'),t('The planar safety check includes both mirrors, the 4.92 × 1.86 m body and the curb. Gap reports the latest sampled distance to another car. The evaluator also checks for physical contacts.','平面安全检测覆盖两个后视镜、4.92 × 1.86 米车身和路沿。间隙是最近一次采样时与其他车的距离。评测器还会检查物理碰撞。')];
    case 252:return [t('Read wheel angles','读取实际轮角'),t('The final component of state averages both front steering angles. The two wheels can point at different angles while turning.','状态的末项是前轮转角均值。转弯时左右前轮角度可以不同。')];
    case 277:return [t('Hold for 0.5 s','停稳 0.5 秒'),t('Stay inside the slot for five consecutive observations with yaw within 3°, both curb-side corners within 30 cm and speed at most 0.03 m/s. Apply at least 15% brake, no gas, and enable the finish flag.','连续五次观测都需在车位内，航向偏差不超过 3°，靠近路沿的两个角距路沿均不超过 30 厘米，车速不超过 0.03 米/秒。还需允许结束、油门清零并至少踩下 15% 刹车。')];
    case 298:return [t('Score the trial','评估本次停车'),t('V3 scores successful attempts on shifts, elapsed time, clearance, width, placement and smoothness. A collision, overspeed or timeout scores zero.','V3 从换挡、耗时、间隙、占用宽度、停车位置和平顺性评价成功停车。碰撞、超速或超时计零分。')];
  }
}
