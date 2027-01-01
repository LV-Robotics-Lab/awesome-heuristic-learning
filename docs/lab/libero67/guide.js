import {locations,positions} from './lines.js';

export const fmt=(x,d=2)=>Number.isFinite(x)?x.toFixed(d).replace(/^-0(\.0*)?$/,'0$1'):'—';
export const vector=(v,q=1,d=1)=>v?v.map(x=>fmt(x*q,d)).join('  '):'—';
export const result=(x,t)=>x==null?'—':x?t('Pass','通过'):t('Fail','失败');
export const phase=(x,t)=>({
  look:t('Locate','定位'),approach:t('Approach','接近'),descend:t('Descend','下降'),close:t('Close','合拢'),
  lift:t('Lift','提起'),retract:t('Retract','收回'),inspect:t('Inspect','复查'),transfer:t('Transfer','移送'),
  lower:t('Lower','放下'),release:t('Release','松开'),withdraw:t('Withdraw','撤回'),
  abort:t('Abort','中止'),done:t('Stop','停止'),settle:t('Settle','静置')
})[x]||x||'—';
export const object=(x,t)=>x==='basket'?t('Basket','篮子'):t('Cheese','奶酪');
export const request=(x,t)=>x===3?t('Front + wrist','正面 + 腕部'):x===1?t('Front','正面'):t('Pose only','只读位姿');

export function summary(e,t){
  switch(e.kind){
    case 'home':return e.warm+' / 10 · '+fmt(e.sensor,3)+' s';
    case 'init':case 'initDemo':return e.task.map(pair=>pair.join(' → ')).join(', ');
    case 'read':return 'XYZ '+vector(e.pose.slice(0,3),100,2)+' cm';
    case 'ask':case 'feed':return 't '+e.t+' · '+request(e.mask,t)+(e.frozen&&e.mask?t(' · frame 0',' · 首帧'):'');
    case 'match':case 'cross':return object(e.label,t)+' '+vector(e.xy,100,1)+' cm · '+fmt(e.score,3);
    case 'shiftItem':case 'shiftBasket':return 'Δ '+fmt(100*e.change,2)+' cm';
    case 'targets':return 'C '+vector(e.item,100)+' · B '+vector(e.basket,100)+' cm';
    case 'gate':return fmt(e.gap*1000,2)+' / '+fmt(e.limit*1000,2)+' mm · '+(e.lift&&e.gap>=e.limit?t('Carry','移送'):t('Retry branch','重试分支'));
    case 'retry':return t('Retry ','重试 ')+e.number+' · '+fmt(e.gap*1000,2)+' mm';
    case 'servo':return phase(e.phase,t)+' · Δ '+vector(e.delta)+' cm';
    case 'cmd':case 'cmdDemo':return e.move?vector(e.move.slice(0,6),1,2)+'  '+(e.move[6]>0?'+1':'−1'):phase(e.phase,t);
    case 'open':return e.settled+' / 20 · −1';
    case 'force':return e.push?object(e.push.type,t)+' · '+vector(e.push.delta,100)+' cm':t('No force','外力为零');
    case 'need':return request(e.need,t);
    case 'torque':return 'τ₁…₇  '+vector(e.ctrl.slice(0,7),1,2);
    case 'sample':return fmt(e.sensor,3)+' s · '+fmt((e.pose[7]-e.pose[8])*1000,1)+' mm';
    case 'physics':return '25 × 2 ms · '+fmt(e.seconds,2)+' s';
    case 'check':return e.ok?t('Inside','篮内'):t('Outside','篮外');
    case 'after':return t('Contact ','接触 ')+e.touch.join(' / ')+' · '+t('Calm ','稳定 ')+(e.calm?'✓':'—');
    case 'report':return e.result.steps+' · '+result(e.result.success,t);
    case 'verified':return e.result.exact?t('All bytes match','字节一致'):t('217 · non-IPP at 3 decimals','217 步 · 非 IPP 三位小数一致');
  }
}

