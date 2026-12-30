import {start} from './run.js';
import {settings} from './trials.js';

function guideFor(options,t){
  const {task}=options;
  const letters=['plain','push','late'].includes(task),pushed=task==='push'||task==='late';
  const title={
    plain:t('Four letters under a moving camera','移动相机下的四个字母'),
    push:t('A shove during approach','夹爪接近时受到推力'),
    late:t('A later shove','更晚的扰动'),
    cube:t('Find the right face, then turn','找准目标面再旋转'),
    marker:t('Two pens, two cups','两支笔，两只杯子'),
    buds:t('Seat both earbuds and close the lid','放入两只耳机并合盖')
  }[task];
  const criterion=letters?t(
    'All letters must reach 42 mm, finish within 5 mm horizontally, 2 mm in height and 5° of the target, and satisfy those tolerances throughout the final 16 cycles.',
    '每个字母都须升至 42 毫米，最后 16 个周期内平面误差不超过 5 毫米，高度误差不超过 2 毫米，角度误差不超过 5°。'):
    task==='cube'?t(
      'With the cube center at least 80 mm high, all four pads must hold the correct parts for at least 600 ms. Check a turn of 85° to 95°, limited tilt and the final resting pose.',
      '方块中心高度至少 80 毫米时，四块指垫须同时夹住正确部件至少 600 毫秒。检查 85° 到 95° 的转动、倾斜和最终姿态。'):
    task==='marker'?t(
      'While held, both markers must reach 140 mm and pass the verticality check. At rest, each tip orientation must be within 12° of vertical, its center within 17 mm of its cup and its height within 3 mm of 74 mm.',
      '两支笔都须在夹持时升至 140 毫米并通过竖直度检查。最终偏角不超过 12°，平面误差不超过 17 毫米，高度与 74 毫米相差不超过 3 毫米。'):
    t('Both earbuds must lift above 55 mm, settle within their slots and stay within the pose limits. The gripper must push the lid after insertion and leave it within 3° of closed.',
      '两只耳机都须抬升到 55 毫米以上，并落入槽内、满足最终位姿要求。夹爪须在入槽后推动盒盖，最后与闭合角度相差小于 3°。');
  const lines=[
    ['need','read = ctrl.need()',t(
      'At 50 Hz, check whether either arm’s generator requests an image. The program receives no task label, pose or force signal.',
      '每秒检查 50 次，确认任一手臂的生成器是否请求图像。程序拿不到任务标签、位姿或外力信号。')],
    ['view','frame = cam.view(d)',t(
      'The original eye.py updates a moving camera with seeded key positions. Render the current scene at 1280 × 840. The values give image number, azimuth and elevation. Select the inset to enlarge that exact input.',
      '原始 eye.py 根据种子生成的位置更新移动相机，并从当前状态渲染 1280 × 840 的图像。数值依次为图像序号、方位角和俯仰角。点击小窗可放大这一帧输入。')],
    ['command','rows = ctrl.command(frame)',t(
      'When a frame arrives, OpenCV fits the table edges, solves the camera pose and rectifies the image. Two generators plan each arm. This call returns five rows of sixteen joint targets. L marks the last line visited in brain.py.',
      '收到图像时，OpenCV 拟合桌面边缘、求相机位姿并矫正图像。两路生成器分别规划双臂。每次返回五行，每行十六个关节目标。L 表示 brain.py 最近执行的行号。')],
    ['bounds','valid = in_range(rows)',t(
      'Compare all 80 values with joint limits. An out-of-range batch counts against the final result. Commands remain unchanged.',
      '对照关节限位检查 80 个数。越界批次计入最终评分，发送的指令保持原值。')],
    ...(pushed?[
      ['push','load[:2] = force',t('Apply the benchmark’s seeded horizontal force at the scheduled 4 ms substep. The two values are X and Y forces in newtons.',
        '按评测种子在指定的 4 毫秒子步施加水平力，读数为横纵方向的牛顿值。')],
      ['release','load[:2] = 0',t('Remove the force after 35 substeps, or 140 ms. The letter continues under its velocity, contacts and friction.',
        '35 个子步即 140 毫秒后撤力。字母根据速度、接触和摩擦继续运动。')]
    ]:[]),
    ['ctrl','d.ctrl[:] = row',t('Write this row to the actuators. The trace shows the row within the group of five and the two base joint targets in radians.',
      '写入当前行的执行器指令。读数依次为五行中的行号和双臂基座关节目标弧度值。')],
    ['step','mj_step(model, d)',t('Integrate one 4 ms physics substep. The displayed joint and object positions now reflect this step.',
      '积分一个 4 毫秒物理子步。左侧关节和物体位置随此步更新。')],
    letters?['letter','sample_letters()',t('Measure the four peak heights at the end of each control cycle. ','每个控制周期结束时更新四个字母的高度峰值。')+criterion]:
      ['contact','score.step(d, tick)',t('Check contacts after every 4 ms. ','每 4 毫秒检查一次接触。')+criterion],
    ['result','result = finish()',criterion+(pushed?t(' The push must displace a letter at least 35 mm.','推力须使字母移动至少 35 毫米。'):'')+
      t(' The independent judge also checks release, stability, collisions, joint bounds and simulator warnings.',
        '独立评测器还检查释放、稳定性、碰撞、关节限位和仿真警告。')]
  ];
  const summary=t('The program recalibrates from the tabletop on every requested image. Between observations the two arms continue their queued moves. Calls shows the Python functions and OpenCV operations behind each step.',
    '每次请求图像时，程序都用桌面重新标定。两次观察之间，双臂执行已经规划的动作。调用关系页展示每一步实际调用的 Python 函数和 OpenCV 操作。');
  return {guide:{title,summary,notes:lines.map(x=>x[2])},lines:lines.map(x=>x[1]),
    indices:Object.fromEntries(lines.map(([k],i)=>[k,i]))};
}
export async function load({mj,zh=false,options=settings(new URLSearchParams()),signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const run=await start(mj,options,signal,t),{sim,code}=run;
  const {guide,lines,indices}=guideFor(options,t);
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:sim.visual,
    camera:{eye:[.09,-.87,.94],target:[0,.014,.145],fit:1.08,fov:40},dt:.020,
    raw:code.brain+'\n\n# eye.py\n'+code.eye,language:'Python',source:code.source,
    lines,guide,indices,
    *tick(){
      for(const {kind,value} of run.tick())yield {line:indices[kind],value};
      return run.score.result!==null;
    },
    reset:run.reset,detail:run.detail,readout:run.readout,dispose:run.dispose,
    result:()=>run.score.result
  };
}
