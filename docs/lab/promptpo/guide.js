// Boundaries in the two pinned act methods. These annotations never choose
// the control path or supply numeric values to the running policy.
export function notes(key,r,t){
  const groups={
    reach:r===1?[
      [16,'Arm geometry','连杆长度','The two lengths locate the fingertip relative to the base.','两段长度决定指尖相对基座的位置。'],
      [25,'Joint sensors','关节观测','Read both angles and angular velocities from the measured joint state.','从关节状态读取两段转角和角速度。'],
      [31,'Target error','目标偏差','Reverse the observed tip-minus-target displacement to point toward the goal.','把观测中的指尖相对目标偏移取反，得到指向目标的向量。'],
      [40,'Link orientation','连杆方向','The forearm direction depends on the sum of shoulder and elbow angles.','第二段的方向取决于两个关节角之和。'],
      [49,'Jacobian','雅可比矩阵','Each column describes how one joint moves the tip along x and y.','每列给出一个关节转动时，指尖在 x 和 y 方向的变化率。'],
      [56,'Fingertip velocity','指尖速度','Multiply the Jacobian by joint rates to estimate fingertip velocity.','用雅可比矩阵乘关节速度，估算指尖的平面速度。'],
      [64,'Virtual spring','虚拟弹簧','A target-directed force pulls the tip in. Velocity feedback damps the motion.','按位置偏差把指尖拉向目标，速度反馈减缓过冲。'],
      [68,'Joint effort','关节力矩','Transpose the Jacobian to turn planar force into two joint commands.','用雅可比矩阵的转置把平面力转成两个关节指令。']
    ]:[
      [10,'Arm geometry','连杆长度','Use both link lengths to solve the two-link geometry.','用两段连杆长度求解目标关节角。'],
      [16,'Joint sensors','关节观测','Read two joint angles and two angular velocities.','读取两关节的角度与角速度。'],
      [21,'Target coordinates','目标坐标','The last two generalized positions encode the fixed target in metres.','广义位置的最后两项给出固定目标的平面坐标，单位为米。'],
      [31,'Reachability','可达范围','Scale the target inward only when it lies beyond full extension. Skipped rows did not run.','目标在手臂伸直后仍够不到时才向内缩放。跳过的行没有执行。'],
      [38,'Elbow angle','肘部夹角','The cosine rule gives the elbow angle magnitude. Clipping protects the inverse cosine.','用余弦定理求肘角大小，先限幅再取反余弦。'],
      [47,'Two elbow bends','两种弯肘方向','The loop visits both signs of the elbow angle. Open Calls to inspect either visit.','循环分别检查正负两个肘角，可在“调用”中回看每次取值。'],
      [55,'Shoulder angle','肩关节目标','Solve the shoulder angle consistent with this elbow bend and target.','对当前弯肘方向，求能到达目标的肩关节角。'],
      [64,'Select the closer pose','选择较近的姿态','Wrap both differences into one turn and keep the smaller squared joint displacement.','把关节差折回一圈内，保留两个角位移平方和更小的构型。'],
      [73,'Drive and damp','驱动与阻尼','Scale each selected angle error and subtract a velocity term to slow the approach.','按关节偏差分别产生驱动力，再减去速度项，让手臂接近目标时减速。']
    ],
    swim:[
      [r===1?42:52,'Stroke clock','划动时钟','Advance the policy clock by the time between Gym decisions.','用相邻两次 Gym 决策之间的仿真时间推进策略时钟。'],
      [r===1?51:59,'Joint feedback','关节反馈','Read both hinge angles and rates. The controller does not use the forward displacement.','读取两处铰链的角度和角速度，控制器不使用前进位移。'],
      [r===1?56:64,'Phase lag','相位差','The rear joint trails the front one, creating a travelling bend.','后关节的相位落后于前关节，弯曲由前向后传递。'],
      [r===1?59:67,'Stroke targets','划动目标','A sine sets the desired angle. Its derivative specifies how fast that angle should change.','正弦给出目标角，正弦的导数给出目标角速度。'],
      [r===1?62:70,'Track the wave','跟踪波形','Correct both angle and rate errors. Compare the gains and frequency under Parameters.','同时修正角度和角速度偏差。可在“参数”里比较两轮的增益与频率。']
    ],
    hopper:r===1?[
      [47,'Read sensors','读取传感器','For this observation type the program extracts the Gym vector.','当前观测类型让程序走提取 Gym 向量的分支。'],
      [66,'Height and posture','高度与姿态','Separate height, tilt, joint angles and rates.','分开读取高度、躯干倾角、各关节角度及角速度。'],
      [72,'Correct tilt','纠正倾斜','Adjust the thigh target from the torso tilt, then apply joint damping.','根据躯干倾角改变大腿目标，并加入关节阻尼。'],
      [83,'Extension or retraction','伸腿或收腿','The height threshold selects a target and a knee gain. It does not test contact forces.','程序按高度阈值选择目标与膝关节增益，没有读取接触力。'],
      [90,'Knee and foot','膝与脚','The knee tracks the selected target. The foot tracks a neutral angle.','膝关节跟踪选定角度，脚回到中立角。']
    ]:[
      [59,'Read sensors','读取传感器','Select the vector in the observation object passed to act.','从传给 act 的观测对象中取出向量。'],
      [73,'Height and speed','高度与速度','The later policy also reads forward velocity.','后期策略还读取前进速度。'],
      [84,'Extension or retraction','伸腿或收腿','The height threshold switches the leg target between push and recovery.','按高度阈值在蹬伸和回收目标之间切换。'],
      [99,'Foot placement','落脚位置','Combine tilt with a bounded speed correction to set the thigh target.','把躯干倾斜和限幅后的速度误差合并，设定大腿目标角。'],
      [105,'Joint feedback','关节反馈','Compute the thigh and foot commands using measured angles and rates.','根据实际角度和角速度计算大腿和脚的控制量。']
    ],
    ant:r===1?[
      [26,'Gait time','步态时间','Advance the gait once per control call.','每次控制调用推进一次步态时钟。'],
      [36,'Eight joints','八个关节','Select joint angles and rates from the Gym vector.','从 Gym 向量中选出关节角度和角速度。'],
      [44,'Phase opposition','相反相位','Two sine waves are separated by half a period.','两条正弦曲线相差半个周期。'],
      [64,'Hip and ankle targets','髋与踝的目标角','Each leg gets a hip swing and an ankle bend from one of the waves.','每条腿按其中一个波形计算髋关节摆动和踝关节弯曲目标。'],
      [89,'Actuator order','电机顺序','Reorder joint readings and targets to correspond to the eight actuator slots.','重排各关节的读数与目标，逐项对应八个电机。'],
      [98,'Joint feedback','关节反馈','Drive each joint toward its target while damping angular velocity.','推动各关节接近目标角度，并根据角速度加入阻尼。']
    ]:[
      [35,'Gait time','步态时间','Advance the gait once per control call.','每次控制调用推进一次步态时钟。'],
      [54,'Actuator order','电机顺序','Reorder the eight measured angles and rates into motor order.','把八个关节的角度和角速度重排为电机顺序。'],
      [64,'Phase components','相位分量','Sine and cosine place the ankle bend a quarter cycle from hip swing.','用正弦和余弦让踝部弯曲与髋部摆动错开四分之一周期。'],
      [79,'Ankle targets','踝关节目标','Set opposite bends around a constant ankle bias.','围绕固定的踝关节偏置，设定相反的弯曲量。'],
      [105,'Hip targets','髋关节目标','The signs alternate across the two pairs of legs.','两组腿使用相反的摆动方向。'],
      [116,'Joint feedback','关节反馈','Assemble the target in actuator order and damp measured joint rates.','按电机顺序组装目标角度，并用关节角速度加入阻尼。']
    ],
    cheetah:r===1?[
      [37,'Open-loop clock','开环时钟','Only elapsed time enters this round. The posture and speed do not correct the gait.','这一轮只用经过的时间，姿态和速度都不会修正步态。'],
      [44,'Back leg','后腿','Generate three rear joint commands from the phase.','按相位计算后腿三个关节的控制量。'],
      [52,'Front leg','前腿','The front leg runs the same pattern half a cycle later.','前腿按相同波形运动，相位相差半个周期。']
    ]:[
      [63,'Joint targets','关节目标','An oscillator and six phase offsets generate target angles.','用振荡器和六个相位偏移生成目标关节角。'],
      [69,'Joint sensors','关节观测','Read six angles and six angular velocities to close the feedback loop.','读取六个角度和六个角速度，形成反馈。'],
      [73,'Track targets','跟踪目标','The position gains and damping coefficients differ across joints.','不同关节使用各自的位置增益与阻尼系数。']
    ],
    double:r===1?[
      [20,'Cart and tip','小车与摆尖','Read cart motion and the horizontal coordinate of the tip site.','读取小车运动和摆尖标记点的横坐标。'],
      [32,'Lean estimate','估算倾斜','Estimate lateral motion relative to the cart with a small-angle approximation for tip speed.','用摆尖相对小车的偏移和小角度近似速度估算倾斜运动。'],
      [45,'Feedback gains','反馈增益','Apply separate gains to the lean and the cart motion.','对倾斜和小车运动分别设置反馈增益。'],
      [48,'Cart command','小车指令','Sum all the correction terms before limiting the control.','合并各项修正，再对指令限幅。']
    ]:[
      [32,'Generalized state','广义状态','Use cart position, both joint angles and all three velocities.','使用小车位置、两关节的角度和三项速度。'],
      [54,'Feedback gains','反馈增益','Weight each angle and rate independently.','分别为每个角度与速度设置权重。'],
      [58,'Cart command','小车指令','Compute a weighted state correction before clipping.','对状态做加权反馈，再对指令限幅。']
    ]
  };
  return ({kind,name,pos})=>{
    if(kind==='return')return [t('Return action','返回动作'),t('The traced result must match the original policy exactly before the environment can advance.','逐行结果必须与原程序的输出逐值相同，环境才会前进一步。')];
    const item=groups[key].find(([last])=>pos<=last);
    const [,a,b,c,d]=item||[0,'Motor command','电机指令','Pack the commands in the order expected by this model and apply the limits used by the policy.','按模型需要的顺序排列指令，应用策略规定的限幅。'];
    return [t(a,b)+' · '+name,t(c,d)];
  };
}
