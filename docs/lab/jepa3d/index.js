import {surfaces} from './stage.js';
import {controller,source} from './controller.js';

function vocabulary(t,perturb){
  const guide=[
    ['fk','M.act  ·  E = forward(q)',t('Estimate both wrist locations from the previous 14 targets. The program keeps its own q. Measured joint positions stay inside MuJoCo.',
      '把上次发出的 14 个目标值换算成两只手的位置。程序里的 q 来自自己的历史指令，实测关节角留在仿真器中。')],
    ['table','det(o.overhead)',t('Crop 16 rows from the 320 × 240 overhead RGB image. Four color masks find candidates. OpenCV fits a rotated rectangle, samples an 18 × 18 patch and ranks four rotations against a 4 × 4 letter template. This runs on odd cycles or when both arms are idle.',
      '俯视 RGB 图为 320 × 240。去掉顶部 16 行后，用四组颜色阈值找积木，再用 OpenCV 拟合旋转矩形、提取 18 × 18 图块，和 4 × 4 字形模板比较四个朝向。奇数周期或双臂空闲时才做这一步。')],
    ['remember','T[c] = v',t('Remember this image estimate in millimetres and degrees. Ignore pieces that are being carried or may be hidden by either arm.',
      '记下图像估算的位置和朝向。正在搬运或可能被手臂遮住的积木不会更新。此处用毫米和度显示。')],
    ['wrist','wd = abs(wrist − previous).mean()',t('Read a fresh 64 × 64 wrist image per arm. The mean change across RGB channels is a motion cue. The first image uses the program’s sentinel 99.',
      '每只手读取一张新的 64 × 64 腕部图。相邻图像 RGB 差的绝对值均值反映运动。首帧沿用程序的初值 99。')],
    ['angles','pl → pq(a, p, d, yaw, …)',t('Test gripper orientations at pickup and delivery. Nearby blocks can rule out an approach. A recursive retry is visible in Calls.',
      '试算抓取和放下所需的腕角。邻近积木可能挡住某种抓取方向。若递归重试，调用关系会记录下来。')],
    ['reserve','K[a] = [c, p, …]',t('Reserve one letter for this arm. The priority is J, A, E, P. The other arm’s task, the reach limits and the rail decide whether to use the centre as a temporary stop.',
      '给这只手分配字母，优先顺序是 J、A、E、P。另一只手的任务、可达距离和目标槽的占用情况决定是否先放到中间。')],
    ['queue','G(p, z, Q, jaw, cycles)',t('Store a motion segment in S for this arm. The numbers give the destination, height, jaw target and number of control cycles.',
      '为当前手臂把一段运动存进 S。读数依次为平面终点、高度、夹爪目标和控制周期数。')],
    ['settle','sd = (sd + 1) × (wd < 1.3)',t('At a segment boundary, count consecutive quiet wrist images. The policy also limits how long each phase can wait.',
      '运动段结束后，统计腕部图像连续稳定了几帧。不同阶段还各有等待上限。')],
    ['empty','central color fraction < 0.2',t('During lift or transfer, weak color in the wrist centre suggests an empty gripper. The task is marked for cancellation.',
      '提起或平移时，腕部图中心彩色像素太少，说明可能抓空了。程序标记这次任务需要取消。')],
    ['match','det(wrist, c, ep, ea, scale)',t('Look for this one letter in the central 44 columns. Convert its offset to a table location with the estimated wrist pose and height.',
      '只在腕部图中间的 44 列寻找指定字母，结合估计的手腕位置、朝向和高度，把像素偏差换算成桌面坐标。')],
    ['refine','T[c] = z  ·  replan',t('A shift greater than 2.5 mm can trigger one extra alignment. The refined estimate becomes the next grasp target.',
      '如果新位置与先前相差超过 2.5 毫米，可以多做一次对准。之后用修正的位置抓取。')],
    ['lost','ab = 1',t('The wrist check failed or no valid grasp was found. The controller will drop this task and search again.',
      '腕部图复核没通过，或找不到可行抓法。程序将取消本次分工并重新找积木。')],
    ['phase','t[5:9] = next phase, …',t('Advance this arm’s state machine. The two arms can be in different phases during the same cycle.',
      '推进当前手臂的动作阶段。两只手在同一周期可以处于不同阶段。')],
    ['release','T[c] = (d, 0)',t('After retreat, the controller records an expected landing location. A later overhead observation can correct it.',
      '撤回后，程序记下预期落点。下一次俯视观测可以修正这个估计。')],
    ['clear','K[a] = S[a] = 0',t('Clear the reservation and motion queue. A cancelled attempt also removes the outdated observation.',
      '清除任务和运动队列。若本次取消，还会丢弃过时的观测。')],
    ['ik','u²(3 − 2u) → ik(…)',t('Smooth the current segment fraction and solve inverse kinematics for one arm. The readings show progress, the base angle and the jaw target.',
      '用平滑曲线插值，再解单臂逆运动学。显示段内进度、基座角和夹爪目标。')],
    ['command','s.q = array(R)  ·  return s.q',t('Return both groups of six joint angles and one gripper target. The RGB-only policy ends here. The remaining operations belong to the environment.',
      '返回两组控制目标，每组含六个关节角和一个夹爪值。视觉策略到此结束，后续操作由环境执行。')],
    ['ctrl','env.step  ·  ctrl[:] = clip(ctrl)',t('Limit the command to the actual actuator ranges before physics advances. The two jaw targets below are in millimetres.',
      '积分前按真实执行器的范围限制指令。这里用毫米显示两只夹爪的目标。')],
    ...(perturb?[
      ['disturb','env._maybe_trigger_perturb()',t('The benchmark first checks for a placed block, then for an unheld loose piece. The seeded draw selects an unobstructed destination. One intervention lasts 24 cycles.',
        '评测先找已经入槽的积木，再找未被夹住的散块。按原种子的随机序列选择空闲落点，每次扰动持续 24 个周期。')],
      ['force','env._apply_perturb_force()',t('The first force this cycle is shown. The environment updates the spring, damping and torque before every 2 ms substep. Only the resulting images can alert the program.',
        '这里显示本周期的第一次施力。每个 2 毫秒子步之前，环境重新计算弹簧力、阻尼和转矩。控制器只能从后续图像中发现变化。')]
    ]:[]),
    ['solve','mj_step(model, data) × 16',t('Integrate the two physical grippers and four 35 g blocks through 16 steps of 2 ms each. The spectator follows the simulation independently of the cameras.',
      'MuJoCo 对两只夹爪和四块 35 克的积木做 16 次积分，每次 2 毫秒。旁观视角可独立旋转，不影响相机。')],
    ['grade','env.check_success()',t('The judge matches each letter to one slot. It checks XY ≤ 15 mm, height error ≤ 4.5 mm, upright component ≥ 0.966, speed ≤ 60 mm/s and yaw error ≤ 0.24 rad. Both grippers must clear the rail, with no stray block or active disturbance.',
      '评测器为每个字母匹配唯一槽位。平面偏差 ≤ 15 毫米，高度偏差 ≤ 4.5 毫米，竖直分量 ≥ 0.966，速度 ≤ 60 毫米/秒，旋转误差 ≤ 0.24 弧度。还要通过夹爪避让检查，槽区不能有多余积木，且扰动已经结束。')],
    ['rgb','_build_obs() → three RGB images',t('Render the overhead view and both wrists from MuJoCo poses. This browser uses a CPU rasterizer. Sampling and shadows can change a decision and the final score.',
      '根据 MuJoCo 相机位姿重绘俯视图和两张腕部图。浏览器使用 CPU 光栅化，采样和阴影的差异可能改变决策和终局结果。')]
  ];
  return {lines:guide.map(a=>a[1]),ids:Object.fromEntries(guide.map(([k],i)=>[k,i])),
    guide:{notes:guide.map(a=>a[2]),
      title:t('How the two arms spell JEPA','双臂如何拼出 JEPA'),
      summary:t('The 4,489-byte program uses three cameras and remembers its own commands. Step through a cycle to see what the wrists correct. Only the judge sees the true block poses.',
        '4,489 字节的程序看三台相机，记住自己发出的指令。单步执行可以观察腕部图如何修正抓点。策略看不到积木的真实位姿。')}};
}
const mm=x=>Math.round(x*1000);
const pair=(a,b)=>mm(a)+', '+mm(b)+' mm';
const deg=a=>Math.round(a*180/Math.PI)+'°';
const slots=ok=>[...'JEPA'].map((c,i)=>ok[i]?c:'·').join(' ');
const phases=[
  ['Align','对准'],['Lower','下降'],['Close','夹紧'],['Lift','提起'],['Carry','平移'],
  ['Place','放下'],['Open','松开'],['Retreat','撤回'],['Done','完成']
];
function reading(t,kind,p){
  const [a,b,c,d,e,f,g,h]=p,arm=a===0?t('L','左'):t('R','右');
  switch(kind){
    case 'fk':return 'Z · '+pair(a,b);
    case 'table':case 'match':return (a<0?'':arm+' · ')+(b.map(([n,x,y,z])=>n+' '+deg(z)).join('  ')||'∅');
    case 'remember':return a+' · '+pair(b,c)+' · '+deg(d);
    case 'wrist':return arm+' · '+(c===1?t('first','首帧'):b.toFixed(2));
    case 'angles':return arm+' · '+(b==null?'∅':deg(b)+' / '+deg(c));
    case 'reserve':return arm+' · '+b+' → '+pair(e,f);
    case 'queue':return arm+' · '+pair(b,c)+' · '+pair(d,f)+' × '+g;
    case 'settle':return arm+' · '+b+' · '+e+' / '+d;
    case 'empty':case 'lost':return arm+' · '+b;
    case 'refine':return arm+' · '+b+' · '+pair(c,d)+(f?' ↺':' ↓');
    case 'phase':return arm+' · '+b+' · '+t(...phases[c]);
    case 'release':return arm+' · '+b+' → '+pair(c,d);
    case 'clear':return arm+' · '+b+' · '+(c===2?t('done','完成'):t('retry','重试'));
    case 'ik':return arm+' · '+Math.round(b*100)+'% · '+deg(c)+' · '+(1000*p[8]).toFixed(1)+' mm';
    case 'command':return '2 × 7 · '+deg(a)+' / '+deg(h);
    case 'ctrl':return '#'+a+' · '+pair(p[7],p[14]);
    case 'disturb':return (a==='knock'?t('Knock ','拨动 '):t('Drag ','拖动 '))+b+' · '+(25-c)+'/24';
    case 'force':return a+' · '+[b,c,d].map(x=>x.toFixed(2)).join(', ')+' N';
    case 'solve':return '16 × 2 ms · '+(a*.032).toFixed(3)+' s';
    case 'grade':return slots(b)+(c?' ✓':'');
    case 'rgb':return '#'+a+' · 320×240 + 2×64²';
    default:throw Error(kind);
  }
}

