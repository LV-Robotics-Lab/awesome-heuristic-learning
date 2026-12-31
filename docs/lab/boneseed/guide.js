const d='demo.py',p='controller.py';
export const fixed=(n,k=3)=>Math.abs(n)<.5*10**(-k)?(0).toFixed(k):n.toFixed(k);
const vector=(a,k=3)=>Array.from(a,x=>fixed(x,k)).join('  ');
export function jointName(i,scene,t){
  const name=scene.joints[i];
  const zh={left:'左',right:'右',waist:'腰',elbow:'肘',shoulder:'肩',wrist:'腕',hip:'髋',ankle:'踝',knee:'膝',
    pitch:'俯仰',roll:'侧倾',yaw:'偏航'};
  return t(name.replaceAll('_',' '),name.split('_').map(w=>zh[w]||w).join(''));
}

export function value(e,scene,t){
  const {pos,a,b,c,state,indices,targets}=e;
  const rad=' rad',xy=' m';
  const joint=()=>jointName(a,scene,t);
  switch(pos){
    case 139:return vector(e.rotation.slice(6));
    case 140:return [...indices].join(' ');
    case 141:return 'Δ₂  '+vector(e.delta)+xy;
    case 142:return '10 × 67   ·   '+indices[0]+' → '+indices[9];
    case 160:return '93 + 670 = '+e.observation.length;
    case 146:return t('29 normalized targets','29 个归一化目标');
    case 143:return 'q* [3, 9, 15]  '+vector([targets[3],targets[9],targets[15]])+rad;
    case 144:return '4 × 5 ms  ·  '+fixed(state.t)+' s';
    case 150:return 'Δh '+fixed(state.height*1000,2)+' mm   ΔR '+fixed(state.tilt,4)+'   → '+state.reason;
    case 2430:return 'CoM '+vector([a,b,c])+xy;
    case 2435:return 'q [0, 3, 15]  '+vector([a,b,c])+rad;
    case 2438:return 'L  '+vector([a,b,c])+rad;
    case 3527:return 'z  '+vector([a,b,c])+xy;
    case 3536:return fixed(a)+' × gate → '+fixed(b)+'   #'+c;
    case 3538:return 'react '+fixed(a)+'   #'+b+'   duck '+fixed(c);
    case 1770:return (a?t('R','右'):t('L','左'))+'  '+fixed(b*1000,1)+' mm   '+fixed(c);
    case 1772:return (a?t('R','右'):t('L','左'))+'  '+fixed(b)+'   '+fixed(c);
    case 1797:return (a?t('R','右'):t('L','左'))+'  b '+vector([b,c]);
    case 1808:return joint()+'   '+fixed(b,2)+' N·m → '+fixed(c,4)+rad;
    case 1827:return joint()+'   '+fixed(b,4)+rad+'   ref '+fixed(c,4);
    case 3540:case 3550:case 3551:case 3555:case 3743:return vector([a,b,c],4)+rad;
    default:return vector([a,b,c],4);
  }
}

