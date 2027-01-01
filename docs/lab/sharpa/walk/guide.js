export function explanation(t,gait,labels,params){
  const open='AB'.includes(gait[0]);
  const pick=t('Values show one joint per finger in thumb-to-little order, channels 0, 7, 11, 15 and 20.','从拇指到小指各显示一个关节，对应第 0、7、11、15、20 号通道。');
  const line={
    row:t('The current clock selects one of 1,000 rows. The table contains servo setpoints. Position, contact and drift never change which row is selected.',
          '当前时钟选中 1,000 行中的一行。表内存放伺服目标角，姿态、接触与漂移都不会影响选行。'),
    q:t('Read the free base and 22 joints. The steering calculation uses the hand base, while the score uses the centre of mass of the entire hand.',
        '读取自由基座和 22 个关节。转向使用基座数据，评分使用整只手的质心。'),
    initial:t('Test whether this is the first observation after reset. Only that observation defines the reference pose.',
              '判断是否为重置后的第一次观测。只有这一次设定参考姿态。'),
    'self.y':t('Remember the initial lateral position of the base, in metres.','记住基座初始的横向坐标，单位为米。'),
    '(w, x, y, z)':t('Unpack the initial orientation quaternion with the scalar first.','按标量在前的顺序解出初始姿态四元数。'),
    'self.ref':t('Reorder and sign the four components for the heading calculation.','重新排列四元数各分量并调整符号，供后续计算航向偏差。'),
    'self.base':t('Save the 22 starting servo targets. Measured joint angles can differ from the targets.',
                  '保存初始 22 个伺服目标角。关节实际角度可以与目标不同。'),
    '(hz, amp, lift, phase, thumb, pinky, front, offset, twist, delay)':t('Read the ten gait parameters. Frequency sets cycles per second. Amplitudes, phase offsets and finger gains shape the stride.',
      '取出前十个步态参数。频率给出每秒周期数，幅度、相位差与各指系数共同决定迈步方式。'),
    '(bias, kp, ky, kt, km, ka)':t('The next six numbers control the bias, heading and lateral gains, and the response of the finger groups.',
      '接下来六个数控制固定偏置、航向和横移增益，以及各组手指对纠偏量的响应。'),
    yaw:t('Project the current quaternion onto the stored reference. Twice this projection estimates rotation about world Z near the initial pose.',
      '当前四元数与初始参考向量做内积，再乘二。在初始姿态附近，这个值近似绕世界 Z 轴的转角。'),
    'self.filtered':t('Keep 92% of the previous heading estimate and mix in 8% of the new reading. This memory survives a step but clears at reset.',
      '保留上次估计的 92%，混入新读数的 8%。这个记忆跨拍保留，重置时清空。'),
    turn:t('Subtract the filtered heading error and sideways error after weighting. Clamp the steering signal to ±0.55.',
      '将航向估计和横向偏差分别加权，从偏置中扣除，再将转向信号限制在 ±0.55。'),
    t:t('Round the clock to the nearest 10 ms before computing the gait phase.','将时钟对齐到最近的 10 毫秒，再计算步态相位。'),
    a:t('The cycle repeats every 2π radians. Here its frequency is ','相位每 2π 弧度重复一次。此版本的步频为 ')+Number(params[0]).toFixed(4)+' Hz.',
    u:t('The sine term supplies the main forward and backward sweep.','正弦项控制主要的前后摆动。'),
    h:t('Offset the lifting waveform in phase so the fingers can lift during the return stroke.',
      '抬升波形带有相位差，使手指能在回摆时抬起。'),
    rear:t('Shift the little finger’s sweep by a separate phase.','小指的前后摆动有独立的相位差。'),
    rh:t('Apply the same delay to its lifting component.','小指的抬升分量也采用这段相位差。'),
    b:t('Change the thumb amplitude in response to the steering signal.','根据转向信号改变拇指振幅。'),
    p:t('Scale the little finger’s amplitude with its own gain.','用单独的增益调节小指振幅。'),
    f:t('Turn the central fingers by mixing steering into the lateral sweep.','将转向量混入横向摆动，改变中间三指的动作。'),
    d:t('Build 22 angular offsets for the thumb, three central fingers and little finger. ',
      '为拇指、中间三指和小指合成 22 个角度偏移量。')+pick,
    second:t('A longer parameter list enables a second oscillation for each finger.','参数表长度超过 16，逐指开启二次谐波。'),
    'd+':t('Add separate sine and cosine terms at twice the gait frequency to the five selected joints.',
      '在选中的五个关节上分别叠加两倍步频的正弦项和余弦项。'),
    target:t('Ramp the offsets from zero to their full size in 150 ms and add them to the starting targets.',
      '在 150 毫秒内把偏移量从零逐步放大，再与初始目标角相加。'),
    'target+':t('Three thumb channels receive an additional offset over the first 200 ms.',
      '另一个偏移量在前 200 毫秒内逐渐加到拇指的三个通道上。'),
    return:(open?t('Read all 22 servo targets from the chosen row. ','从选中行读取 22 个目标角。'):
      t('Clamp each target to its joint range and return all 22 values. ','按各关节范围限幅，返回全部 22 个目标角。'))+pick
  };
  const notes=labels.map(([,tag])=>{
    if(!Object.hasOwn(line,tag))throw Error('Unexplained instruction '+tag);
    return line[tag];
  });
  return {
    title:open?t('Can a timetable keep the hand on course?','只看时钟，五指能走直吗？'):
               t('What keeps a free hand on course?','没有手臂约束，手掌怎么走直？'),
    summary:gait+' · '+(open?t('The original controller follows a table of joint targets. Ground contacts and the motion of the free palm are solved again on every run. Try B0 and C0 on the same surface to see the effect of adding feedback.',
      '原控制器按时间查关节目标表，每次运行都重新求解触地和自由手掌的运动。在同一地面比较 B0 与 C0，观察加入纠偏反馈后的变化。'):
      t('The controller uses the clock, the starting servo targets and the palm pose. Compare B0 and C0 for steering. F adds a second harmonic. The five force readings are useful for judging contact. No controller reads them.',
      '控制器使用时钟、初始伺服目标和掌部位姿。对比 B0 与 C0 可观察纠偏作用。F 组加入了二次谐波。五指的接触力供观察，各版控制器都没读取它。')),
    notes:[
      t('The evaluator copies the clock, pose, velocity, servo targets and support forces. Only the fields accessed in the following lines affect the policy.',
        '评测器复制时钟、位姿、速度、关节目标和支撑力。后面的代码实际读取了哪些值，才决定哪些值影响动作。'),
      ...notes,
      t('Reject a malformed, nonfinite or out-of-range action before changing any actuator. The free base has no motor.',
        '写入关节之前检查长度、有限性与每个角度范围。自由基座没有驱动器。'),
      t('Hold the targets for ten 1 ms physics steps. Recompute the geometry at the resulting pose. The hand moves through ground reaction and gravity.',
        '保持目标角，积分十个 1 毫秒的物理步，然后按新姿态更新几何。手掌在地面反力和重力作用下运动。'),
      t('Read contact forces and the lowest point of the palm collision mesh. The five readings sum normal forces on the distal links in newtons.',
        '读取接触力和掌部碰撞网格最低点。五个读数分别汇总各指最末节的法向力，单位是牛顿。'),
      t('Stop on palm contact or a simulation fault. At 10 s check net X ≥ 10 cm, each half ≥ 3 cm and peak |Y| ≤ 5 cm. Even a numerical pass requires full visual review for sustained walking.',
        '掌部碰地或出现仿真异常时停止。10 秒时检查总前进至少 10 厘米、每半程至少 3 厘米、最大横偏不超过 5 厘米。数值达标后仍需全程目视复核持续行走。')
    ]
  };
}