export function program(demo,t){
  const lines=[];
  function row(k,title,note){
    const [file]=locations[k];
    lines.push([positions[k],title,note,file]);
  }
  if(!demo)row('home',t('Settle the arm and objects','机械臂与物体就位'),
    t('Load the selected LIBERO-Object start, then apply ten 50 ms commands with the gripper open. Every step runs the original operational-space controller and MuJoCo.',
      '载入指定的 LIBERO-Object 初始状态，连续张爪十个 50 毫秒周期，每步都经过原版操作空间控制器和 MuJoCo。'));
  row(demo?'initDemo':'init',t('Read the instruction','解析指令'),
    t('Policy selects a routine from the instruction and first robot reading. The visual bank, code and priors together occupy 67,430 bytes. No object coordinates are passed to this routine.',
      'Policy 读取指令和初次机器人测量，选择对应程序。模板、代码和先验共 67,430 字节。程序拿不到物体的真实坐标。'));
  if(!demo)row('read',t('Read the robot','测量机械臂'),
    t('The nine inputs are the grip site XYZ, hand quaternion in xyzw order and two finger slides. Their difference is the opening. Both vision modes read the live robot.',
      '九个数分别是抓取点 XYZ、手部四元数 xyzw 和两指滑动关节。关节之差是开度，两种视觉条件下都读取实时机械臂。'));
  row(demo?'feed':'ask',t('Request the cameras','按需取图'),demo?
    t('The original demo checks each request against the lossless capture before consuming its next RGB frame. It supplies measured poses, with no environment stepping.',
      '原作示例先将相机请求与无损记录核对，再取下一幅 RGB。位姿同样来自记录，此模式不推进环境。'):
    t('The policy requests only a pose, front RGB or both cameras. Frozen vision substitutes the opening images and camera pose. The separate inspection view always follows the simulation.',
      '程序可能只要位姿、正面图或双视角。冻结视觉时仅用开局图像及拍照时位姿。独立观察视角一直跟随当前仿真。'));
  row('match',t('Match a template','匹配模板'),
    t('Score front-view candidates, select four separate peaks and refine their neighbourhoods. This row reports the XY estimate in centimetres and its template score. A score is not a probability.',
      '在正面画面上为候选点打分，取四个分离的高峰，再搜索邻域。此处报告 XY 估计值和模板分数，分数并非概率。'));
  row('cross',t('Cross-check at the wrist','腕部视角复核'),
    t('If a front match is uncertain, project nearby candidates into the wrist camera using its measured pose. The original code combines both scores.',
      '正面匹配分偏低时，用拍摄时的位姿将附近候选点投影到腕部相机，原程序结合两个分数。'));
  for(const [k,name] of [['shiftItem',t('Update cheese position','修正奶酪位置')],['shiftBasket',t('Update basket position','修正篮子位置')]])
    row(k,name,t('This branch counts a change in the visual estimate over 1.9 cm after the matching checks. It receives no signal about external pushes.',
      '匹配通过后，这条分支记录超过 1.9 厘米的视觉估计变化。策略没有接收外力事件。'));
  row('targets',t('Set the visual targets','更新视觉目标'),
    t('C and B are the policy’s own cheese and basket estimates. Compare these with the evaluator coordinates in the measurements panel.',
      'C 和 B 是策略估计的奶酪、篮子位置。可以与测量页中独立计分器读取的真实位置比较。'));
  row('gate',t('Check the lift and gap','检查提起结果与开度'),
    t('A failed lift routine or an aperture below the plan’s threshold takes the continue branch. The evaluator checks two-finger contact independently.',
      '提起过程失败或夹爪开度小于计划阈值时，执行 continue。两指接触由计分器另外判断。'));
  row('retry',t('Return for another grasp','返回重抓'),
    t('The generator resumes its loop with a previous plan in hand, increments the retry counter, withdraws and inspects the scene again.',
      '生成器带着上一轮计划回到循环，增加重试次数、收回夹爪、重新观察。'));
  row('servo',t('Move toward the target','追踪目标'),
    t('Subtract the measured coordinates from the target, add rotational error and damping, clip six values, then append +1 to close or −1 to open.',
      '目标减去实测坐标，再加入旋转误差与阻尼，限幅后附加夹爪指令。+1 合拢，−1 张开。'));
  row(demo?'cmdDemo':'cmd',t('Return seven controls','返回七个控制量'),
    t('The last component controls gripper direction. A missing command means the program has stopped. This output is computed again on every run.',
      '最后一项控制夹爪方向。返回空值表示程序结束。每次运行都重新计算动作。'));
  if(demo){
    row('verified',t('Verify the action sequence','核验动作序列'),
      t('Run demo.verify. It checks phases and gripper timing exactly, then accepts the original action digest or the separate non-IPP digest after rounding to three decimals.',
        '调用 demo.verify，阶段和夹爪时序须精确一致。动作接受原摘要或非 IPP 对照的三位小数摘要。'));
  }else{
    row('open',t('Allow one second to settle','多留一秒静置'),
      t('After the policy stops or reaches the budget, apply twenty commands with zero arm input and an open gripper.',
        '程序停止或耗尽预算后，再执行二十步零手臂输入、保持张爪的指令。'));
    row('force',t('Apply a physical disturbance','施加物理扰动'),
      t('The evaluator may pull the cheese just before contact or drag the basket during transport. A seeded velocity servo acts through a horizontal force and moment at the lower edge.',
        '计分器可在接触前推走奶酪，或在移送中拖动篮子。由种子决定目标位移，通过物体下沿的水平力及力矩跟踪速度。'));
    row('need',t('Schedule the next observation','安排下次取图'),
      t('Only the selected sensors feed the controller at the next tick. Additional pictures in the viewer are inspection-only.',
        '只有指定传感器的数据会在下个周期送给控制器。查看器的其他画面仅供观察。'));
    row('torque',t('Solve the Panda controller','解算 Panda 控制器'),
      t('The first 2 ms substep sets an end-effector goal. The original OSC computes seven joint torques using the live mass matrix and site Jacobian. The last two actuators set finger targets.',
        '首个 2 毫秒子步设置末端目标。原 OSC 用实时质量矩阵和抓取点雅可比矩阵求七轴力矩，其余两个执行器设置手指目标。'));
    row('sample',t('Sample the sensor clock','按传感器时钟采样'),
      t('robosuite 1.4.1 samples at substep 24 of 25. The image and measured gripper state in this row belong to the next policy input.',
        'robosuite 1.4.1 每个周期在第 24 个子步采样。此行的图像和机械臂读数属于下一次策略输入。'));
    row('physics',t('Finish 25 MuJoCo substeps','完成 25 个物理子步'),
      t('Each 2 ms step integrates the actual actuator commands, contacts and applied forces. The evaluator uses the state after substep 25.',
        '每 2 毫秒按实际执行器指令、接触和外力积分。计分器读取第 25 子步后状态。'));
    row('check',t('Test the basket region','检查篮内区域'),
      t('The LIBERO task applies SiteObject.in_box to the cheese origin and the named basket region. This can become true for only a short time.',
        '原任务将奶酪物体原点与篮内区域传给 SiteObject.in_box。短暂进入也可能触发。'));
    row('after',t('Account for contacts','核对接触与稳定'),
      t('Bits 1 and 2 identify left and right finger contacts. Both fingers must grab the cheese, with contact maintained during a lift of more than 7.5 cm.',
        '1、2 分别代表左指和右指，3 表示两指。严格条件要求两指曾同时夹住，且提起超过 7.5 厘米时仍有接触。'));
    row('report',t('Score this run','本局判定'),
      t('Standard scoring accepts a hit during control. The disturbance protocol also checks the lift, the commanded displacement, ten calm final frames and hand height above 19.5 cm.',
        '标准局采用策略控制期间曾经入篮。扰动局还要求有效推移、提起、最后十帧脱手稳定，且抓取点高于 19.5 厘米。'));
  }
  return {lines,file:'policy/agent.py',size:'67,430 B'};
}
