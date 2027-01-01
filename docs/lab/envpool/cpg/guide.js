// Source text comes from the verified Python files. A selected stop maps to
// an executed statement, including the separate branches inside inherited methods.
export function program(method,t,code){
  const fsm=method==='cpg-fsm',mpc=method==='cpg-mpc';
  const warp=['cpg-run','cpg-walk','cpg-mpc'].includes(method);
  const basic=method==='cpg-basic';
  const title=fsm?t('Switch legs on landing','着地时交换两腿职责'):mpc?t('Test twelve corrections before stepping','每一步先试算十二个方案'):
    t('A clock sets the rhythm. Joint sensors shape each stride.','时钟给出节奏，关节观测调整每一步');
  const desc=mpc?t('The planner reconstructs a second walker from 17 public readings. Every candidate runs the same gait plus eight corrections and up to 100 more actions. Only the first correction reaches the live walker.',
    '规划器用 17 个公开观测重建第二个步行者。每个方案先在同一套步态上施加 8 步修正，再按原步态最多走 100 步。真实执行时只取最佳方案的第一步。'):
    fsm?t('This discarded comparison detects foot strikes from joint angles. Ground contact, speed and time since the last switch decide what the legs do next.',
      '这组对照依靠关节角度估算着地。速度、足部高度和上次换腿后的时间共同决定下一步动作。作者最终放弃了这版策略。'):
    basic?t('An oscillator runs both legs half a cycle apart. A proportional–derivative controller uses the observed joint angles and speeds to track the targets.',
      '两腿的动作相差半个周期。比例微分控制器根据关节角度与速度追踪目标姿势。'):
    t('A central pattern generator (CPG) sets hip, knee and ankle targets for each leg. Each cycle reads height, pitch, six joint angles and nine clipped velocities. The six outputs drive the right leg first in the array, then the left.',
      '中枢模式发生器（CPG）给出两腿髋、膝、踝的目标角。每轮输入高度、俯仰角、六个关节角和九个限幅速度。输出为六个电机指令，前三个对应右腿，后三个对应左腿。');
  const summary=desc+' '+t('The orange leg is the left leg. Original includes the exact settings in JSON.',
    '橙色为左腿。原始代码页可切换查看完整 JSON 参数。');
  const rows=[];
  const put=(file,key,a,b,en,cn)=>{
    const path=file==='envs.py'?file:'policies/'+file;
    const snippet=code[path].split('\n').slice(a-1,b).map(s=>s.trim()).join(' ').split('  #')[0];
    rows.push({key,snippet,note:t(en,cn)+' · '+file+' L'+a+(a===b?'':'–'+b)});
  };
  const env=(...args)=>put('envs.py',...args),g=(...args)=>put('cpg.py',...args);
  const plan=(...args)=>put('mpc.py',...args),s=(...args)=>put('fsm.py',...args);
  env('reset',58,58,'The seed fixes 18 independent perturbations within ±0.005 around the initial pose and velocity. The controller receives no seed or world x coordinate.',
    '种子固定 18 个独立的初始位置与速度扰动，范围为 ±0.005。策略拿不到种子或水平绝对位置。');
  if(mpc){
    plan('velocity',60,60,'Where a reported speed saturates, estimate its magnitude from the change in position over 8 ms. Forward position is hidden, so this excludes forward speed.',
      '若速度观测已达限幅，用过去 8 毫秒的位置差估计其大小。水平位置不可见，前进速度略过修正。');
    plan('state',62,62,'Return the reconstructed positions and velocities. The private world starts at x = 0. Readouts show height, pitch and speed.',
      '返回重建的位置与速度。试算世界的初始水平位置为零。此处显示高度、俯仰角和速度。');
    plan('forecast',79,79,'A candidate survived the full 108 control steps. Its score includes eight times the final speed. Calls lists the actual private gait and physics calls in order.',
      '该方案完整走完 108 个控制步。末速度乘 8 计入得分。调用列表逐次记录私有仿真里的步态计算和物理推进。');
    plan('fall',78,78,'A simulated fall cuts this candidate short and costs 500 points. The displayed walker remains still while plans are tested.',
      '试算中跌倒会提前中止方案并扣 500 分。屏幕上的步行者在试算期间保持原姿态。');
    plan('initial',86,86,'Score the shifted plan from the last decision first. The first decision starts with zeros.',
      '先试上一步平移后的方案。第一次决策从全零开始。');
    plan('zero',90,90,'The plain gait competes at every decision. A zero residual adds no correction.',
      '每一步都保留基础步态供比较。残差全为零意味着不添加修正。');
    plan('noise',93,93,'Add Gaussian noise in two blocks of four steps to the best plan so far. Displayed values are the first six corrections.',
      '将高斯噪声分成两段加入当前最佳方案，每段 4 步。显示第一步的六个修正量。');
    plan('best',96,96,'Replace the winning sequence only on a higher score. A tie preserves the earlier candidate.',
      '只有更高分的方案才替换当前最优方案，平分时保留先前选择。');
    plan('restore',97,97,'Restore the real phase and foot flags after all twelve trials. Private rollouts never move the live walker.',
      '十二次试算结束后，恢复真实的相位与着地记录。私有仿真不会推动屏幕上的步行者。');
  }
  if(fsm){
    s('fsm',40,40,'Read the torso height, pitch, forward speed and pitch rate. The readout shows the first three.',
      '读取躯干高度、俯仰角、前进速度及俯仰角速度。显示前三项。');
    s('land',42,42,'Heel or toe within one centimetre of the floor counts as landed. This is an estimate from joint angles.',
      '从关节角度估计脚跟和脚尖高度，任一个低于 1 厘米就算着地。');
    s('swap',44,44,'Swap the swing leg after landing and a minimum wait. A timeout can force the switch.',
      '着地且到达最短等待时间后换腿。超时也会强制换腿。');
    s('timing',48,48,'The first flag bends the swinging knee. The second initiates push-off with the supporting foot.',
      '第一个标志使摆动腿屈膝，第二个标志让支撑腿蹬地。');
    s('swing',50,50,'Choose swing hip, knee and ankle angles. Speed error moves the planned foot placement.',
      '设置摆动腿髋、膝、踝目标角，速度偏差会改变预期落脚点。');
    s('support',51,51,'Choose knee and ankle targets for the supporting leg before or during push-off.',
      '根据是否正在蹬地，选择支撑腿膝、踝目标角。');
    s('torso',58,58,'Drive the supporting hip from pitch and pitch rate to steady the torso.',
      '依据躯干俯仰角与角速度，控制支撑腿髋部来稳定躯干。');
    s('flex',60,60,'Move the swinging thigh towards the intended landing angle. Joint speed damps the movement.',
      '摆动腿大腿向目标角度运动，速度项用于阻尼。');
    s('extend',61,61,'Compute the knee command on the active leg. The loop handles both legs.',
      '计算当前腿的膝关节指令，两腿各执行一次。');
    s('push',62,62,'Compute the ankle command. The two visits can have different targets.',
      '计算踝关节指令。两轮循环的目标角度可以不同。');
    s('elapsed',63,63,'Advance time since the last leg swap by 8 ms.','将上次换腿后的计时增加 8 毫秒。');
  }else{
    g('sense',53,53,'Convert all 17 public observation values to numbers. The readout shows height, pitch and horizontal speed.',
      '读入 17 个公开观测值。显示高度、俯仰角和水平速度。');
    if(warp)g('warp',128,128,'The two legs start half a cycle apart. The duty parameter changes how long each leg spends in each half of its cycle.',
      '两腿相差半个周期。duty 参数改变单腿在周期前半段与后半段各自停留的时长。');
    else g('linear',49,49,'The second leg follows the same phase curve shifted by π radians.','第二条腿使用相同的相位曲线，错开 π 弧度。');
    if(basic)g('bias',46,46,'This version adds no extra balance term to its joint targets. The motors still use joint feedback.',
      '该版不额外修正关节目标角。电机仍使用关节反馈。');
    else g('balance',80,81,'Adjust the hip target using torso pitch, pitch rate and speed error.',
      '根据躯干俯仰角、角速度和速度误差，调整髋部目标角。');
    if(warp){
      g('leg',147,148,'The inherited feedback adds two corrections for the knee and ankle. Both depend on torso motion.',
        '继承的反馈函数给膝、踝目标各加一项修正，两项都随躯干运动变化。');
      g('stance',116,117,'This extra hip correction runs only if the heel or toe is below one centimetre. A skipped correction has no call in this cycle.',
        '仅当脚跟或脚尖高度低于 1 厘米时，才对髋部追加修正。条件不满足时本轮没有该记录。');
    }
    g('offsets',58,58,'Collect the hip, knee and ankle corrections for the current leg. Calls shows the path through the inherited methods.',
      '收集当前腿的髋、膝和踝修正。调用面板可查看沿继承关系执行的方法。');
    g('hip',59,59,'Combine the first two harmonics with the hip offset. The value is a target angle in radians.',
      '叠加两项谐波与髋部修正值，得到弧度制目标角。');
    g('knee',60,60,'A different phase shift sets when the knee bends.','不同的相移决定何时屈膝。');
    g('ankle',61,61,'The ankle target controls how the foot rotates.','踝关节目标角控制脚掌如何转动。');
    g('pd',62,66,'Turn angle errors and joint speeds into three normalized commands. Each one is clipped to [−1, 1].',
      '用角度误差和关节速度算出三个归一化电机指令，各自限幅到 [−1, 1]。');
    g('clock',42,42,'Advance the clock by 8 ms at the base frequency after computing both legs.',
      '两腿目标都算完后，按基础频率将时钟推进 8 毫秒。');
    if(!basic){
      g('down',97,97,'Estimate heel and toe height without contact sensors. The two flags indicate the current and previous estimates.',
        '无接触传感器时用几何关系估计脚跟和脚尖高度。两项标志表示本次和上次是否着地。');
      g('touch',100,100,'Only a new landing can pull the clock towards the reference phase. A zero gain leaves the clock unchanged even when this line executes.',
        '只有刚着地时才尝试把时钟拉向参考相位。增益为零时，执行本行也不会改变相位。');
    }
    if(warp)g('cadence',133,133,'Speed error shifts the phase for the next decision. A fixed rhythm alone would miss this feedback.',
      '速度误差改变下一步的相位，从而修正步频。');
    if(mpc){
      plan('residual',98,98,'Add just the first residual to the six live commands. Read the chosen plan, its score and its first six corrections in order.',
        '只将最佳方案第一步的残差加入六项实际指令。依次显示所选方案、得分和首步六项修正。');
      plan('next',99,99,'Shift the remaining actions left, multiply by 0.9 and append zeros for the next decision.',
        '把剩余动作前移一格，乘 0.9 后在末端补零，供下一轮继续试算。');
    }
  }
  env('action',64,64,'Cast the actual six commands to float32. The first three drive the right hip, knee and ankle. The left leg follows.',
    '六个实际指令转为单精度。前三项控制右髋、右膝、右踝，后三项控制左腿。');
  env('step',65,65,'Advance MuJoCo four times at 2 ms. The run stops if torso height leaves (0.8, 2) m or absolute pitch reaches 1 rad.',
    'MuJoCo 连续推进四个 2 毫秒物理步。躯干高度不在 (0.8, 2) 米内或俯仰角绝对值达到 1 弧度时终止。');
  env('score',66,66,'Add the forward speed and one point for staying upright. Deduct 0.001 times the sum of squared commands.',
    '奖励包括前进速度和保持直立的 1 分，减去指令平方和的千分之一。');
  env('feet',70,70,'Count landings using the post-step pose. Flight is the fraction of steps when both estimated foot heights exceed the contact threshold.',
    '根据动作执行后的姿态统计着地次数。腾空占比是估算双脚同时离地的步数比例。');
  const ids=Object.fromEntries(rows.map((r,i)=>[r.key,i]));
  return {ids,lines:rows.map(r=>r.snippet),guide:{title,summary,notes:rows.map(r=>r.note)}};
}
