import {start} from './run.js';
import {settings} from './trials.js';

export function outline({task,revision},t){
  const shifts=task==='jepa_perturbation',letters=task==='jepa'||shifts;
  const title={
    jepa:t('Can the wrists identify four letters?','腕部相机能认出四个字母吗？'),
    cube_turn:t('Hold the base and turn the top','夹住底座，转动顶层'),
    marker_insertion:t('Can both markers stand in the cup?','两支笔能立在杯子里吗？'),
    airpods_insertion:t('Find the empty slot and close the lid','找到空槽，放入耳机并合盖'),
    jepa_perturbation:t('What happens when a letter moves?','字母被移走后会怎样？')
  }[task];
  const policy=revision==='brian'?t(
    'Brian starts with 60 parked commands. The first head image determines the task. During letter handling, repeated images can delay motion or trigger another look.',
    'Brian 先发出 60 条停驻指令。第一次头部图像用来判断任务。处理字母时，重复拍摄的图像可以让程序等待或重新观察。'):
    t('JEPA RGB requests an image immediately. Color masks select the task and a wrist image refines the grasp. For letters, the program can revisit the whole scene up to three times.',
      'JEPA RGB 立即请求图像，凭颜色掩码判断任务，再用腕部图像调整抓取位置。拼字时最多观察全局三次。');
  const test=letters?t(
    'Each letter must have risen above 50 mm. Final errors must be under 5 mm and 5°, with all letters flat at table height.',
    '每个字母的高度都须超过 50 毫米。最后须平放在桌面，位置偏差小于 5 毫米，角度偏差小于 5°。'):
    task==='cube_turn'?t(
      'Require both grippers on opposite parts of the lifted cube near 90°, with its center above 70 mm. Finish within 5° of 90° and return the upright base within 10 mm of its starting point.',
      '接近 90° 时两爪须同时夹住上下两部分，方块中心须超过 70 毫米。结束时角度距 90° 小于 5°，底座须直立且距起点小于 10 毫米。'):
    task==='marker_insertion'?t(
      'Both markers must rise above 155 mm. Each must end upright within 26 mm of the cup center, at a height between 64 and 74 mm.',
      '两支笔都须升至 155 毫米以上。结束时须直立，距杯中心小于 26 毫米，高度在 64 到 74 毫米之间。'):
    t('Both earbuds must sit upright in their slots within 2.5 mm per axis and 1 mm in height. The loose bud must have risen above 60 mm and the lid must finish within 5° of closed.',
      '两只耳机须竖直入槽，各轴误差小于 2.5 毫米，高度偏差小于 1 毫米。待插入的耳机须升至 60 毫米以上，盒盖与闭合角度相差小于 5°。');
  const events=[
    ['request','camera = policy.send(reply)',t(
      'Resume the original generator. An integer requests the head, left wrist or right wrist camera. L marks the actual suspended line in the readable Python source.',
      '继续运行原程序的生成器。整数表示请求头部、左腕或右腕相机。L 标明 Python 源码实际暂停的行号。')],
    ['see','reply = scene.see(camera)',t(
      'Render 320 × 240 RGB from the live MuJoCo camera. Seeded light and sensor noise change each image. The inset shows exactly what the next Python call receives. No simulation time passes here.',
      '用当前 MuJoCo 相机渲染 320 × 240 的 RGB 图像。每帧光照和噪声由种子控制。小窗展示 Python 下一次收到的确切像素，此步不推进物理时间。')],
    ['action','target = policy.send(reply)',t(
      'A different return type from the same call gives 14 joint targets. L is the yielding line, followed by each arm’s first target in radians. Between image requests the movements use no new observations.',
      '同一调用也能返回 14 个关节目标。L 表示输出指令的行号，后面是双臂首个关节的弧度值。两次拍照之间没有新的观测输入。')],
    ['ctrl','d.ctrl[:] = target',t(
      'Write all actuator targets. These two values show gripper commands in millimeters. MuJoCo has yet to integrate the next 2 ms.',
      '写入所有执行器目标。这两个值是夹爪指令，单位为毫米。MuJoCo 还未积分下一个 2 毫秒。')],
    ...(shifts?[['carry','scene.move_hand()',t(
      'The benchmark moves a simulated human hand and the letter it holds. The numbers are the current hand path’s XY coordinates. Only camera images can reveal this disturbance to the controller.',
      '评测环境移动模拟人手和手中握着的字母。数值是手部路径的横纵坐标。控制程序只能从相机图像察觉扰动。')]]:[]),
    ['step','mj_step(m, d)',t('Advance the live physics by 2 ms. The pose on the left follows this state.',
      '实时推进物理仿真 2 毫秒。左侧姿态来自这一步的状态。')],
    ['sample','sample_heights_and_contacts()',t('Every ten physics steps, update peak heights in millimeters. ','每十步更新一次峰值高度，单位为毫米。')+test],
    ...(shifts?[['shift','scene.perturb()',t(
      'When a gripper approaches, the benchmark can move a letter. After placement, it can move the letter again. Both events depend on current poses and both are required.',
      '当夹爪接近时，评测环境可能移动字母。放下后可能再移一次。两个事件都依赖实时姿态，且必须都发生。')]]:[]),
    ['stop','except StopIteration: break',t('The program has returned. Its final control count is known. The outcome is still pending.',
      '程序已返回，最终指令数已知。此时尚未判定结果。')],
    ['score','result = scene.score()',test+t(' Both grippers must clear all props, the scene must settle, and MuJoCo must report no warnings.',
      '两只夹爪须远离物体，场景须静止，且 MuJoCo 无警告。')],
    ['timeout','except TimeoutError: fail()',t('Stop if the program asks for more than 100 frames or 30,000 controls.',
      '当程序请求超过 100 帧图像或 30000 条指令时停止。')]
  ];
  return {indices:Object.fromEntries(events.map(([key],i)=>[key,i])),
    lines:events.map(e=>e[1]),guide:{title,summary:policy+t(
      ' The trace follows generator yields and evaluator operations. Original shows the executed Python.',
      '执行轨迹对应生成器输出和评测器操作。原始代码页展示实际执行的 Python。'),notes:events.map(e=>e[2])}};
}
export async function load({mj,zh=false,id,options=settings(new URLSearchParams(),id),signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const run=await start(mj,options,signal,t),{sim,code,scene}=run;
  const {indices,lines,guide}=outline(options,t);
  // Only the spectator view hides booth walls, to allow orbiting the scene.
  const shapes=sim.visual.shapes.filter(o=>!o.name.startsWith('wall_'));
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:{shapes,meshes:sim.visual.meshes},
    camera:{eye:[.12,-.83,.92],target:[0,-.04,.145],fit:1.10,fov:41},dt:.002,
    source:code.source,raw:code.code,language:'Python',lines,guide,indices,
    *tick(){
      for(const {kind,value} of run.tick())yield {line:indices[kind],value};
      return scene.verdict!==null;
    },
    reset:run.reset,detail:run.detail,readout:run.readout,dispose:run.dispose,
    result:()=>scene.verdict
  };
}