export async function load({mj,zh=false,options={},signal=new AbortController().signal,validate=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const seed=Number(options.seed??70101);
  return bind(await controller(mj,signal),seed,t,validate);
}

// Evaluation can keep one Python runtime while rebuilding each physical scene.
export function bind(code,seed,t,validate=false){
  const {sim}=code;
  const {guide,lines,ids}=vocabulary(t,seed>=70100);
  let visits,at,focus,checked,ok,arms,pressure,events,count,cmd;
  function reset(){
    code.reset(seed,validate);
    visits=[];focus=null;at=checked=0;ok=[false,false,false,false];
    arms=['',''];pressure=null;events=[];count=0;cmd=null;
  }
  reset();
  function* tick(){
    if(count>=750||result)return true;
    visits=[];
    for(;;){
      const row=code.next();
      if(typeof row==='boolean'){
        count++;
        if(row)result={seed,count,ok:success,slots:ok.slice(),events:events.slice()};
        return row;
      }
      const {kind,no,span,p,lines}=row;
      visits.push(...lines);
      focus=no<=49?{line:no,span}:null;
      if(kind==='reserve')arms[p[0]]=p[1];
      if(kind==='clear')arms[p[0]]='';
      if(kind==='command')cmd=p;
      if(kind==='ctrl')pressure=null;
      if(kind==='disturb'){
        pressure=p[1]+' · '+(25-p[2])+'/24';
        if(p[2]===24)events.push([count+1,p[0],p[1]]);
      }
      if(kind==='grade')[checked,ok,success]=p;
      if(kind==='rgb')at=p[0];
      yield {line:ids[kind],value:reading(t,kind,p)};
    }
  }
  let success=false,result=null;
  function readout(){
    const active=arms.map(c=>c||'–').join(' / ');
    const done=!!result;
    return [[t('Cycle','周期'),checked+' / 750'],[t('Slots','槽位'),slots(ok)],
      done?[t('Result','本局结果'),result.ok?t('Pass','通过'):t('Miss','未通过')]:
      [t('L / R','左 / 右'),active]];
  }
  return {model:sim.model,data:sim.data,dt:.032,
    camera:{tiles:surfaces(sim.model),eye:[.165,-.965,.86],target:[0,.046,.126],fov:40.5,fit:1.24},
    raw:code.raw,language:'Python',source,lines,guide,tick,readout,
    time:()=>Math.max(0,sim.data.time-.060).toFixed(3)+' s',
    detail:()=>({color3d:{at,pixels:sim.frame(),visits,focus,pressure,cmd}}),
    // The worker advances from reset by stepping the controller and solver.
    // Pause only after the first forced integration has produced new pixels.
    checkpoint:()=>events.length===1&&events[0][0]===at&&!!pressure,
    reset(){result=null;success=false;reset()},
    result:()=>result,renderExtras:sim.renderExtras,dispose:code.dispose};
}
