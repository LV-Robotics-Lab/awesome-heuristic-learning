// Position 251 identifies the end of the solve loop, also on L252.
export function program(t,sphere){
  if(sphere)return {size:'JS + Wasm',file:'index.html',lines:[
    [311,t('Advance the driver','推进仿真'),t('Each step spans 1/300 s. The worker calls the released driver with the drape scene and fixed level 0.','每步 1/300 秒。后台调用原网页驱动程序，采用落布场景和固定的第 0 档。')],
    [266,t('Compute air drag','计算空气阻力'),t('The background wind is zero. Moving triangles still feel aerodynamic drag.','环境风速为零，运动中的三角面仍受空气阻力。')],
    [245,t('Prepare contacts','准备接触'),t('The Wasm module starts from inertial targets and limits moves to keep layers apart. The sphere and floor enter as contact constraints.','Wasm 模块从惯性目标出发，限制位移以防布层相穿。球体和地面提供接触约束。')],
    [216,t('Measure force imbalance','计算力残差'),t('The gradient kernel returns the residual norm in newtons before the solve and after each correction.','梯度内核在求解前和每次修正后返回残差范数，单位为牛顿。')],
    [252,t('Apply a correction','修正顶点位置'),t('The update runs inside the original SIMD binary. The mesh shows its returned coordinates. No JavaScript fallback is substituted.','修正在原始 SIMD 二进制内运行。网格显示实际返回的坐标。')],
    [251,t('Check convergence','判断收敛'),t('The ratio compares final and initial gradient norms. The original solver also checks an absolute force threshold, so a nearly balanced sheet may take zero updates.','末次梯度范数除以初始值。原程序还检查绝对力阈值，因此近乎平衡时可能不做修正。')],
    [267,t('Handle a failed step','处理未收敛步'),t('If convergence fails, reset solver memory and retry with half steps. This line lights only when that branch runs.','如果未收敛，清空求解器记忆并用半步重试。只有实际进入该分支才高亮。')],
    [261,t('Commit contacts','提交接触结果'),t('Finish updates velocities, loads and the clock. The sphere count includes vertices with positive sphere load, excluding floor forces.','完成速度、载荷和时钟更新。球面计数只统计对球体有正接触载荷的点，不含地面接触。')]
  ]};
  const file='example.py';
  return {size:'4,885 B',file:'rule.py',lines:[
    [26,t('Predict free motion','预测自由运动'),t('Gravity and velocity predict each vertex at the next 1/300 s step. Two pinned corners stay at their rest positions.','重力和速度预测下一个 1/300 秒各顶点的位置，两个固定角保持原位。'),file],
    [27,t('Measure initial residual','测量初始残差'),t('The initial gradient norm measures force imbalance at the predicted positions. The 576 points share a mass of 30 g.','预测位置处的梯度范数衡量受力不平衡。576 个点的总质量为 30 克。'),file],
    [29,t('Evaluate forces','计算受力'),t('Springs connect both thread directions and both diagonals. Each free point also resists deviation from its inertial target.','弹簧连接经纬两个方向和两条对角线。自由点偏离惯性目标时也会受到恢复力。'),file],
    [51,t('Detect a new step','识别新时间步'),t('The rule estimates whether the last move and gradient change still agree. It receives no external time-step signal.','程序判断上次位移与梯度变化是否仍然相符。求解规则没有外部时间步信号。')],
    [56,t('Start a new history','重置步内历史'),t('Store the new initial gradient. A previous step can supply one extra correction pair when curvature permits.','保存新的初始梯度。如果曲率合适，上一时间步能再提供一对修正信息。')],
    [37,t('Fit the local model','拟合局部模型'),t('Each vertex combines its statistics with its immediate neighbors. Three shared coefficients fit stiffness, coupling and inertia to moves and gradient changes.','顶点与一环邻点合并统计量。三个共享系数从位移与梯度变化中拟合刚度、耦合和惯性。')],
    [67,t('Solve for a direction','求修正方向'),t('Use the last few correction pairs and up to eight conjugate gradient sweeps on the fitted model. The first move uses a fixed scale.','使用近期的修正对，并在拟合模型上最多做八轮共轭梯度迭代。首次位移采用固定比例。')],
    [69,t('Limit the move','限制位移'),t('Limit the direction using previous moves and add it to the step history. The norm covers all vertices before pins are applied.','根据前几次位移限制本次移动并累计到历史中。此处范数涵盖施加固定条件前的全部顶点。')],
    [30,t('Update the mesh','更新网格'),t('Zero the pinned displacements and apply the correction. The display tracks the lowest vertex. Select any point to inspect the largest absolute relative length change among its incident springs.','固定点位移归零后应用修正。画面跟踪最低顶点。点选任一位置可查看邻接弹簧最大的相对长度变化绝对值。'),file],
    [31,t('Recover velocity','恢复速度'),t('After ten corrections, divide displacement over the complete step by its duration. The same solver memory carries over.','完成十次修正后，用整步位移除以步长得到速度。保留求解器的内部记忆。'),file],
    [32,t('Report residual','报告残差比'),t('Every 30 steps the example prints the final gradient norm divided by the initial norm. This metric measures the solve at that time step.','原程序每 30 步输出一次最终梯度范数与初始范数之比。该指标衡量当前时间步的求解效果。'),file]
  ]};
}
