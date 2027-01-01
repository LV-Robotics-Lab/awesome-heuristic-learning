import {sites,variables} from './probes.js';

export const tasks=(t)=>({
  jepa:t('Letters','拼字'),cube_turn:t('Cube','转方块'),
  marker_insertion:t('Markers','插笔'),airpods_insertion:t('Earbud','耳机入盒'),
  jepa_perturbation:t('Recovery','移位恢复')
});

export function objective(task,t){
  if(task==='cube_turn')return t(
    'Both grippers must pinch opposite parts together above 70 mm near the quarter turn. Return the upright base within 10 mm of its start and the face within 5° of 90°.',
    '接近四分之一圈时，双爪须同时夹住上下两部分，方块中心高于 70 毫米。直立放回后，中心距起点小于 10 毫米，转角距 90° 小于 5°。');
  if(task==='airpods_insertion')return t(
    'Lift the loose bud above 60 mm. Finish with both upright and seated within 2.5 mm on each axis and 1 mm in height. The lid must be within 5° of closed.',
    '散落的耳机须高于 60 毫米。结束时两只耳机都要竖直入槽，横纵误差分别小于 2.5 毫米，高度误差小于 1 毫米。盒盖距闭合小于 5°。');
  if(task==='marker_insertion')return t(
    'Raise both pens above 155 mm. Each must finish upright, less than 26 mm from the cup center, with its center 64–74 mm high. The cup must stand upright too.',
    '两支笔须分别升至 155 毫米以上。最后笔和杯须直立，笔的中心距杯心小于 26 毫米，高度介于 64 与 74 毫米之间。');
  return t('Lift each letter above 50 mm. Finish flat with position error under 5 mm and angle error under 5°.',
    '四个字母都要升至 50 毫米以上。落桌后须平放，位置误差小于 5 毫米，角度误差小于 5°。')+
    (task==='jepa_perturbation'?t(' The outside hand must have moved one block twice.','外来人手还须把同一个字母移走两次。'):'');
}

export const summary=(task,t)=>({
  jepa:t('Frame Δ marks the pixels that changed, including lighting changes. The controller waits when the count exceeds 140.','“帧间变化”标出发生变化的像素，包括光照变化。超过 140 个时程序会等一等再拍。'),
  cube_turn:t('Watch the second gripper turn the face, then the head camera check for drift.','右爪拧动顶层后，头部相机再检查方块有没有偏移。'),
  marker_insertion:t('The longer pause above the cup lets the second marker stop swinging.','放下第二支笔前，程序会等待它停止摆动。'),
  airpods_insertion:t('The right wrist looks for an empty slot before the arms pass the earbud.','右腕先定位空槽，双臂再交接耳机。'),
  jepa_perturbation:t('The outside hand moves a block twice. Check how often Rust waits for a new image. It can recover the block without entering that wait.','外来人手会两次移走字母。留意 Rust 因帧差等了几次。即使不触发这段等待，程序也可能找回字母。')
})[task];