export function program(t){
  const lines=[];
  function add(n,title,zh,a,b,file='g1.c'){lines.push([n,t(title,zh),t(a,b),file])}
  add(139,'Pelvis axes','骨盆朝向',
    'The JavaScript wrapper follows demo.py. The third row of the current rotation matrix gives vertical expressed in body coordinates. Negating it yields the gravity direction.',
    '网页按 demo.py 的公式构造输入。骨盆旋转矩阵的第三行是在机身坐标系中表示的竖直轴，取反得到重力方向。',d);
  add(140,'Look ahead','前瞻帧',
    'Start one frame ahead, then take every fifth frame through +46. Repeat the last frame when the motion runs out.',
    '先取下一帧，再每隔五帧取一次，最远看后面第 46 帧。到结尾后重复最后一帧。',d);
  add(141,'Relative path','相对路径',
    'Express each planned displacement relative to the first preview pose. The readout shows the second offset. No world position sensor enters the controller.',
    '以第一帧目标为原点和方向计算接下来的位移。这里显示第二个偏移量。控制器没有拿到机身的世界坐标。',d);
  add(142,'Motion window','动作窗口',
    'One goal contains 29 positions, 29 rates, a displacement and six numbers for orientation. Ten goals tell the robot what to do over the next 0.92 s.',
    '每帧有 29 个关节角、29 个角速度、三维位移和六个朝向分量。十帧给出未来 0.92 秒要做的动作。',d);
  add(160,'Sensory input','本体输入',
    'Add joint offsets, joint rates, angular velocity, gravity direction and the last normalized commands. The resulting 763 numbers are the complete input. Choose Inputs to read them.',
    '再接上关节相对角、角速度、机体角速度、重力方向和上次的归一化指令。点「输入」可检查全部 763 个数。',p);
  add(3742,'Enter C','进入 C',
    'The compiled program reads the packed observation. The three values below are the gravity direction. Every highlighted C statement was recorded as the compiled code ran.',
    '编译后的原始程序读入观测，下面列出重力方向。每个高亮的 C 语句都来自本轮实际运行的记录。');
  add(2430,'Body geometry','机身几何',
    'Recover the links and the center of mass from the measured joint angles and the base attitude. Coordinates here are local to the estimate.',
    '根据关节角与机身朝向重建各连杆，得到局部坐标下的质心。');
  add(2435,'Decode goals','展开目标',
    'Convert the ten commands into reference poses for the mechanism. Inspect left hip pitch, left knee and left shoulder pitch.',
    '把十组指令转成机构的参考姿态。这里取左髋俯仰、左膝、左肩俯仰三个角。');
  add(2438,'Fill gaps','帧间插值',
    'The controller combines recent goal history and interpolation to fill shorter intervals. The readout samples three positions of the left knee.',
    '用近期目标记录和插值补全短时间隔，显示左膝三个时刻的参考角。');
  add(3527,'Local estimate','局部状态',
    'The state estimator returns the body and goal data. Read the estimated heights of the center of mass and the two feet.',
    '状态估计器返回身体与目标信息，这里显示质心和双脚在估计坐标系中的高度。');
  add(3532,'Crouch gains','下蹲参数',
    'Adjust the settings for crouched poses. The readout samples the first three coefficients after this function returns.',
    '为下蹲调整参数，返回后列出前三个系数。');
  add(3536,'Blend','混合系数',
    'The movement tempo modulates how strongly the softened settings influence joint weighting. The last number is the zero-based counter.',
    '动作节奏改变柔和参数对关节权重的影响。最后是从零开始的控制计数。');
  add(3538,'Landing response','落脚响应',
    'Estimate when faster recovery is useful. The numbers show the response, the tick and the duck signal.',
    '判断何时需要加快恢复。数值依次是响应强度、控制计数和下蹲信号。');
  add(1766,'Whole body','全身动力学',
    'Build the inertia matrix from the current link configuration. The first three diagonal entries are displayed.',
    '从当前连杆构型计算惯量矩阵，显示前三个对角元素。');
  add(1770,'Foot support','足底支撑',
    'For each foot, estimate the gap to the floor and how much support to expect. The two visits have separate values.',
    '逐脚估计鞋底到地面的间隙与可提供的支撑。同一行两次调用各有独立的值。');
  add(1772,'Swing plan','摆腿规划',
    'Use the future motion to decide when the foot should swing clear of the floor. The two readings are swing and clearance.',
    '依据后续动作判断何时抬脚。列出摆动信号和离地量。');
  add(1778,'Takeoff','离地准备',
    'Compute launch, weight and stage. A zero launch is a valid outcome when both feet should stay down.',
    '计算起跳、权重和阶段。双脚贴地时起跳信号可以为零。');
  add(1780,'Pressure path','压力中心',
    'Read the two planned offsets and height before the pose and support constraints are combined.',
    '合并姿态与支撑约束前，读出两个平面偏移和高度。');
  add(1784,'Predict balance','预测平衡',
    'Predict the effects of the measured motion and expected support. Inspect the two error terms and activity.',
    '根据当前运动和预期支撑推测下一步平衡状况。这里是两项误差和活动程度。');
  add(1794,'Pose terms','姿态目标',
    'The left knee, right knee and left shoulder provide three examples of desired joint acceleration in the equations.',
    '向方程加入跟踪姿态的目标。依次取左膝、右膝、左肩的期望角加速度。');
  add(1797,'Foot constraints','足部约束',
    'Add each foot to the equations. The readout samples two entries of the right hand side after each contribution.',
    '逐脚加入约束。每次加完后读取方程右端的两个分量。');
  add(1801,'Solve','求解',
    'Solve the assembled system. The readout shows the first three components before the subsequent limit and effort adjustments.',
    '合并方程求解，列出施加限位和出力修正前的三个解分量。');
  add(1808,'Servo','电机目标',
    'Convert torque to an angle setpoint using the measured state and motor gains. Each visit addresses one joint. The orange marker follows that joint in line mode.',
    '根据测得的状态及电机增益，把转矩换成位置目标。这行遍历 29 个关节，逐行模式中的橙色圆点跟随正在计算的关节。');
  add(1827,'Write joint','写入关节',
    'Store the provisional position after local adjustments. The reference angle can differ because the robot needs torque to follow it. Later functions may still change this target.',
    '局部修正后写入临时目标角。为了产生跟踪所需的转矩，目标角可以偏离参考角，后面仍可能继续调整。');
  add(3540,'Return pose','全身输出',
    'The body solver returns its 29 angles. Here are the left knee and both shoulder pitch commands before special movements are handled.',
    '全身求解器交回 29 个角。显示特殊动作处理前的左膝和双肩俯仰目标。');
  add(3544,'Fold branch','折叠分支',
    'Only reached with positive fold time. On the six-second motion this line has no visit. A source line can exist without executing in the selected run.',
    '只有折叠计时大于零才进入这个分支。默认六秒动作中没有运行这一行，所以不会高亮。');
  add(3550,'Hand preview','手部前瞻',
    'After the floor and stand-up routines, refine the hand movement. Inspect left shoulder pitch, elbow and wrist pitch.',
    '起身与地面动作处理后再调整手部运动。显示左肩俯仰、左肘、左腕俯仰。');
  add(3551,'Tempo filter','节奏滤波',
    'The same shoulder, elbow and wrist readings now include the tempo correction.',
    '继续看同三个关节在节奏修正后的结果。');
  add(3555,'Keep history','保存历史',
    'Retain all 29 motor targets. The display samples the two knees and left shoulder pitch. This history affects the next tick.',
    '保存 29 个目标供下一拍使用。这里列出两膝和左肩俯仰。');
  add(3743,'Return from C','返回控制量',
    'The 29 motor positions are absolute angles in radians. The three numbers are left knee, right knee and left shoulder pitch.',
    '返回的 29 个电机位置是绝对角度，单位弧度。显示左膝、右膝、左肩俯仰。');
  add(146,'Store action','归一化历史',
    'Subtract each neutral angle, then divide by its scale. These values fill slots 64 to 92 on the next observation.',
    '每个目标先减去中性角，再除以各自的比例系数。结果将在下次观测中占据第 64 至 92 号位置。',p);
  add(143,'Set targets','送入电机',
    'Apply the angles to MuJoCo position actuators. The actual angles only change when physics advances.',
    '将目标角交给 MuJoCo 位置执行器。真实关节角要等物理推进后才会变化。',d);
  add(144,'Advance 20 ms','推进 20 毫秒',
    'Hold the command over four 5 ms integration steps. The right robot shows the resulting joint positions. Its pose feeds back into the next control tick.',
    '同一组指令保持四个 5 毫秒的物理步。右侧机器人显示实际得到的姿态，并把它反馈到下一拍。',d);
  add(150,'Check tracking','跟踪检查',
    'Stop on a pelvis height error above 25 cm (1), a difference above 0.8 in the vertical component of the local up axis (2), or both (3). Zero lets the run continue.',
    '骨盆高度误差超过 25 厘米记 1，机身向上轴的竖直分量之差超过 0.8 记 2，同时发生记 3。零表示可以继续。',d);
  return {file:'g1.c',size:'193,356 B',lines};
}
