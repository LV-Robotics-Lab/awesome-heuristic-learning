import {order,address} from './source-map.js';

export function program(t,early){
  const entries={
    begin:[t('Read the encoders','读取编码器'),t('Each observation has 23 joint angles and speeds. The policy uses the angles. The pen estimate contains three coordinates in metres and a direction vector. Its timestamp identifies the camera exposure.','每次观测有 23 个关节的角度和速度。策略用到角度。笔的估计位姿由三个以米计的坐标和一个方向向量组成，时间戳记录相机采样时刻。')],
    thin:[t('Thin the target','细化字样'),t('The target is a 400 × 300 grayscale image, with one pixel per millimetre. Pixels darker than 128 form the requested letters. Iterative thinning finds the centre of each stroke.','目标是 400 × 300 的灰度图，每像素 1 毫米。低于 128 的像素构成字形，反复细化得到笔画中线。')],
    graph:[t('Find junctions','寻找交点'),t('Each centre pixel becomes a node. The program follows connected neighbours until a stroke ends or branches.','中线上的像素变成节点。程序沿连接的邻居寻找笔画末端与分岔。')],
    network:[t('Join paths','连接笔画'),t('The network here is a graph of pixels. At a junction the program looks for pairs of segments pointing along the same line.','network 在这里指像素组成的图。程序在交点处寻找方向接近共线的笔画。')],
    order:[t('Set stroke order','确定笔顺'),t('The planner smooths each path, splits sharp corners and groups strokes by their positions on the sheet. The target overlay shows the selected paths.','规划器平滑笔画，在拐角处分段，然后按纸上的位置分组。目标叠图显示选出的路径。')],
    state:[t('Read joint angles','读取关节角'),t('q holds the current seven Panda angles followed by sixteen Allegro angles in radians. The policy also checks the camera timestamp. It never reads the simulated contact forces.','q 的前七项是 Panda 机械臂的角度，后十六项是 Allegro 手指角度，单位为弧度。策略还检查相机时间戳，无法读取仿真接触力。')],
    relative:[t('Align camera and hand','对齐相机和手掌'),t('After tick 500, a fresh pose estimate is matched to the arm angles at exposure time, two ticks ago. Forward kinematics give the hand frame. The program stores the pen offset there in millimetres.','第 500 拍后，新收到的笔位姿与两拍前采样时的关节角对齐。程序用正向运动学算出手掌坐标系，记录笔在其中的位置，单位为毫米。')],
    estimate:[t('Locate the pen','估计笔的位置'),t('Average the visible pose samples to estimate x, y and the shaft angle. The policy plans a reach from the initial sample, then refines the grasp after the approach.','平均可见的位姿样本，得到平面坐标和笔轴角度。策略在首次采样后规划接近动作，再根据新观测修正抓取位置。')],
    move:[t('Move the arm','移动机械臂'),t('A smooth ramp interpolates the 23 joint targets. The generator runs for the initial reach and later for transport to the paper.','平滑曲线在 23 个关节的目标角之间插值。拾笔前的接近和拾笔后向纸面转运都调用这个生成器。')],
    lower:[t('Lower the open hand','张手下降'),t('an solves for seven arm angles at the desired height. op keeps the fingers open with an adjustment for wrist orientation.','an 求解目标高度对应的七个机械臂关节角。op 根据当前腕部方向修正张开的手指。')],
    close:[t('Close the fingers','合拢手指'),t('Use 40 control ticks to move the fingers from the open pose to a pinch. The pen is a free body, so contact must hold it.','用 40 个控制周期让手指从张开过渡到捏合。笔是自由刚体，必须靠接触力抓住。')],
    hold:[t('Hold the pinch','保持夹持'),t('Keep the arm and finger targets fixed for 25 ticks while the contact settles.','保持手臂和手指目标角 25 拍，让接触稳定下来。')],
    lift:[t('Pick up the pen','提起笔'),t('The arm raises the pen while the fingers change grip. The evaluator requires at least two fingers to hold it clear of the table for 0.2 seconds, with the pen centre over 20 mm above the surface.','手臂抬起时手指变换握姿。评测器要求至少两指握住，笔心离桌面超过 20 毫米，无支撑持续 0.2 秒。')],
    steady:[t('Settle the grip','稳定握笔'),t('Hold the writing grip for one second. The pose samples gathered now help calibrate the pen offset.','保持书写握姿一秒。此时收集的位姿样本用于估计笔在手中的偏移。')],
    approach:[t('Approach the sheet','接近纸面'),t('Interpolate 120 arm positions through inverse kinematics, lowering the tool towards the writing surface.','通过逆运动学计算 120 个手臂位置，让笔下降并接近纸面。')],
    hover:[t('Wait above the sheet','悬停'),t('The hand waits for 75 ticks above the sheet before planning the writing motion.','手在纸面上方等待 75 拍，然后规划书写动作。')],
    trajectory:[t('Plan arm motion','规划手臂运动'),t('Use up to 1.2 seconds of recent pen observations to adjust the grip estimate. Fit the stroke timing to the remaining budget, solve inverse kinematics and compensate for each joint’s lag.','用最近 1.2 秒内的笔位姿修正握持估计。按照剩余时间安排笔画速度，求解逆运动学并补偿每个关节的滞后。')],
    write:[t('Write with feedback','反馈书写'),t('The arm follows the planned path. Finger commands adjust for the difference between the initial writing grip and the current sixteen finger angles. No camera checks the ink.','手臂沿已规划的路径移动。手指指令根据书写开始时的握姿和当前十六个手指角度的差值调整。没有相机检查墨迹。')],
    limits:[t('Apply joint limits','限制关节角'),t('Clip all 23 angles to the model limits. Each new command covers 10 ms and the environment bounds speed and acceleration.','将 23 个角度限制在模型允许范围内。每条指令作用 10 毫秒，环境还会限制速度和加速度。')],
    physics:[t('Advance 2 ms','推进 2 毫秒'),t('MuJoCo integrates a position servo with gravity compensation and bounded torque. Five physics steps fit into each control period. The view follows the resulting body poses.','MuJoCo 计算带重力补偿和力矩限制的位置伺服。每个控制周期包含五个物理步。画面显示积分后的刚体位姿。')],
    ink:[t('Deposit ink','落墨'),t('Only actual tip contact can leave ink. The evaluator checks the grip, barrel support and a 0.02 N normal-force threshold. Pressure and speed affect width. This force is available to the evaluator.','仅笔尖实际接触才会留下墨迹。评测器检查握持、笔杆支撑和 0.02 牛顿的法向力阈值。压力和速度影响线宽。力数据供评测器使用。')],
    blocked:[t('Pen occluded','笔被遮挡'),t('At least one shaft landmark is hidden from all three cameras. This sample will arrive without a pose two ticks later.','笔轴上至少一个标记点对三台相机都不可见。两拍后，控制器收到的这帧没有笔的位姿。')],
    visible:[t('Sample the pen','采样笔位姿'),t('The three fixed cameras test visibility by ray casting. Every 100 ms the environment samples a noisy six-number pose if both landmarks are visible. Delivery takes another 20 ms.','三台固定相机用射线检测可见性。每隔 100 毫秒，若笔轴的两个标记点可见，环境生成带噪声的六维笔位姿，20 毫秒后送达。')],
    settle:[t('Deliver feedback','送回观测'),t('The next call receives encoder readings and the latest delivered pen sample. Grasp status and contact force are shown here for inspection only.','下一拍取得编码器读数和最新送达的笔位姿。画面上的夹持状态与接触力仅供观察。')],
    mask:[t('Rasterize ink','栅格化墨迹'),t('Pillow draws the contact samples on a 400 × 300 grid. It joins only consecutive points within 5 mm. The final sheet shows exactly the mask used for scoring.','Pillow 将接触点画在 400 × 300 网格上，只连接间距不超过 5 毫米的连续采样点。最终纸面显示实际参与评分的掩码。')],
    compare:[t('Check every glyph','逐字核对'),t('Each glyph needs at least 75% precision and centreline recall within 2 mm. Its ink area must stay within 2.5 times the target. Every glyph must pass.','每个字在 2 毫米容差下的精确率与中线召回率都需达到 75%，面积不能超过目标的 2.5 倍。每个字都要通过。')],
    done:[t('Score the trial','评定本次书写'),t('The score weights the image 50%, grip 20%, pressure 15% and motion 15%. To finish, keep holding the pen at least 2 mm above the sheet for 0.1 seconds.','总分由字形 50%、握笔 20%、压力 15% 和运动 15% 构成。结束时还要握住笔并将笔尖抬离纸面至少 2 毫米，持续 0.1 秒。')]
  };
  if(early){
    entries.relative[1]=t('When a pose arrives, convert it to the hand frame and save it without its timestamp. After a long occlusion the last visible estimates can describe an earlier grip.',
      '每当位姿送达，将其转换到手掌坐标系，保存时没有保留时间戳。遮挡过久后，最后可见的位姿可能对应之前的握姿。');
    entries.trajectory[1]=t('The first version uses up to 12 stored samples for grip and 14 for height, regardless of age. The planner requests 5.1 mm of lift for the first transfer. Choose Final to compare the time filter and a higher first approach.',
      '初版用最后 12 帧估计握姿、14 帧估计高度，未限制样本年龄。第一次移笔高度为 5.1 毫米。切换到终版可比较基于时间的筛选和更高的首次移笔。');
  }
  return order.map((k,i)=>[i+1,...entries[k],address(k,early)[0]]);
}