function explain(n,t){
  if(n===91)return t('Divide the sum of the projected points by the count, with a minimum denominator of one.',
    '把各点坐标求和再取平均。分母至少为一，空集也可处理。');
  if(n===115)return t('The median for one RGB channel comes from 380 sampled pixels. Divide that channel by this reference before testing colors.',
    '每通道选取 380 个像素求中位数，再以此归一化颜色。');
  if(n===130)return t('Scan only these rows and columns. The upper bounds are exclusive.',
    '只扫描给定的行列范围，不含右端点。');
  if(n===133)return t('The callback received the normalized pixels in this rectangle. Switch Mask on to see the pixels accepted by its Rust conditions. Repeated pixel helpers are counted together.',
    '回调已处理这个矩形内的归一化像素。点“掩码”可看 Rust 条件实际留下的点，逐像素调用在这里合计。');
  if(n<=176)return t('The cloud center locates the object. Its second moment estimates the axis. The third moment resolves a half-turn ambiguity, or an end offset picks a point near the tip.',
    '点云中心给出位置，二阶矩估计主轴。三阶矩帮助区分相差半圈的方向，也可以从端点回退到抓取位置。');
  if(n<=196)return t('Solve the shoulder and elbow in the plane of the target. The fourth joint stays at zero. move_to receives the bounded angles.',
    '在目标所在平面求肩肘关节角，第四关节固定为零。角度限幅后传给 move_to。');
  if(n===210)return t('Distant reaches use an extra tool tilt. d is the distance in meters.','距离较远时给工具增加倾角。d 以米为单位。');
  if(n===237)return t('Arm 0 is left, 1 is right, 2 parks both and 3 holds the previous command. The policy knows its last target but receives no measured joint angles.',
    '0 是左臂，1 是右臂，2 为双臂归位，3 保持上一条指令。程序知道自己发过什么，读不到实际关节角。');
  if(n===244||n===249)return t('The largest weighted joint change sets the duration. Only the marker routine enables the faster settings.',
    '用加权后变化最大的关节决定移动时长。只有插笔分支启用较快参数。');
  if(n===251||n===252)return t('Normalize the current interpolation step k by n. The cubic fraction starts and ends with zero slope.',
    '当前插值步 k 除以总步数 n。三次曲线在起止点的斜率都为零。');
  if(n===255)return t('Interpolate all 14 targets from the previous command to the requested pose. Each gripper uses meters.',
    '从旧指令向目标姿态插值，计算 14 个关节目标。两只夹爪以米为单位。');
  if(n===257||n===264)return t('A Rust send yields one 14-value command. The worker must complete a physical step before acknowledging it. Between camera requests the motion runs open loop.',
    'Rust 发送一组 14 个目标。执行器推进一步后才会确认。两次索图之间的动作是开环的。');
  if(n===262)return t('Hold the last command while contact forces settle. Every repeat still advances MuJoCo.',
    '保持最后一条指令，等待接触稳定。每次保持都实际推进物理仿真。');
  if(n===273||[357,404,442,512,526,562,595,616,653,664,685,741].includes(n))return t(
    'Only a request for camera 0, 1 or 2 returns new data. These are the head, left wrist and right wrist. Viewing the scene from another angle has no effect on the RGB input.',
    '只有请求相机 0、1、2 才会收到新数据，分别对应头部、左腕和右腕。旋转观察视角不会影响 RGB 输入。');
  if(n===279)return t('Convert the requested millimeter pose and tool angles into six joint commands. Pass the gripper distance and hold length to the interpolator.',
    '把毫米坐标和工具角度换算为六个关节目标，再连同夹爪距离、保持时长一起交给插值器。');
  if(n===284||[440,458,488,508,538,648,649,713,775].includes(n))return t(
    'Return the selected arm to its parked configuration and open the gripper.','让选中的机械臂回到停驻姿态，打开夹爪。');
  if(n<=304)return t('Approach, descend, change the finger gap, then lift. The chained Rust calls stop on the first failed move.',
    '靠近、下降、改变爪距，再抬升。按短路逻辑依次调用，任何一步失败都会停止。');
  if(n<=325||[403,441,611,684,740].includes(n))return t(
    'Hover over the estimated center, then build the wrist projection from the commanded joints. The true camera pose stays inside the simulator.',
    '悬停在估计中心上方，再从已发出的关节指令推算腕部投影。相机真实位姿只由仿真器使用。');
  if(n===349)return t('Back-project the selected yellow pixels onto the 57 mm plane.','把选中的黄色像素反投影到 57 毫米高的平面。');
  if(n===354)return t('Start with 40 hold commands, equal to 80 ms. The operating-system channel is replaced by cooperative suspension in the browser.',
    '先保持 40 步，共 80 毫秒。浏览器用可暂停的函数替换操作系统线程通道。');
  if(n===360||n===363)return t('A blue-channel median above 1.35 times red selects the earbud task. No task ID enters Rust.',
    '蓝通道中位数超过红通道的 1.35 倍就进入耳机分支。Rust 不接收任务编号。');
  if(n<=387)return t('With more than 35 yellow points, a color span under 165 mm selects the cube. A larger span means letters. Otherwise the program handles markers.',
    '黄色点超过 35 个时，彩色区域跨度小于 165 毫米选方块，更宽则选字母。黄色点不够则选择插笔。');
  if(n===390)return t('The controller has sent its stop code. The independent evaluator now tests the physical state.',
    '控制器发出结束码。接下来由独立评分器检查物理状态。');
  if(n<=402)return t('The head view separates the loose earbud from the box by the sign of the projected X coordinate.',
    '头部相机利用反投影后的横坐标正负，区分散落的耳机和收纳盒。');
  if(n<=438)return t('Sweep 91 angles to fit the box. Count dark pixels near each well, then refine the empty well using its center.',
    '比较 91 个角度，拟合收纳盒。分别统计两孔附近的暗像素，再用中心点修正空槽位置。');
  if(n<=458)return t('The left arm grasps the loose bud. The right arm closes before the left releases. This handoff uses a fixed sequence of joint targets.',
    '左臂抓取散落的耳机。右爪夹住后左爪才松开。交接动作按一组固定关节目标执行。');
  if(n<=467)return t('Insert into the estimated empty well, release the earbud and push the lid down along its arc.',
    '向估计的空槽插入耳机，松爪，再沿盒盖圆弧将其推合。');
  if(n<=492)return t('The fourth moment gives the square orientation modulo 90°. If the grasp is more than 415 mm away the right arm first brings the cube closer.',
    '四阶矩给出方块方向，等价方向相差 90°。抓取点远于 415 毫米时，右臂先把它移近。');
  if(n<=509)return t('The left gripper secures the base. The right gripper closes on the top, then its sixth joint follows five rotation targets.',
    '左爪夹住底座，右爪夹住顶层。右臂第六关节依次跟随五个转角目标。');
  if(n<=540)return t('Use the head camera again. Six yellow stickers remain on top. A measured drift of at least 5 mm can trigger up to two corrective moves.',
    '再次请求头部图像。顶面还剩六个黄色贴片。测得偏移达到 5 毫米时，最多纠正两次。');
  if(n<=562)return t('Compare successive head frames. More than 140 pixels with a summed channel change over 55 cause a wait and a new look. This can also respond to lighting.',
    '比较相邻头部图像。若三通道差值之和超过 55 的像素多于 140 个，程序会先等再拍。光照变化也能触发这个条件。');
  if(n<=599)return t('Choose the first letter outside the pose tolerance. A displacement above 20 mm restores its retry budget. An empty selection triggers two settling checks.',
    '按顺序选第一个偏差超限的字母。偏移大于 20 毫米时重置该字母的重试次数。没有选中时额外等待检查两次。');
  if(n<=628)return t('Choose the arm from the measured X position. Verify at least 80 wrist pixels and check that the centroid stays within 45 mm, then 3 mm on the next view.',
    '按测得的横坐标选臂。腕部掩码至少要有 80 个点，中心偏差首帧至多 45 毫米，次帧至多 3 毫米。');
  if(n<=653)return t('Use the measured angle and letter-specific offsets to grasp, lift, transfer and release. A failed wrist check skips this grasp.',
    '用测得的转角与各字母的抓取偏置计算抓、抬、移、放动作。腕部检查未通过就跳过这次抓取。');
  if(n<=697)return t('Compensate for the overhead measurement bias. An uncertain letter gets a wrist check before deciding whether to move it again.',
    '扣除俯视测量偏差。置信不足时，先用腕部图像复核，再决定是否重放该字母。');
  if(n<=716)return t('The wrist measurement failed the precision gate. Correct the pose with a deliberate second placement or return both arms home.',
    '腕部测量超出精度要求时，再放置一次修正位姿。最后让双臂归位。');
  if(n<=751)return t('Locate the cup from its green rim and each marker from its color. Fewer than 15 wrist points cause a fallback to the head-view cloud.',
    '从绿色杯沿定位杯子，按颜色分出两支笔。腕部点少于 15 个时退回头部相机点云。');
  return t('Let the pen hang vertically. Give the red pen extra settling time before the sideways transfer, then lower it into the cup in stages.',
    '让笔竖直悬挂。红笔在横移前额外等待以减小摆动，再分段下降放入杯中。');
}

