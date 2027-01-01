import {order,statements} from './source-map.js';

export const f=(x,d=1)=>Number.isFinite(x)?x.toFixed(d).replace(/^-0(?:\.0+)?$/,z=>z.slice(1)):'—';
export const vec=(q,d=2)=>q?Array.from(q,x=>f(x,d)).join(' '):'—';
export const verdict=(x,t)=>x==null?'—':x?t('Pass','通过'):t('Fail','未通过');
export function leg(stage,t){
  const s=stage?.split(':').pop();
  return ({
    approach_above:t('Approach','接近'),descend_pick:t('Lower to pick','下降抓取'),
    grip_close:t('Close grip','合拢夹爪'),lift:t('Lift','抬起'),transfer:t('Carry','搬运'),
    descend_place:t('Lower to place','下降放置'),grip_open:t('Release','松开'),
    retreat:t('Retract','收回'),park:t('Park','停到后方')
  })[s]||'—';
}
export function guide(t){
  const tips={
    model:[t('Scramble the letters','打乱开局'),
      t('The seed sets four letter poses. A separate random stream varies friction, mass, lighting, mat height, the camera and five arm offsets. The scene builder checks the complete robot description before loading its compiled model.',
        '种子决定四个字母的初始位姿。另一个随机数流决定摩擦、质量、灯光、垫高、相机偏移和五个电机的偏差。加载编译模型前会核对完整场景描述。')],
    start:[t('Park the arm','机械臂就位'),
      t('The first six qpos values and control targets are the calibrated parking angles. Two hundred steps let the foam settle for 0.4 seconds before the camera looks.',
        'qpos 的前六项和控制目标设为标定的停靠角。先推进 200 个物理步，给泡沫字母 0.4 秒落稳，再拍照。')],
    exposure:[t('Take a photograph','俯视相机拍照'),
      t('A fixed camera captures 1,280 × 720 pixels. render_top converts RGB to BGR, applies the sampled color gains and a patch of light or shade, then returns the pixels to the program. The viewer can orbit separately.',
        '固定俯视相机拍摄 1,280 × 720 的 RGB 图。render_top 转为 BGR，施加白平衡和局部明暗变化，再传给策略。旋转展示视角不影响输入。')],
    colors:[t('Separate three inks','分出三种颜色'),
      t('A calibrated perspective transform gives a mat view at 1 mm per pixel. Hue, saturation and brightness split blue J, yellow A and two coral letters into masks. Dark areas include the excluded rim and parked gripper.',
        '标定矩阵将照片投影到垫面，每像素 1 毫米。色相、饱和度和亮度分出蓝色 J、黄色 A 和两个珊瑚色字母。边缘和停靠的爪尖被排除。')],
    fit:[t('Rotate a template','旋转模板'),
      t('The program tries rotations every 5°, then refines in half-degree increments. IoU divides shared area by combined area. White pixels agree, orange appears only in the observation and teal only in the template. The program tests E and P on both coral regions before deciding.',
        '先每隔 5° 试一个方向，再以 0.5° 为间隔微调。IoU 是重合面积除以并集面积。白色为重合，橙色仅在实测中出现，青色仅在模板中出现。两块珊瑚色区域都会分别尝试 E 和 P。')],
    letters:[t('Tell E from P','区分 E 和 P'),
      t('The program compares connected regions to rotated templates. It tries both assignments for the coral pair. A hole favors P. Each detected center has coordinates in millimeters and a yaw in degrees.',
        '程序用旋转的模板匹配连通区域。对同色的 E、P 尝试两种分配，带孔的更像 P。输出为每个字母的中心位置（毫米）与偏航角（度）。')],
    plan:[t('Choose one grasp','选下一抓'),
      t('next_move uses only detections, calibration and its memory. It may park a blocking letter elsewhere. The grasp index chooses which stroke to pinch. None ends planning and starts the independent checks.',
        'next_move 只读识别结果、标定和本局记忆。挡路的字母会先放到临时位置。抓法编号对应要夹住的笔画。返回 None 时停止规划并开始独立验收。')],
    targets:[t('Solve the arm angles','求关节目标'),
      t('Analytic inverse kinematics converts pick and place coordinates into nine six-axis targets. The last axis controls the jaw gap. The table contains movement stages, target angles and dwell times.',
        '解析逆运动学把抓放位置转换成九组六轴角度，最后一轴控制爪距。每一行含动作阶段、关节目标角和保持时间。')],
    stage:[t('Time the move','分配运动时间'),
      t('The largest change in joint angle sets the duration. Each stage lasts at least 0.35 s, opening and closing at least 0.4 s. The controller issues fifty targets per second.',
        '角度变化最大的关节决定运动时长。每段至少 0.35 秒，开合夹爪至少 0.4 秒。每秒发出 50 组目标。')],
    command:[t('Set six joint targets','写入六轴指令'),
      t('s = u²(3 − 2u) eases into the motion and slows down at its end. Except when parking, the simulator adds a fixed offset to five arm axes and clips the targets to their limits. The fingers have yet to move at this stop.',
        's = u²(3 − 2u) 让动作平滑起步和减速。除停靠动作外，仿真对前五轴加固定偏差并限幅。此处刚写入目标，物理引擎还没推进。')],
    motion:[t('Advance the scene','推进机械臂与物体'),
      t('MuJoCo advances ten 2 ms steps at the new targets. Contact and friction determine whether a letter rises, slips or pushes a neighbor. This row shows measured joint angles after the step.',
        '新指令下推进十个 2 毫秒的物理步。接触和摩擦决定字母被提起、滑落或挤到邻居。这一行显示执行后的实际关节角。')],
    holdCommand:[t('Keep the target','持续施加目标'),
      t('After interpolation the same endpoint is commanded for the requested dwell time. This gives the jaw time to close and build contact force.',
        '插值结束后维持目标一段时间，让夹爪合拢并建立接触力。')],
    hold:[t('Let contacts respond','保持时继续仿真'),
      t('A constant command still allows the fingers and letters to move. A new image is taken only when the whole pick and place has finished and the arm has parked.',
        '固定目标期间手指和字母仍可能移动。要等整次抓放结束、机械臂回到后方才会再次拍照。')],
    lost:[t('A letter disappeared','丢失字母'),
      t('When the chosen letter is missing in either image the program cannot measure its displacement. It returns zero without updating the grasp history.',
        '前后两张图只要有一张没认出目标，程序就无法测量移动距离。此时返回零，不更新抓取记录。')],
    slip:[t('Try another stroke','换个笔画再抓'),
      t('A move over 25 mm that shifts the letter by less than 10 mm counts as a slip. So does travel below 5 mm here. The program rules out that grasp and cycles through height offsets of 0, +1.8, −1.5 and +3 mm after exhausting the choices.',
        '计划移动超过 25 毫米却移动不足 10 毫米，或这里的实测位移不足 5 毫米，就视为滑脱。程序暂时禁用该抓法。全部试完后，抓取高度依次偏移 0、+1.8、−1.5、+3 毫米。')],
    update:[t('Measure placement error','量放置偏差'),
      t('For a nearby final placement, subtract 65% of the observed position error and 55% of the angle error from the next target correction. Temporary placements skip that update. A successful move clears the failed grasps for this letter.',
        '最终落点接近目标时，下次对该字母补偿 65% 的位置误差和 55% 的角度误差。临时落点跳过补偿。搬运成功后清除该字母失败的抓法。')],
    rest:[t('Wait one second','静置一秒'),
      t('The arm stops issuing commands. The evaluator measures the change between two poses a second apart. Every letter must drift less than 1.5 mm and rotate less than 1.5°.',
        '不再发出新指令。评测器对比间隔一秒的两次位姿。每个字母的漂移量必须小于 1.5 毫米，转角小于 1.5°。')],
    verify:[t('Check both views','交叉验收'),
      t('Both the vision estimate and the simulator state must read J E P A in order, with each center within 15 mm and angle within 12°. The evaluator also checks that all four letters lie flat and stay still.',
        '视觉估计与仿真真值都要认定 J E P A 顺序正确，逐个中心误差不超过 15 毫米，角度误差不超过 12°。评测器还要求四个字母正面朝上并保持稳定。')],
    done:[t('Return this result','返回本局结果'),
      t('The result records every attempted move, the randomized settings and the independent checks. Only the evaluator reads true object poses. The policy never receives the verdict or the simulator coordinates.',
        '结果含全部搬运尝试、随机参数与独立验收结果。只有评测器读取物体真值，验收结果和真实坐标都不会回流到策略。')]
  };
  return order.map((name,i)=>[i+1,...tips[name],statements[name][0]]);
}

