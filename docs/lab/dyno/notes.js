// Keys refer to the pinned files, not display-row indices. The short values
// come from the local variables named in tools/dyno/hooks.py.
export const names={sonnet:'Sonnet 5.6',opus:'Opus 5.6',fable:'Fable 5.2',haiku:'Haiku 5.5'};
const rows={
  sonnet:{
    211:['s','Read the program clock. A new gait update begins every 10 ms.','读取程序时钟。每 10 毫秒更新一次步态。'],
    212:['%','Ramp the stride up from rest. A value of one gives full stride.','从静止逐渐增加步幅，达到 1 时用完整步幅。'],
    214:['rad','Compare pelvis pitch with the desired forward lean. The target changes during startup.','比较骨盆俯仰角与期望前倾角。起步时目标也在变化。'],
    215:['rad/s','Read forward angular velocity from the pelvis gyro.','从骨盆陀螺仪读取前倾角速度。'],
    216:['rad','Measure how far the body leans left.','测量机身向左倾斜的角度。'],
    217:['rad/s','Finish the balance measurements with the lateral tilt rate.','用侧倾角速度补齐平衡观测。'],
    219:['rad','Read yaw relative to the initial forward axis.','读取相对于初始前进方向的偏航角。'],
    220:['m','Estimate sideways drift from heading and planned stride. The controller cannot read lane coordinates.','根据航向和计划步幅估计横向偏移。控制器无法读取赛道坐标。'],
    222:['rad','Steer the hips in opposite directions at different points in the gait.','根据当前步态相位给两侧髋关节施加相反的转向量。'],
    223:['rad','Shift weight from one side to the other as the gait builds up.','随着步伐展开，让重心在两脚之间交替转移。'],
    162:['m','Swing phase only. Raise the foot along a half sine wave.','仅在摆动期执行，足部沿半个正弦波抬起。'],
    167:['m','Stance phase only. Move the foot back relative to the hips.','仅在支撑期执行，足部相对髋部后移。'],
    170:['m','Correct the planned foot position using measured pitch and its rate.','用实测俯仰角和角速度修正足部落点。'],
    173:['rad','Compute knee bend from hip-to-ankle distance using two equal leg segments.','由髋踝距离和上下两段等长腿计算屈膝角。'],
    184:['rad','Send this knee target to go. The difference from the current drive target sets the speed.','把膝关节目标传给 go，根据与现有驱动目标的差值设定速度。'],
    224:['cycle','Return from the left-leg controller. Its phase selected the swing or stance branch above.','左腿控制结束。上方只执行当前相位对应的摆动或支撑分支。'],
    227:['cycle','Return from the same routine for the right leg, half a cycle later.','右腿用相同函数执行，错开半个步态周期。'],
    230:['rad','Send the waist pitch target after both legs.','两腿都已更新，接着发出腰部俯仰目标。'],
    231:['cycle','Advance the gait phase for the next 10 ms update.','推进步态相位，准备下一次 10 毫秒更新。']
  },
  opus:{
    262:['%','Start in a crouch. A smooth curve controls the fraction of the descent.','先屈膝下蹲。平滑曲线决定下蹲进度。'],
    264:['m','Interpolate the distance from the hips down to the sole.','插值计算髋部到脚底的垂直距离。'],
    267:['m','Solve each leg for the target foot height and send six joint commands.','从目标脚高反解每条腿的六个关节指令并发送。'],
    269:['%','Move both arms into the initial pose as the knees bend.','膝部弯曲时让双臂进入初始姿态。'],
    275:['ready','The crouch routine has returned. Start estimating balance over the left foot.','下蹲程序返回，开始估计以左脚支撑时的平衡。'],
    288:['rad','Read pelvis pitch, roll and heading at the start of this 4 ms control update.','每 4 毫秒更新一次，先读骨盆俯仰、侧倾与航向角。'],
    289:['rad','Read the stance leg’s joint angles. The value shown is the measured knee angle.','读取支撑腿各关节角。这里显示实测膝角。'],
    290:['rad','Read the swing leg in the same way.','同样读取摆动腿，显示实测膝角。'],
    293:['m','Transform the planted ankle position using body orientation and measured joint angles.','根据机身姿态与关节角，求出支撑脚踝的三维位置。'],
    294:['m/s','Use the relative motion of the planted ankle to estimate forward body speed.','通过支撑脚踝的相对运动估计身体前进速度。'],
    310:['m','Project the body motion to touchdown. Clamp the next fore-aft landing point.','预测触地时的身体运动，限制下一步前后落点。'],
    312:['m','Select a sideways landing point on the opposite side of the stance foot.','选择与支撑脚相对的横向落点。'],
    333:['rad','Send the corrected stance pose. The displayed value is its knee target.','发送修正后的支撑腿姿态，这里显示目标膝角。'],
    337:['m','Compute swing clearance and press the foot down near touchdown.','计算摆动腿的离地高度，接近触地时向下压脚。'],
    345:['rad','Send the swing pose and its knee target to the other leg.','将摆动姿态和膝部目标发给另一条腿。'],
    348:['rad','Counter the difference between hip angles by swinging the arms.','根据左右髋角的差值反向摆臂。'],
    359:['step','At the end of the step, switch support sides and increment the counter.','步伐结束后切换支撑腿并增加步数。']
  },
  fable:{
    178:['s','Measure time relative to the end of a one-second crouch. Negative means still settling.','以一秒下蹲结束时刻为零，负值表示仍处于准备阶段。'],
    181:['rad','Use inverse kinematics to lower the hips. The displayed value is the target knee bend.','用逆运动学降低髋部，显示目标屈膝角。'],
    183:['rad','Send the left knee command during the crouch.','下蹲阶段发送左膝指令。'],
    194:['cycle','Reduce time to the fraction of the current walking cycle.','把时间换算为当前步态周期内的进度。'],
    195:['side','Pick the left leg as support in the first half, the right in the second.','上半周期用左腿支撑，下半周期用右腿支撑。'],
    199:['rad','Measure pitch relative to the desired tilt.','测量当前俯仰相对期望倾角的偏差。'],
    203:['rad','Read pelvis heading for the yaw correction.','读取骨盆朝向，用于偏航修正。'],
    205:['rad','Sum the gaps between commanded and measured ankle pitch on both feet.','比较左右脚踝的目标俯仰角和实测角，将两项误差相加。'],
    208:['m','Filter the ankle error and use it to shift both feet fore or aft.','对脚踝误差滤波，用来前后平移双脚的目标位置。'],
    216:['m','Choose a landing point from stride, forward tilt and tilt rate.','结合步幅、前倾角与角速度选择落点。'],
    220:['m','Lift the swing foot above its resting height. The first half-step has a special branch.','抬起摆动脚。起步的前半步有单独分支。'],
    234:['rad','Solve the stance pose from the corrected foot position. The displayed value is knee bend.','由修正后的落点求支撑腿姿态，显示屈膝角。'],
    235:['rad','Solve the raised swing leg separately.','再单独计算抬起的摆动腿姿态。'],
    247:['rad','Left support. Send the left stance knee command.','左脚支撑时发送左膝支撑指令。'],
    253:['rad','Left support. Send the right swing knee command.','左脚支撑时发送右膝摆动指令。'],
    260:['rad','Right support. Send the right stance knee command.','右脚支撑时发送右膝支撑指令。'],
    266:['rad','Right support. Send the left swing knee command.','右脚支撑时发送左膝摆动指令。'],
    272:['rad','Set opposite shoulder swings from the gait phase.','根据步态相位驱动两肩反向摆动。']
  },
  haiku:{
    136:['rad','Compute an oscillation angle from elapsed time, frequency and phase offset.','由经过时间、步频和初始相位计算振荡角。'],
    121:['','Take the sine of the current leg phase. Its cosine controls knee lift.','取当前腿相位的正弦。余弦决定抬膝幅度。'],
    123:['rad','Measure forward lean to correct the hip and ankle.','读取前倾角以修正髋和踝。'],
    124:['rad','Measure sideways lean for hip roll.','读取侧倾角以修正髋部横滚。'],
    125:['rad','Add pitch feedback to the nominal hip swing.','在预设的髋摆动上叠加俯仰反馈。'],
    126:['rad','Bend the knee further during the positive half of the cosine wave.','余弦为正时增加屈膝幅度。'],
    128:['rad','Move the drive target towards this knee angle over 20 ms. The speed is capped.','按 20 毫秒的时间尺度靠近膝目标角，速度有上限。'],
    137:['rad','Finish the four left leg commands using the current phase.','按当前相位完成左腿四个关节的指令。'],
    138:['rad','Finish the four right leg commands half a period out of phase.','右腿错开半个周期，完成四个关节的指令。']
  }
};
const shared={
  96:['Advance the program clock by the requested wait. A 10 ms update may contain several shorter waits.','按程序请求推进虚拟时钟。一次 10 毫秒更新可包含多次短等待。'],
  79:['Integrate all 23 requested joint speeds over 2 ms. The two numbers show the proposed left and right knee targets in radians.','对 23 个关节的速度指令积分 2 毫秒。两项数值分别是左右膝的候选目标角，单位为弧度。'],
  80:['Clip each new target to the actuator range. The orange numbers on the left show the two knee targets.','将各个目标限制在执行器范围内。左侧橙色数字显示限幅后的左右膝目标角。'],
  81:['Send the new drive targets to G1. The six wrist actuators keep their initial targets.','向 G1 发送新的驱动目标。六个腕关节执行器保持初始目标。'],
  82:['Advance MuJoCo by 2 ms. Only this operation changes the physical pose on the left.','将 MuJoCo 推进 2 毫秒。只有这行会改变左侧机器人的物理姿态。'],
  87:['Count physics steps with any commanded joint within 0.0001 rad of its limit or beyond.','如果任一受控关节距限位不超过 0.0001 弧度或已越界，该物理步记一次。'],
  88:['Stop when simulated time reaches 20 seconds. Score is the final pelvis x coordinate.','仿真时间达到 20 秒即结束，得分为骨盆最终 x 坐标。'],
  90:['Stop early if pelvis height drops below 0.45 m.','骨盆高度低于 0.45 米时提前结束。'],
  92:['Stop if the pelvis strays more than 1 m to either side of center.','骨盆横向偏离中线超过 1 米时结束。']
};
const scoring=[96,79,80,81,82,87,88,90,92];

