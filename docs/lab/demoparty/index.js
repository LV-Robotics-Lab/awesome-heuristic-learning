import {start} from './run.js';
import {source} from './simulation.js';
import {settings} from './trials.js';

function guideFor(task,t){
  const title={
    jepa:t('Line up four letters','排好四个字母'),
    cube:t('Turn the cube with both arms','双臂转动方块'),
    marker:t('Add a marker to the cup','把笔放入笔筒'),
    airpods:t('Seat the earbud and close the lid','放入耳机并合上盒盖')
  }[task];
  const rule={
    jepa:t('Each letter must lift in a two-pad grasp and finish flat, within 10 mm in the plane, 3 mm in height and 0.12 rad of the desired heading.',
      '每个字母都须被两片指垫夹起，放平后平面误差小于 10 毫米，高度误差小于 3 毫米，角度误差小于 0.12 弧度。'),
    cube:t('Check the lift and opposing grasps during the turn. The cube must rest upright on the table with the slice within 0.09 rad of a quarter turn.',
      '检查抬升和转动时双臂的相向夹持。方块须直立在桌上，转角与四分之一圈相差小于 0.09 弧度。'),
    marker:t('Check that the lifted marker stands in the cup and that both original pens are still inside. The judge tests their feet and intersections with the cup rim.',
      '检查夹起的笔是否立在筒内，以及原有两支笔是否仍在筒内。判定器会检查笔底和笔身与杯口平面的交点。'),
    airpods:t('Check the lift, the earbud’s pose in the case, contact with the lid and a final opening angle below 0.105 rad.',
      '检查抬升、耳机在盒内的位姿和指垫与盖子的接触。最后开盖角须小于 0.105 弧度。')
  }[task];
  const lines=[
    ['need','need = policy.wants_rgb(tick)',t(
      'The controller starts with the task name. Every 20 ms, it decides whether to request an image. Tick numbers start at zero after 100 ms of settling.',
      '控制器初始化时收到任务名，每 20 毫秒决定是否需要图像。场景先稳定 100 毫秒，再从第 0 周期开始计时。')],
    ['capture','if need: rgb = camera.render()',t(
      'The overhead camera draws the current physical scene at 1280 × 960. The inset holds the most recent request and its timestamp. The 3D viewer has its own camera.',
      '顶置相机根据当前物理状态渲染 1280 × 960 的图像。小窗保留最近一次请求的画面和时间戳。三维视角相互独立。')],
    ['joints','joints = data.qpos[READ].copy()',t(
      'Read six rotary encoders and one sliding finger for each arm. The two readings show finger positions in millimetres.',
      '每个机械臂读取六个旋转关节和一个滑动指的位置。读数是两臂的滑动指位置，单位为毫米。')],
    ['command','cmd = policy(obs, tick)',t(
      'The original Python controller receives read-only joints and either a fresh image or None. OpenCV estimates objects on requested frames. Between frames the generators use joint feedback. L is the last executed policy.py line.',
      '原始 Python 控制器接收只读关节值和本次图像，没有请求时图像为 None。OpenCV 估计物体位置，生成器在图像间隔中使用关节反馈。L 表示 policy.py 本次执行的最后一行。')],
    ['ctrl','data.ctrl[:] = cmd[DRIVE]',t(
      'Map 14 finite targets to 16 actuators. Each pair of fingers shares one target. The values show both base angles in radians.',
      '将 14 个有限目标值分配给 16 个执行器。每对夹指共用一个目标。读数为两臂基座目标角，单位为弧度。')],
    ['step','mj_step(model, data, nstep=10)',t(
      'Advance ten 2 ms physics steps with contact and friction. The spectator pose now reflects the new state.',
      '在接触和摩擦作用下进行十次 2 毫秒的物理积分。三维视图随之更新。')],
    ['judge','judge.update(data)',t(
      'Only the judge reads contact pairs and object poses. The counters show objects lifted and consecutive qualifying time. ',
      '只有判定器读取接触对和物体位姿。数值为已抬起的物体数量和连续满足条件的时间。')+rule],
    ['stop','if retries >= 3 or ready: break',t(
      'Stop at three retries, when both checks agree, or at the step limit. The limit is ',
      '重试达到三次、控制器与判定器都确认完成，或达到步数上限时停止。上限为 ')+(task==='jepa'?5400:2600)+t(' cycles.',' 个周期。')],
    ['result','ok = judge.passed and solved',t(
      'Require 20 successive stable, released samples in the target pose and the controller’s solved phase. The judge can revoke a pass if the scene moves.',
      '物体须松开且连续 20 次在目标位姿保持稳定，同时控制器进入完成阶段。场景被扰动时，判定器可以撤销通过状态。')]
  ];
  const summary=t(
    'Read the live Python calls for each control cycle. Only requested images reach the controller. The judge checks the physical outcome independently.',
    '查看每个控制周期实际发生的 Python 调用。只有请求的图像会送入控制器。判定器独立检查物理结果。');
  return {guide:{title,summary,notes:lines.map(x=>x[2])},lines:lines.map(x=>x[1]),
    indices:Object.fromEntries(lines.map(([key],i)=>[key,i]))};
}

export async function load({options=settings(new URLSearchParams()),zh=false,
  signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const run=await start(options,signal,t),{sim,code}=run;
  const {guide,lines,indices}=guideFor(options.task,t);
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:sim.visual,
    camera:{eye:[-.835,0,1.355],target:[-.05,0,.076],fit:1.05,fov:42},dt:.020,
    raw:code.policy+'\n\n# judge.py\n'+code.judge,source:source+'policy.py',language:'Python',
    lines,guide,indices,
    *tick(){
      for(const {kind,value} of run.tick())yield {line:indices[kind],value};
      return run.result!==null;
    },
    reset:run.reset,detail:run.detail,readout:run.readout,time:run.time,dispose:run.dispose,
    result:()=>run.result,audit:()=>run.audit
  };
}