export function describe(e,t){
  const n=e.kind;
  if(n==='model')return `μ × ${f(e.friction,3)} · ${f(e.density)} kg/m³`;
  if(n==='start')return `${e.substeps} × 2 ms`;
  if(n==='exposure')return '#'+e.frame+' · '+e.size[1]+' × '+e.size[0];
  if(n==='colors')return e.counts.join(' / ')+' px';
  if(n==='fit')return e.letter+' · '+f(e.yaw)+'° · IoU '+f(e.overlap,3);
  if(n==='letters')return Object.keys(e.found).map(l=>l+' '+f(e.found[l].yaw)+'°').join(' · ');
  if(n==='plan')return e.plan?
    `${e.plan.label} #${e.plan.grasp_idx} → ${vec(e.plan.dst_pose.slice(0,2),1)} mm`:t('No further move','不再搬运');
  if(n==='targets')return `${e.targets.length} × 6 · z ${f(e.z)} mm`;
  if(n==='stage')return `${leg(e.stage,t)} · ${e.steps} × 20 ms`;
  if(e.ctrl)return vec(e.ctrl);
  if(e.stage)return vec(e.pose.q.slice(0,6));
  if(n==='lost')return e.letter+' · '+t('Missing','未识别');
  if(n==='slip'||n==='update')return `${e.letter} · ${f(e.shift)} / ${f(e.planned)} mm`;
  if(n==='rest')return `${e.hold} / 50`;
  if(n==='verify')return `${f(e.drift,3)} mm · ${f(e.driftYaw,3)}°`;
  if(n==='done')return verdict(e.result.pass,t)+' · '+e.result.moves+' '+t('moves','次搬运');
  return '—';
}