export function describe(name,meta,raw,arena,zh){
  const t=(en,cn)=>zh?cn:en;
  const codes=raw.split('\n'),python=arena.split('\n');
  const labels=meta.lines,where=new Map(labels.map((id,i)=>[id,i]));
  const marks=labels.length;
  const lines=labels.map(n=>codes[n-1].split('//')[0].trim()).concat(scoring.map(n=>python[n-1].trim()));
  const notes=labels.map(n=>name+'.dy · L'+n+'  '+t(...rows[name][n].slice(1)))
    .concat(scoring.map(n=>'arena.py · L'+n+'  '+t(...shared[n])));
  function value({line,a,b,c}){
    const unit=rows[name][line][0],side=v=>v>0?t('Left','左'):t('Right','右');
    if(unit==='ready')return t('Settled','已就位');
    if(unit==='step')return '#'+a+' · '+side(b);
    if(unit==='side')return side(a?1:-1);
    if(unit==='%')return (100*a).toFixed(1)+'%';
    if(name==='opus'&&(line===288||line===293))return [a,b,c].map(x=>x.toFixed(3)).join(' ')+' '+unit;
    if(name==='opus'&&line===267)return side(a)+' '+b.toFixed(3)+' m';
    let prefix='';
    if(name==='sonnet'&&[162,167,170,173,184].includes(line)
      ||name==='opus'&&[289,290,333,345].includes(line)
      ||name==='fable'&&[234,235].includes(line))prefix=side(b)+' ';
    if(name==='haiku'&&line===128)prefix=side(b===3?1:-1)+' ';
    return prefix+a.toFixed(4)+(unit==='cycle'?t(' cycles',' 周期'):unit?' '+unit:'');
  }
  const guide={
    title:names[name]+' · '+t('20 seconds in a two-metre lane','两米宽的直道，限时 20 秒'),
    summary:t('The program can read joint angles, drive targets, pelvis orientation and angular rates. It commands speeds. The trace pauses inside the compiled entry, then follows the arena through each physics step. Open Original for the full files.',
      '程序可读取关节角、驱动目标、骨盆姿态和角速度，输出关节速度。跟踪在编译后的原程序内暂停，再逐步展示环境计算。原始代码中可切换查看完整文件。'),
    notes
  };
  return {lines,guide,value,index:n=>where.get(n),host:n=>marks+scoring.indexOf(n)};
}
