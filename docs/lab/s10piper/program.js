const files=['train/rollout.py','s10/env.py','s10/motion.py','s10/arm.py'];
// Keys identify the statement by file and line, even if two functions use the same name.
const ends={56:66,81:85,88:95,1133:136,1140:143,2056:58,2065:67,2074:76,2077:79,2086:90,2100:102,3134:136};
export function listing(filesByName,t){
  const source=files.map(k=>filesByName[k].text.split('\n'));
  return {
    sourceLine:pos=>pos%1000,
    statement(pos){
      const n=pos%1000;
      return source[Math.floor(pos/1000)].slice(n-1,ends[pos]||n).map(l=>l.trim()).join(' ');
    },
    program({lesson}){
      const hill=['ramp_up','ramp_down','descent'].includes(lesson);
      const arm=['reach','carry'].includes(lesson);
      const lines=[];
      function line(pos,a,b,en,zh){
        const path=files[Math.floor(pos/1000)];
        lines.push([pos,t(a,b),t(en,zh),path]);
      }
      line(18,'Training world','训练场景','Load the lesson, policy and robot. The number here includes preparation and settling ticks. The simulator knows the global pose. The controller uses local sensors.','载入动作、参数和机器人。这里的拍数包含准备与收尾。全局位姿来自仿真器，策略用的是局部传感器。');
      line(1133,'Gyro · rad/s','角速度 · rad/s','Read the joints, rates and gyroscope. Convert to float32, then round to four, three and four places. This row shows the three gyro axes.','关节、关节速度和陀螺仪读数先转单精度，再分别保留四位、三位和四位小数。这里显示三轴角速度。');
      if(lesson==='ascent'){
        line(1140,'Approach · rad/s','接近楼梯 · rad/s','The first 600 ticks set the stance and roll the robot towards the stairs. Wheel commands are in front left, front right, rear left, rear right order.','前 600 拍调整站姿，驶向台阶。四个轮速依次对应左前、右前、左后、右后。');
        line(2144,'Rate lock','超速保护','If any unrounded leg rate exceeds 8 rad/s or a wheel exceeds 22 rad/s, latch the lock. Future commands approach the standing pose.','任一腿关节原始速度超过 8 rad/s 或轮速超过 22 rad/s 时锁定。之后指令逐步回到站姿。');
        line(2152,'Pitch · °','俯仰角 · °','Integrate the rounded pitch rate once per 5 ms of climbing. Positive and negative pitch refer to the body. The display converts radians to degrees.','爬楼时每 5 毫秒累积一次取整后的俯仰角速度，估计机身倾斜。程序用弧度，界面换算成度。');
        line(2154,'Pitch gate · °','俯仰区间 · °','The program checks the accumulated pitch only at scheduled ticks. Step once to see whether the current reading selects a hold.','程序只在预定时刻检查累积的俯仰角。再走一步，看当前读数是否触发保持。');
        line(2157,'Freeze targets','冻结目标','Keep the preceding leg pose and set both wheel speed targets in this row to zero. The rate limiter still applies.','沿用上一行的腿部姿势，把该行的前后轮目标速度都置零。后面仍有限速。');
        line(2164,'Six table values','动作表的六个数','The first four values set front and rear leg angles. The last two set the wheel speeds. Open configs/policy.json or start.json to inspect the selected schedule.','前四个数设定前后腿角度，最后两个设定轮速。原始代码中可选 configs/policy.json 看发布参数，或选 start.json 看初值。');
        line(2166,'Front left · rad','左前腿 · rad','Use joint error and velocity to adjust all four legs. The readout shows the first leg’s three angles.','用关节误差和速度修正四条腿。读数显示左前腿的三个角度。');
        line(2167,'Heading correction','航向修正','Combine yaw and angular rate, then cap the wheel correction at ±4 rad/s.','合并偏航角和角速度，把轮速补偿限制在 ±4 rad/s。');
        line(2172,'Balance correction','左右平衡','During climb ticks 231–480, differences between left and right front leg angles also affect steering.','爬楼程序的第 231 至 480 拍还会根据左右前腿角度差调整转向。');
        line(2176,'Steer · rad/s','差速转向 · rad/s','Drive opposite sides at different speeds to steer. The controller skips this adjustment during a hold.','对两侧轮速做反向调整来转弯。保持期间跳过这项。');
        line(2147,'Slew limit · rad/s','轮速渐变 · rad/s','Change each leg target by at most 0.018 rad and each wheel target by at most 0.35 rad/s per control tick.','每拍腿关节目标最多变化 0.018 rad，轮速目标最多变化 0.35 rad/s。');
        line(1145,'Climb returns','爬楼指令返回','The climbing routine returns four joint rows. Here are the four speed targets passed back to the environment.','爬楼程序返回四行关节指令。这里显示环境收到的四个目标轮速。');
      }else{
        line(1149,'Requested motion','运动指令','The three entries request forward motion, lateral motion and turning. For 0.8 s on each side of the active interval, all three are zero.','三个分量指定前进、横移和转向。动作前后的 0.8 秒里，指令都为零。');
        line(2030,'Integrated angles · °','角度积分 · °','Integrate the local gyro into pitch and yaw, accounting for roll. Both values are in radians in the program.','结合滚转角，对陀螺仪读数积分得到俯仰和偏航。程序内单位为弧度。');
        line(1150,'Attitude returns · °','姿态估计返回 · °','The environment passes both estimates to the motion controller. This is the same call whose internal update appears above.','环境把两个估计值传给运动控制器。上一行展示的就是这个函数的内部计算。');
        line(2055,'Speed command · m/s','目标速度 · m/s','Approach the requested speed with a fixed limit on the change per tick. This is the target speed, measured travel appears on the left.','用每拍变化上限逐步接近目标速度。这里显示目标值，左侧显示真实位移。');
        line(2056,'Turn request · rad/s','转向目标 · rad/s','Approach the requested turn rate smoothly. Use this to advance the desired heading.','平滑改变转向角速度，更新期望航向。');
        line(2060,'Heading error · °','航向误差 · °','Wrap the desired heading minus measured yaw to one turn. The flat course applies a further clamp.','将期望航向与偏航估计的差值折回一圈以内。平地分支还会进一步限幅。');
        line(2065,'Steering · rad/s','差速修正 · rad/s','Use the heading error and gyro reading to steer by changing the speeds on opposite sides.','利用航向误差和角速度调整左右轮速差。');
        if(hill){
          line(2074,'Front left · rad','左前腿 · rad','Blend in a slope or stair stance, correcting each leg using its own position and rate. The readout shows the first leg.','逐渐切入斜坡或台阶站姿，按各腿关节位置和速度修正。这里显示左前腿。');
          line(2077,'Slope trim · rad/s','坡度补偿 · rad/s','The sine of the estimated pitch scales the correction applied to all four wheels. Braking and driving can have different gains.','用俯仰角正弦值调整四个轮子的补偿。制动和行驶可以使用不同增益。');
        }
        if(['left','right'].includes(lesson)){
          line(2084,'Stride phase · rad','步态相位 · rad','Advance the leg rhythm at the strafe frequency when the lateral request is active.','横移时按侧行频率推进步态相位。');
          line(2086,'Lift · rad','抬腿量 · rad','Alternating pairs bend to lift two wheels as the robot shifts sideways.','横向移动时，两组腿轮流弯曲，抬起对应的轮子。');
        }
        if(['ccw','cw'].includes(lesson))line(2100,'Pivot stance · rad','转向站姿 · rad','Adjust stance for turning in place, then correct for measured joint positions and rates. First leg shown.','原地转向时先调整站姿，再按实测关节和速度修正。这里显示左前腿。');
        line(2103,'Wheel targets · rad/s','目标轮速 · rad/s','Convert linear speed to angular speed using the 81 mm radius. Add the steering and slope terms. The order is front left, front right, rear left, rear right.','按 81 毫米半径把线速度换成角速度，叠加转向与坡度补偿。依次为左前、右前、左后、右后。');
        if(hill)line(2106,'Brake · rad/s','制动 · rad/s','When the commanded speed reaches zero, accumulated wheel rotation tells the brake how strongly to counter further roll.','目标速度回到零时，依据累计滚动角度施加制动，抑制继续滑动。');
        line(1151,'Drive returns','底盘指令返回','The four commanded wheel speeds return to World.step along with the leg angles.','四个目标轮速与腿关节角一起返回环境。');
        if(arm){
          line(3126,'Filtered pitch · °','滤波俯仰角 · °','Every fourth control tick, the arm smooths its pitch estimate before aiming the tool.','每四拍更新一次机械臂，先平滑俯仰估计，再调整工具目标。');
          line(3129,'Joint lag · rad','关节滞后 · rad','Measure the largest difference between the joint plan and the six measured arm angles.','测量六个关节计划角度与实测角度之间的最大偏差。');
          line(3134,'Tool rates · m/s','工具速度 · m/s','Limit the change in requested tool velocity. The three components shown are translations.','限制工具速度变化，读数显示三个平移分量。');
          line(3140,'Target · m','工具目标 · m','Account for chassis pitch when expressing the requested point in the arm frame.','将目标点转到机械臂坐标系时补偿底盘俯仰。');
          line(3144,'Tracking error · mm','跟踪误差 · mm','Compare the target with the point from measured joint angles. The display converts metres to millimetres.','利用实测关节计算工具点到目标的距离。原值以米为单位，界面换算为毫米。');
          line(3154,'Jacobian shape','雅可比矩阵尺寸','Each column maps the motion of one arm joint to the tool’s translation and rotation.','每一列给出一个关节对工具平移和转动的影响。');
          line(3159,'Joint update · rad','关节更新 · rad','Solve a damped least squares system for a joint change that reduces the error.','通过阻尼最小二乘求一组减小误差的关节角增量。');
          line(3168,'Restore reference','退回上个参考点','When the next step would violate a limit, restore the old target, clear its rate and reduce the bias correction.','当下一步越界或误差过大，恢复上个参考点，清零速度并减小偏差补偿。');
          line(3172,'Adopt new plan · rad','采用新计划 · rad','Accept a safe joint update when the lag is below 0.11 rad.','通过约束检查且滞后小于 0.11 弧度时，接受新的关节目标。');
          line(1155,'Arm returns · rad','机械臂指令返回 · rad','Send six new arm targets to the joint servos. The fingers stay in their original configuration.','更新六个机械臂关节目标，夹爪保持原始设置。');
          line(1157,'Lean · rad','机身补偿 · rad','Apply the latest arm lean correction every leg tick, including the ticks between arm updates.','腿部每拍都使用最近一次机身补偿，包括两次机械臂更新之间。');
        }
      }
      line(1159,'Wheel torque · N m','轮子力矩 · N m','The wheel motors use the difference between requested and measured rates. The joint positions have zero gain on these four axes.','轮子按目标与实测角速度之差施加力矩。这四个轴的位置增益是零。');
      line(1160,'Arm torque · N m','机械臂力矩 · N m','Hold the six arm joints at their current targets with a spring and damping term.','用位置误差和阻尼计算六个机械臂关节所需的力矩。');
      line(1161,'Motor limits','执行器限幅','Clamp all 24 channels to their actuator ranges. The readout shows the front left leg and wheel.','把 24 路输出限制在各自范围内。这里显示左前腿和轮子。');
      line(1162,'Physics · s','仿真时间 · s','Hold the motor signals for five 1 ms MuJoCo steps. Only this call advances the robot. Earlier rows keep the preceding pose visible.','保持这组力矩，运行五个 1 毫秒的 MuJoCo 步。机器人只在此处推进。前面的计算显示上次姿态。');
      line(56,'Rollout result','本次结果','The final readout comes from the completed rollout. Position is in metres and yaw is in degrees. The pitch estimate on the left comes from the gyro.','由实际运行的最终结果给出位置和偏航，位置以米计，角度以度计。左侧俯仰估计来自陀螺仪。');
      line(81,'Goal · m, m, rad','目标 · m, m, rad','The evaluator sets a target for x, y and yaw from the duration and axes. Ascent uses a fixed 2.1 m goal. These values do not enter the controller.','评测器按时长和方向设定 x、y 与偏航的目标。上楼取固定的 2.1 米。这些数值不会输入控制器。');
      line(86,'End error','终点偏差','Subtract the target from the final position and yaw. Heading is in radians here.','以实际终点减去目标值。此处方向误差单位是弧度。');
      line(87,'Wheel error · mm','轮高误差 · mm','Average the absolute errors in the four hub heights relative to the target surface plus the 81 mm wheel radius.','以目标地面加 81 毫米轮半径作为标准，取四个轮心高度绝对误差的平均值。');
      line(88,'Loss · lower is better','损失 · 越低越好','Sum the errors in pose, wheel height, tilt, rest and tool tracking. A hold or rate lock costs one extra point. Changing the drive duration changes the distance target.','累加位姿、轮高、倾斜、收尾速度和工具跟踪等误差。触发保持或锁定加一分。改变驱动时长也会改变距离目标。');
      return {size:'200 Hz',file:files[0],lines};
    }
  };
}

export const deg=r=>r*180/Math.PI;
export const fmt=(v,d=2)=>Number.isFinite(v)?(Math.abs(v)<.5/10**d?0:v).toFixed(d):'—';
export function value({pos,raw:v}){
  if(pos===56)return `x ${fmt(v.x,3)} · y ${fmt(v.y,3)} · ${fmt(deg(v.yaw),1)}°`;
  if(pos===88)return fmt(v,5);
  if(pos===87)return fmt(1000*v,2);
  if(pos===18)return String(v);
  if(pos===2144)return String(v);
  if(pos===3154)return v.join(' × ');
  if(pos===2154)return v.join(' … ')+'°';
  const d=[2030,2060,2152,1150,3126].includes(pos);
  const precision=pos===1162?3:pos===1149?0:d||pos===3144?2:3;
  return (Array.isArray(v)?v:[v]).map(x=>fmt(d?deg(x):pos===3144?x*1000:x,precision)).join(' ');
}