export function outline(task,raw,t,sight){
  const lines=raw.split('\n').map((s,i)=>sites.includes(i+1)?s.trim():'');
  const notes=lines.map((s,i)=>s?'L'+(i+1)+'   '+explain(i+1,t):'');
  const target=objective(task,t);
  const negative=sight==='gray'?t('The author’s gray control returns a constant image, with all RGB values set to 128. The simulator and Rust code still run. ',
    '作者的纯灰对照将每个 RGB 值设为 128。仿真器与 Rust 程序仍然运行。 '):
    sight==='stale'?t('Only the first head image is captured. Later head requests reuse those bytes. Wrist images stay live. ',
      '头部只采集第一张图，之后的头部请求重复使用同一份像素。腕部仍然实时拍摄。 '):'';
  const harness=[
    ['see','reply = scene.see(request)',negative||t('Render a fresh 320 × 240 RGB frame at the current time. Apply the seeded illumination and integer noise before replying to Rust.',
      '在当前时刻渲染新的 320 × 240 RGB 图像。按种子施加光照和整数噪声，再传给 Rust。')],
    ['ctrl','d.ctrl[:] = control',t('Write both six-joint arms and both grippers. Each number is a direct position target.',
      '写入双臂各六个关节和两个夹爪的目标位置。')],
    ['carry','self.move_hand()',t('The evaluator moves one letter with an outside hand. Only a later RGB image can reveal the change to the policy.',
      '评分环境用外来人手移动一个字母。程序只能从后续 RGB 图像中发现变化。')],
    ['step','mj.mj_step(m, d)',t('Integrate one 2 ms MuJoCo step, including motor dynamics and collisions. A camera query takes no simulated time.',
      'MuJoCo 按 2 毫秒积分一步，包括执行器和碰撞。索取图像不消耗仿真时间。')],
    ['sample','self.lift[n] = max(…)',t('Check peaks and contact conditions every ten controls. ','每十条指令检查峰值和接触条件。')+target],
    ['shift','self.perturb()',t('Test the actual letter and tip positions. A second intervention is possible only after the first placement.',
      '用实际字母和爪尖位置判断是否干预。第一次放置后才可能触发第二次移位。')],
    ['stop','except StopIteration: break',t('The controller has returned to the evaluator.','控制程序已返回评分器。')],
    ['score','return scene.score()',target+t(' Both grippers must retreat. The objects must settle and the simulation must have no warnings.',
      '两爪须撤开，物体须静止，仿真不得出现警告。')],
    ['timeout','except TimeoutError:',t('More than 100 RGB requests or 30,000 commands ends the trial.','超过 100 次索图或 30000 条指令就会超时。')]
  ];
  const indices={};
  for(const [kind,row,note] of harness){
    indices[kind]=lines.length;
    lines.push(row);
    notes.push(t('Evaluator · ','评分环境 · ')+note);
  }
  return {indices,lines,guide:{title:t('What can two wrists see?','两只手腕看到了什么？'),
    summary:negative+summary(task,t)+t(' Rust pauses at the numbered lines of lib.rs. The last nine rows show the Python evaluator operations ported to the worker. Original includes the native thread wrapper. Time is simulated. Playback lingers on new observations.',
      'Rust 在 lib.rs 对应行实际暂停。最后九行显示移植到工作线程的 Python 评分操作。原始代码包含原生线程接口。时间为仿真时钟，播放会在新观测处稍停。'),notes}};
}

export function reading(line,values){
  const keys=(variables[line]||'').split(' ');
  return Array.from(values,(v,i)=>(keys[i]?keys[i]+'=':'')+num(v)).join('  ');
}
export const num=v=>Number.isInteger(v)?String(v):String(+v.toFixed(4));