export const n=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'—';
export const list=(a,d=2)=>a?.map(v=>n(v,d)).join(' ')||'—';
export const millimetres=a=>a?.slice(0,3).map(v=>v*1000);
export function describe(e,t){
  switch(e.kind){
    case 'begin':return list(millimetres(e.pen),1)+' mm';
    case 'thin':return e.skeleton.length+' px';
    case 'graph':return e.edges+t(' chains · ',' 段 · ')+e.nodes+t(' junctions',' 个交点');
    case 'network':return e.segments+t(' paths',' 条路径');
    case 'order':return e.strokes.length+t(' strokes',' 笔');
    case 'state':return 'q₁ '+n(e.q[0],3)+' · '+t('camera ','相机 ')+(e.stamp??'—');
    case 'estimate':return list(millimetres(e.xyz.slice(0,2)),1)+' mm · '+n(e.xyz[2],2)+' rad';
    case 'relative':return list(e.local,2)+' mm';
    case 'trajectory':return e.n+t(' targets · ',' 个目标 · ')+n(e.offset)+' mm';
    case 'limits':return e.limitHits+t(' clipped',' 个限幅')+' · 23';
    case 'physics':return 'τ₁ '+n(e.tau[0],2)+' N·m · '+(1+(e.sub-1)%5)+'/5';
    case 'ink':return n(e.force,3)+' N · '+n(e.dots[0][2])+' mm';
    case 'visible':case 'blocked':return '#'+e.sampled+' → #'+(e.sampled+2);
    case 'settle':return n(e.t,3)+' s · '+(e.held?t('held','握住'):t('free','未握住'));
    case 'mask':return e.pixels.length+' px';
    case 'compare':return e.glyphs.map(g=>g.char+(g.success?' ✓':' ×')).join(' ');
    case 'done':return n(e.result.score,3)+' / 100';
    default:return 'q₁ '+n(e.command[0],3)+' · q₈ '+n(e.command[7],3)+' rad';
  }
}
