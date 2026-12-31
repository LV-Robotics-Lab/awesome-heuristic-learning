import {start} from './run.js?v=swap1';
import {trinkle} from './controller.js?v=swap1';
import {conditions,settings} from './trials.js?v=swap1';

// Compact operation names for the trace. The worker resumes Python to each
// measurement, then runs the same environment and scorer that drive the view.
function outline(options,t){
  const {task}=options,{reactive,paired}=conditions(options);
  const bySide=paired?.side;
  const tracking=task==='tracking';
  const title=paired?t('Which arm should pick each letter?','每个字母该由哪只手来抓？'):{
    tracking:reactive?t('When is the J ready to pick up?','何时重新抓取 J？'):t('Four timed looks at the J','定时观察四次 J'),
    cube:t('How do two grippers turn one layer?','两只夹爪怎样转动一层方块？'),
    marker:t('Two markers, one cup','把两支笔放进同一只杯子'),
    jepa:t('Where are the four letters?','四个字母在哪里？')
  }[task];
  const behavior=paired?t(
    'These are the same 384 starts as the arm study. A single saved RGB frame and the matching MuJoCo state start each trial. Python gets pixels only. ',
    '这里使用选臂实验的 384 个开局。每局从作者保存的初始位姿和对应的 RGB 图像开始，Python 策略只读图像。')+
    (bySide?t('Use the hand on the side of the estimated grasp point. ','用抓点所在一侧的手。'):
      t('Use the left hand for J and E, the right for P and A. ','左手拿 J 和 E，右手拿 P 和 A。'))+
    (paired.retract?t('Return the arm to its starting pose after release.','松手后让手臂回到起始姿势。'):
      t('After release, hover above the letter.','松手后悬停在字母上方。')):{
    tracking:reactive?t('While waiting, Trinkle samples the head camera at 10 Hz. Once J has moved and settled, INTACT uses the same image to plan a recovery. Each reach then runs without new images.',
      'Trinkle 等待时每秒拍摄 10 帧。J 移动后稳定下来，INTACT 就用这一帧规划抓取。伸手到收回期间不再读图。'):
      t('INTACT samples the camera at 2.70, 8.90, 17.90 and 26.00 seconds. It estimates the pose anew each time, then runs that reach without further images.',
      'INTACT 在 2.70、8.90、17.90 和 26.00 秒时各拍一张照片。每次重新估计位姿，执行这段动作时不再读图。'),
    cube:t('One image locates the yellow top face. The left gripper lifts the cube and the right gripper turns the upper layer. No later observation changes the moves.',
      '用一张照片定位黄色顶面。左爪抬起方块，右爪转动顶层。之后的动作不再使用图像反馈。'),
    marker:t('One image locates the two markers. Each gripper follows its own approach, lift, tip and release sequence. The cup stays in a fixed location.',
      '一张照片定位两支笔。两只夹爪分别接近、提起、倾转并松开，杯子的位置固定。'),
    jepa:t('A single view locates every letter. The left gripper moves J and E, the right gripper moves P and A. The arms finish the plan without another look.',
      '一次观察定位全部字母。左爪移动 J 和 E，右爪移动 P 和 A。后续按计划执行，不再拍照。')
  }[task];
  const test={
    tracking:t('At commands 324, 774, 1,189 and 1,600, check that J rose above 22 mm during the interval and that all four letters are aligned. Each position error must be under 18 mm and each angle error under 15°.',
      '在第 324、774、1189、1600 条指令后检查该区间是否抬起 J 超过 22 毫米，以及四个字母是否全部对齐。每个位置偏差须小于 18 毫米，角度偏差小于 15°。'),
    jepa:t('Record each letter’s peak height. All four must rise above 22 mm, with final position errors under 18 mm and angle errors under 15°.',
      '记录每个字母的最大高度。四个字母都须升到 22 毫米以上，最终位置偏差小于 18 毫米，角度偏差小于 15°。'),
    cube:t('With the cube above 100 mm and the turn between 10° and 84°, check left contact with the base and right contact with the layer. The turn must then exceed 80°.',
      '方块高于 100 毫米且转角在 10° 和 84° 之间时，检查左臂与底座、右臂与顶层同时接触。转角还要超过 80°。'),
    marker:t('Record each marker’s peak height. Both centers must rise above 120 mm. In the final checks both markers must cross the rim and sit inside the upright cup.',
      '记录每支笔的最大高度。两支笔的中心都须升到 120 毫米以上。最后检查两支笔是否都穿过杯口并落入直立的杯中。')
  }[task];
  const visible=[
    ['look','image = look()',paired?t(
      'Read the original 320 × 240 head camera image from the selected trial. All four programs receive identical pixels. MuJoCo simulates all subsequent motion here.',
      '读入所选开局的 320 × 240 头部相机原图。四个程序接收完全相同的像素，之后的运动均由本机 MuJoCo 仿真。'):t('Read 320 × 240 RGB pixels from the simulated head camera. The inset shows the last image delivered to Python. Rotating your view does not rotate this camera.',
      '从仿真头部相机读取 320 × 240 的 RGB 图像。小窗显示最近一次传给 Python 的照片。旋转观察视角不会改变相机。')],
    ['pts','masks = pts(image)',t('The published color thresholds produce blue, green, red and yellow masks. The four values count the pixels in each mask.',
      '原程序用颜色阈值提取蓝、绿、红、黄四个掩码。四个数分别是对应的像素数量。')],
    ...(paired&&!bySide?[['arm','s = -1 if j < 2 else 1',t(
      'Choose the arm by letter before measuring the grasp point. j counts J, E, P and A from zero. −1 selects the left arm, +1 the right.',
      '在计算抓点之前按字母选臂。j 从 0 到 3 依次代表 J、E、P、A。−1 选左臂，+1 选右臂。')]]:[]),
    ['loc','points = loc(mask, h)',paired?t(
      'Project mask pixels onto a plane 5.5 mm above the table. Each letter has its own grasp offset from the estimated center.',
      '把掩码像素投影到桌面上方 5.5 毫米的平面。每个字母各有一个相对估计中心的抓取偏移量。'):t('Project selected pixels onto a horizontal plane. The trace gives the pixel count and mean XY position in millimeters. The cube uses 57 mm, the other tasks 7 mm.',
      '将选中像素投影到水平面。这里显示像素数及平均横纵坐标，单位为毫米。方块用 57 毫米高的平面，其余任务用 7 毫米。')],
    ...(bySide?[['arm','s = 1 if not tr and x.real > 0 else -1',t(
      'The real part of the estimated grasp point x is the horizontal coordinate in metres. Positive selects the right arm. The trace shows the same value in millimetres. tr is false for this task.',
      '抓点 x 的实部为横坐标，单位为米，正值选右手。执行时以毫米显示。拼字任务的 tr 为假。')]]:[]),
    ...(reactive?[['detect','ready = detector.update(image)',t('Require at least 80 blue pixels, displacement of at least 25 mm and five samples within 0.5 mm of the latest center. Five samples at 10 Hz span 0.4 s. The displayed count is the length of the recent buffer.',
      '至少要有 80 个蓝色像素，位移达到 25 毫米，且最近五次测量与最新中心的距离都小于 0.5 毫米。10 Hz 下五次测量跨越 0.4 秒。这里的计数是当前缓冲区长度。')]]:[]),
    ['ik','q = ik(s, x, y, z, a, g, t)',t('Inverse kinematics converts a desired tool pose into six joint angles and one gripper target. Some movements use explicit joint targets and skip this call.',
      '逆运动学把末端位姿转换成六个关节角和一个夹爪目标。部分动作直接指定关节目标，跳过此调用。')],
    ['go','go(q, L, H)',t('Enter a motion segment. L is the number of interpolated commands, H the extra commands at the endpoint. Each command represents 20 ms.',
      '进入一段动作。L 是插值指令数，H 是终点保持指令数，每条指令对应 20 毫秒。')],
    ['act',reactive?'step(target)':'act(target)',t('Python emits 14 numbers in actuator order. The trace shows the first joint of each arm in radians. The simulation has not moved yet.',
      'Python 按执行器顺序输出 14 个数。这里显示两臂第一个关节的弧度值。此时物理状态尚未推进。')],
    ['ctrl','d.ctrl[:] = clip(target)',t('Apply the actuator limits before writing the command. The two numbers are left and right gripper targets in millimeters.',
      '按执行器范围截断目标后写入指令。两个数分别为左右夹爪的目标值，单位为毫米。')],
    ['step','scene.step(ms=20)',tracking?t('Advance 20 one-millisecond MuJoCo steps. Each substep computes the external push from the current letter position and velocity. Only the disturbance target comes from tracking.csv.',
      'MuJoCo 推进 20 个一毫秒子步。每个子步根据字母的实时位置和速度计算外力，tracking.csv 只提供外力目标。'):
      t('Advance MuJoCo by 20 one-millisecond steps, then update body poses and contacts. The left view changes at this operation.',
        'MuJoCo 推进 20 个一毫秒子步，接着更新刚体位姿和接触。左侧场景在此时变化。')],
    ['judge','judge(scene)',test],
    ['stop','return from run()',t('The Python controller returned. Its final command count excludes any remaining hold time. The independent evaluator still has to finish.',
      'Python 控制程序已经返回，指令数不含后续保持时间。独立评测器还需完成检查。')],
    ['hold',reactive?'target = home.copy()':'target = d.ctrl.copy()',t('Complete any remaining tracking interval, then hold for another 25 commands. During these holds there are no calls to the planner.',
      '完成剩余跟踪时间，再保持 25 条指令。保持期间不调用运动规划器。')],
    ['check','ok = terminal(scene)',task==='cube'?t('Check every five hold commands. The cube must finish within 5° of 90°, within 2 mm of its 28.5 mm resting height and within 50 mm of its starting XY position.',
      '每五条保持指令检查一次。最终转角与 90° 相差须小于 5°，高度与 28.5 毫米相差小于 2 毫米，平面位移小于 50 毫米。'):
      t('Recheck the final arrangement after every five hold commands. All five tests must pass.',
      '每五条保持指令后重新检查最终摆放，五次都要通过。')],
    ['verdict','passed = pass_trial()',t('Combine the task checks with the MuJoCo warnings and finite-position test. This is the first point at which a trial result exists.',
      '结合任务检查、MuJoCo 警告和位置数值有效性，首次给出整次实验的结果。')]
  ];
  const index=Object.fromEntries(visible.map(([key],i)=>[key,i]));
  return {index,lines:visible.map(row=>row[1]),guide:{title,summary:behavior+t(
    ' Live trace follows calls and scoring operations. Original shows the Python files.',
    ' 逐行执行展示调用和评分步骤，原始代码页显示 Python 文件。'),notes:visible.map(row=>row[2])}};
}

export async function load({zh=false,options=settings(new URLSearchParams()),signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const {reactive}=conditions(options);
  const run=await start(options,signal,t),{sim,code}=run;
  const {index,lines,guide}=outline(options,t);
  // Hide the three camera-mount pieces in the spectator view only.
  // The policy's independent sensor always sees the complete geometry.
  const shapes=sim.visual.shapes.filter(s=>s.body!=='world'||s.i<8||s.i>10);
  const raw=reactive?'# tracking.py\n'+code.tracking+'\n# policy.py\n'+code.code:code.code;
  return {
    mj:sim.mj,model:sim.model,data:sim.data,visual:{shapes,meshes:sim.visual.meshes},
    camera:{eye:options.task==='cube'?[.20,-.84,.91]:[.10,-.69,1.06],target:[0,.032,.11],fit:1.11,fov:40},
    dt:.02,source:reactive?trinkle:code.source,raw,language:'Python',lines,guide,
    *tick(){
      for(const {kind,value} of run.tick())yield {line:index[kind],value};
      return run.scene.ok!==null;
    },
    readout:run.readout,detail:run.detail,reset:run.reset,dispose:run.dispose,
    result:()=>run.scene.report(),indices:index
  };
}
