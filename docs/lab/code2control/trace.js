import {extraRows} from './more.js';
export function trace(t,spec,pen,feedback,bulb,cube){
  const rad=v=>v.toFixed(4)+' rad',mm=v=>(1000*v).toFixed(1)+' mm';
  const duration=v=>v+' ms',integer=v=>String(v);
  const format={
    251:integer,266:mm,272:v=>v?t('Held','暂停'):t('Moving','运动中'),
    274:v=>v+t(' models',' 个模型'),277:mm,288:v=>v.toFixed(2),293:v=>t('Due at ','生效于第 ')+v+t('',' 步'),
    296:v=>'μ × '+v.toFixed(4),298:rad,397:duration,399:v=>v+t(' steps',' 个仿真步'),
    404:v=>duration(v*20),406:mm,408:integer,409:rad,410:rad,411:integer,
    23:integer,24:integer,21:v=>v+' × 22',22:integer
  };
  const notes={
    251:t('n counts observations already stored. One new observation arrives every 20 ms.','n 为此前保存的观测数，每 20 毫秒收到一次新观测。'),
    266:t('Append joint and ball poses. The readout shows the height of ball A. The code can substitute a prediction for a repeated observation.','记录关节和球位姿。读数是球 A 的高度。收到重复观测时，程序可能补入预测值。'),
    272:t('Every third tick after the first 150, check whether the fingers followed their commands. A stuck hand can pause the beat.','从第 150 步起每三步检查手指是否跟上目标，手卡住时可暂停节拍。'),
    274:t('With noisy observations, advance parallel hypotheses about friction and compare their errors.','观测含噪声时，对不同摩擦假设分别推演，再比较误差。'),
    277:t('Estimate positions x and velocities v. This is the lower of the two estimated heights.','估计位置 x 和速度 v。这里显示两球中较低的估计高度。'),
    288:t('Apply a phase shift only when the earlier simulation returned a better beat and its scheduled delay has elapsed.','先前的试算找到更优节拍且等待时间已过，才会调整相位。'),
    293:t('Test the current rhythm and, if needed, alternatives in a separate MuJoCo model. n + d is the earliest tick that can use the outcome.','用独立 MuJoCo 模型试算当前节拍，必要时比较其他方案。最早在第 n + d 步使用结果。'),
    296:t('Use the remaining simulation budget to estimate delays, joint offsets and friction. μ is relative to nominal friction.','用剩余的仿真预算估计延迟、关节偏差与摩擦。μ 表示相对标称摩擦的倍数。'),
    298:t('Correct a periodic pose with the measured line between the balls and their midpoint. This value is the first of 22 target angles.','根据两球连线和中点修正周期姿态，读数是 22 个目标角中的第一个。'),
    397:t('Time in milliseconds on the hand’s 50 Hz command clock.','灵巧手以 50 Hz 下发指令，这里将步数换算为毫秒。'),
    399:t('Advance the original virtual schedule for pending forecasts. The readout counts physics substeps in the private simulator so far.','按作者的虚拟调度推进待完成的预测，显示内部模拟器累计的物理子步数。'),
    404:t('The observer stores the latest joint and pen poses and checks their noise. The readout is its current delay estimate.','观测器保存最新关节和笔位姿，检查噪声。读数为当前的延迟估计。'),
    406:t('Reconstruct the present pose from the observation history and the commands just sent. Readout shows the estimated pen height.','由历史观测和已下发的指令重建当前位姿。这里显示笔的估计高度。'),
    408:t('Select a catch and then correct the cycle of 17 poses. The counter shows the motion index. A held hand keeps its previous target and skips this call.','选择接笔姿态，再修正 17 个姿态组成的周期。显示当前动作编号。手卡住时保留上一目标并跳过调用。'),
    409:t('Limit each joint correction to a change of 0.004 rad per tick. Readout shows the first correction.','每步各关节修正量的变化限制在 0.004 弧度以内。这里显示首个修正值。'),
    410:t('Subtract estimated joint offsets from all 22 motion targets. The first corrected angle is shown here.','从 22 个目标角中扣除估计的关节偏差。这里显示修正后的首个角度。'),
    411:t('Save the command for the next state estimate. The readout counts saved commands.','保存指令供下一次估计使用，读数为已记录的指令数量。'),
    21:t('Measure the release once in the palm frame. The packed constants in open_plan.py expand to a full minute of commands.','只在释放时测量一次笔相对手掌的位姿。open_plan.py 的压缩常量展开为一分钟的指令。'),
    22:t('Advance the clock. No further measurement is used to revise this plan.','时钟前进，后续观测不会修正这个计划。'),
    23:t('Read the zero-based command index. The controller ignores both ball poses.','读取从零开始的指令编号。这套控制器忽略两个球的位姿。'),
    24:t('Advance one step. After the approach, repeat 43 commands every 0.86 seconds.','推进一步，入场动作结束后每 0.86 秒重复 43 条指令。')
  };
  const rows=bulb||cube?extraRows(t,spec,cube,feedback):[
    ['observe','q, = errors.see(w.q.copy())',mm,
      t('Input is a vector of 22 joint angles followed by position and quaternion for each object. The readout shows the first object’s observed height.','输入向量先给出 22 个关节角，再给出每个物体的位置和四元数。读数为第一个物体的观测高度。')],
    ...spec.lines.map(([i,line])=>[i,line,format[i],notes[i]]),
    ['reply',feedback?'return u':pen?'return self.commands[(self.k - 1) % len(self.commands)]':
      'return TABLE[k if k < START else START + (k - START) % LOOP]',rad,
      t('Policy.act returns 22 targets. Open the joint inspector to compare every angle with the measured hand.','Policy.act 返回 22 个目标角。展开关节面板可与手部实际角度逐项比较。')],
    ['send','ctrl = errors.send(u)',rad,t('The environment can add an unknown, fixed joint bias before writing every other actuator.','环境可以在写入偶数号执行器前加入控制器未知的固定关节偏差。')],
    ['step','    mj_step(m, d)',v=>v+' / 4 · '+v*5+' ms',t('Hold the command across four real 5 ms steps. Each substep recomputes speed-dependent friction. In pen mode it also updates the swept angle.','每条指令保持四个 5 毫秒的真实物理步，每个子步都按关节速度重算摩擦。转笔时还累计扫过的角度。')],
    ['tick','over = g.tick(k)',v=>v[0].toFixed(3)+t(' turns',' 圈'),pen?
      t('Stop if the lowest point of the pen reaches the floor. Running sweep uses the projected axis. The final turn count uses the horizontal heading test.','笔的最低点触地即停止。运行时显示投影轴扫过的角度，终局按水平朝向判据计圈。'):
      t('A drop below 6 cm or more than 150 ticks without progress stops the run. Exchanges limit counted turns.','任一球低于 6 厘米或进展停滞超过 150 步即停止。两球实际换位次数限制有效圈数。')],
    ['result','result = g.result()',a=>a.turns.toFixed(3)+t(' turns',' 圈'),pen?
      t('Require contact, no drop, at least 10 turns by both measures, 19 end swaps and at least one turn per 10 s block after the first.','需有接触且不掉笔，两种计量均达到 10 圈，至少 19 次首尾互换，首段之后每 10 秒至少一圈。'):
      t('Pass at 60 seconds with at least 10 valid turns and no drop or stall.','连续 60 秒至少完成 10 个有效圈，且无掉落或停转才通过。')]
  ];
  const map=new Map(rows.map(([id],i)=>[id,i]));
  return {lines:rows.map(r=>r[1]),guide:{
    title:t('How does the hand keep hold?','灵巧手怎样留住物体？'),
    summary:t('The trace stops at selected executed Python statements, the sensor, each physics step and the judge. Original locates the last controller statement. Step to see a conditional call only when it runs.',
      '逐行模式在实际执行的 Python 语句、观测、每个物理子步和判定处暂停。原始代码定位最近的控制语句。条件分支仅在触发时出现。'),notes:rows.map(r=>r[3])},
    emit(id,v){const line=map.get(id);return {line,value:rows[line][2](v)}}};
}
