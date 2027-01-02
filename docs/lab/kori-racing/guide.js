export function guide(t){
  const config=[
    [1,28,'Decision number','决策序号','Increment before the start-up tests. The first camera frame makes decision one.','先增加序号再判断起步规则。第一帧对应第 1 次决策。'],
    [2,30,'Read the speed bar','读取车速条','Sum the 30 red values in rows 85–94, columns 12–14. Apply the published calibration. The driver never receives the velocity vector.','读取第 85–94 行、第 12–14 列的 30 个红通道像素并按原公式标定。驾驶程序不接收速度向量。'],
    [3,31,'Find road bands','寻找连续路段','Scan all 96 columns of row 54. The mask requires green below 155 and red strictly between 65 and 145. The strip under the map displays these red and green samples.','扫描第 54 行的 96 列。绿色小于 155 且红色在 65 与 145 之间才算道路。小地图下方的色带显示这 96 列红绿通道采样值。'],
    [4,33,'Choose the nearest band','选择最靠近中心的路段','Take the continuous run whose midpoint lies closest to column 47.5. Keep the previous steering angle if no road is visible.','选中点最靠近第 47.5 列的连续段。整行没有路面时沿用上次转向。'],
    [5,34,'Steer to the midpoint','转向路段中心','Multiply the signed offset in pixels by 0.032 and clip to [−1, 1]. First turn pauses on the first steering magnitude of 0.16 or greater after the 44 start-up steps.','像素偏移量乘以 0.032，限制到 [−1, 1]。「首个弯道」跳过起步的 44 步，停在首次转向幅度达到 0.16 的位置。'],
    [6,36,'Fixed target','固定目标速度','Both start here. Version 0 holds this target throughout.','两个版本都先设为 54。版本 0 全程保持该值。'],
    [7,38,'Clear road ahead','前方畅通距离','From row 64 toward row 4, count consecutive rows with road in all four center columns. The yellow crossbar marks the first interruption.','从第 64 行向上扫到第 4 行，计算中间四列同时为路面的连续行数。黄色横线表示首个中断位置。'],
    [8,39,'Set speed from visibility','根据视野调速','Above 19 clear rows, each additional row adds 0.87 to the target of 50.','畅通超过 19 行之后，每多一行，目标速度在 50 的基础上增加 0.87。'],
    [9,41,'Start straight','直行起步','Hold the steering at zero for the first 21 decisions.','前 21 次决策保持方向盘居中。'],
    [10,44,'Start-up target','起步速度','For the first 44 decisions use 65 while the camera zooms in.','相机拉近时，前 44 次决策把目标速度设为 65。'],
    [11,47,'Throttle limit','油门上限','Each decision starts with a cap of 0.65.','每次决策先把油门上限设为 0.65。'],
    [12,49,'Open the throttle','提高油门上限','Only on a clear straight, with steering below 0.045 in magnitude, more than 49 clear rows and speed above 50, allow up to 0.99.','仅在转向绝对值小于 0.045、畅通行数超过 49 且车速高于 50 时放宽至 0.99。'],
    [13,51,'Apply throttle','计算油门','The positive speed deficit times 0.09, capped by the limit.','低于目标的差值乘以 0.09，再应用油门上限。'],
    [14,52,'Brake','计算刹车','Braking starts more than two units above target and is capped at 0.3.','超过目标速度两个单位以上时刹车，上限 0.3。'],
    [15,28,'Read camera samples','读取相机像素','Render 710 channel values from live geometry. The scene overlay shows the locations in the driver’s camera before motion.','根据当前几何状态渲染 710 个通道值。叠加标记表示移动前相机的采样位置。'],
    [16,29,'Issue the command','发出指令','Steering, throttle and brake remain double precision, as in the original NumPy array.','转向、油门和刹车均保留原 NumPy 数组的双精度。'],
    [17,36,'Update return','更新累计回报','Each newly visited track tile pays 1,000 divided by the number of tiles. Each step costs 0.1. Leaving the field costs 100.','每块首次经过的路砖奖励 1,000 除以路砖总数。每步扣 0.1，出界扣 100。'],
    [18,37,'Stop condition','终止条件','Check Gymnasium’s lap condition, field exit and the 1,000-action deadline after every world step.','每步检查 Gymnasium 完圈条件、出界以及 1,000 步上限。']
  ];
  const wheels=[
    [62,'Steering motor','转向电机'],[63,'Grip limit','摩擦上限'],[65,'Wheel velocity','车轮速度'],
    [66,'Rear-wheel throttle','后轮油门'],[67,'Wheel spin','轮速'],[69,'Lock the wheel','锁死车轮'],
    [71,'Brake drag','制动阻力'],[74,'Combined slip','合成滑移力'],[76,'Limit the force','限制作用力'],
    [78,'Update wheel speed','更新轮速'],[80,'Apply tire force','施加轮胎力'],[85,'Advance Box2D','推进 Box2D'],[87,'Count new tiles','统计新增路砖']
  ];
  for(const [i,[line,en,zh]] of wheels.entries())config.push([i+19,line,en,zh,
    i<11?'The first number identifies the wheel (0–3). The tire model runs separately for each wheel before the world step.':
      i===11?'Integrate 20 ms with four tire forces and steering motors. The sampled camera stays fixed until the next decision.':'Count distinct track sensors reached since the previous integration.',
    i<11?'首位是车轮编号（0 至 3）。推进物理仿真前分别计算四个车轮。':
      i===11?'按四轮受力与转向电机推进 20 毫秒。保留本次输入直到下一次决策。':'读取与上一步相比首次接触的路砖数。']);
  const lines=config.map(([pos,line,en,zh,desc,cn])=>[pos,t(en,zh),t(desc,cn),pos<15?'driver.js':pos<19?'sim.js':'car.js']);
  lines.sort((a,b)=>order(a[0])-order(b[0]));
  return {lines,sourceLine:pos=>config[pos-1][1]};
}
const order=pos=>pos===15?0:pos===17||pos===18?pos+20:pos;
