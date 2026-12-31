// Generator yields follow actual operations in the rollout. CPython observes
// entries and visits in the source controller during one synchronous step.
import {createRun,unpack} from './run.js';
import {motionLines,motionSource,explainMotion} from './guide.js';
const source='https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/cloud_grasp/policy.py#L733-L777';
const lines=[
  'points = world_object(local, R, pos)',
  'q = d.qpos[addr]',
  'u = control.step(t, points, env, q)',
  'lift = pos[2] - z0',
  'held = lift >= .10 and hand_contact()',
  'count = consecutive(count, lift, held)',
  'd.ctrl[:] = u           # t < 480',
  'mj_step(m, d, nstep=4)',
  'mj_forward(m, d)',
  'success = best >= 121   # t == 480'
];
function describe(zh){
  const t=(en,cn)=>zh?cn:en;
  return {
    title:t('When does the hand change its grip?','灵巧手何时调整抓法？'),
    summary:t('The arm plans once from the mug and table surfaces. At tick 222 the controller checks whether closing the hand pushed the mug away. Try both placements and inspect the gain on line 3. One line here is one operation in the simulation loop.',
      '机械臂根据杯子和桌面的点云规划路径。第 222 拍，控制器检查手指合拢时是否推走了杯子。切换两个位置，对照第 3 行的抓握增益。这里每一行对应仿真循环的一次操作。'),
    notes:[
      t('The simulator transforms 8,192 sample points with the mug’s current pose. The samples include hidden surfaces. The table contributes 32,768 fixed points.',
        '仿真器用杯子当前位姿变换 8,192 个表面采样点，包括遮挡面。桌面提供 32,768 个固定点。'),
      t('Read seven arm angles and twelve finger angles in radians, in actuator order.',
        '按执行器顺序读取七个机械臂和十二个手指关节的角度，单位为弧度。'),
      t('The original Python controller plans at tick 0 and checks drift at the start of closure and 23 ticks later. Gain blends a pinch and a wrap. Open Calls to see which functions ran.',
        '原始 Python 控制器在第 0 拍规划，开始闭合和 23 拍后检查漂移。增益决定捏取与包握的混合比例。“调用”显示实际执行的函数。'),
      t('The evaluator measures the rise of the mug from its height after two seconds of settling.',
        '仿真先静置两秒，评测器以静置后的初始位置计算杯子的举升高度。'),
      t('At 100 mm of lift or higher, look for a normal contact force above 0.00001 N between hand and mug. The controller receives neither contact force nor object pose.',
        '举升达到 100 mm 后，检查手与杯子之间是否有超过 0.00001 N 的法向接触力。策略输入不含接触力和物体位姿。'),
      t('A low or unsupported mug resets the count. Keep the longest streak. At 120 Hz, 121 consecutive samples span one second.',
        '举升太低或失去接触都会清零，保留最长连续记录。120 Hz 下连续 121 个采样点覆盖完整一秒。'),
      t('Write 19 targets in radians. At tick 480 the evaluator takes one last measurement and applies no further command.',
        '向 19 个关节写入目标角，单位为弧度。第 480 拍只做最后一次评测。'),
      t('Four MuJoCo steps at 480 Hz fill one 120 Hz control interval.',
        'MuJoCo 以 480 Hz 推进四步，完成一次 120 Hz 控制间隔。'),
      t('Refresh body poses and contacts before constructing the next observation.',
        '更新刚体姿态和接触，再构造下一拍观测。'),
      t('The longest streak decides the outcome. These are two mug placements from the MuJoCo development simulator. The paper’s ten-task Isaac Sim benchmark has a separate protocol.',
        '用最长连续记录判定结果。这里用的是 MuJoCo 开发仿真器中的两个杯子位置。论文的十项 Isaac Sim 基准另有评测协议。')
    ]
  };
}

async function visuals(readBytes){
  const [text,bytes]=await Promise.all([readBytes('visual.json'),readBytes('visual.bin').then(unpack)]);
  const shapes=JSON.parse(new TextDecoder().decode(text));
  let offset=0;
  for(const shape of shapes){
    shape.v=new Float32Array(bytes.slice(offset,offset+12*shape.vertices).buffer);
    offset+=12*shape.vertices;
    shape.f=new Uint16Array(bytes.slice(offset,offset+6*shape.faces).buffer);
    offset+=6*shape.faces;
  }
  if(bytes.byteLength!==offset)throw Error('Visual model length');
  return shapes;
}

export async function load({zh=false,signal,io,seed,options}={}){
  const kind=['belt','bowl'].includes(options?.graspScene)?options.graspScene:null;
  const readBytes=io?.readBytes??(async name=>{
    const res=await fetch(new URL(name,import.meta.url),{signal});
    if(!res.ok)throw Error(name+' · HTTP '+res.status);
    return new Uint8Array(await res.arrayBuffer());
  });
  const [run,shapes]=await Promise.all([createRun({readBytes,io,seed,zh,kind}),visuals(readBytes)]);
  const {mj,meta}=run;
  const t=(en,cn)=>zh?cn:en;
  function readout(){
    // Immediately after mj_step, xpos still refers to a solver substep.
    // The free joint translation agrees with the pose drawn by the worker.
    const joint=run.model.body_jntadr[meta.target],offset=run.model.jnt_qposadr[joint];
    const mm=1000*(run.data.qpos[offset+2]-run.z0);
    const status=run.verdict===null?t('Best','最长连续'):run.verdict?t('Pass','通过'):t('Miss','未通过');
    return [[t('Lift','举升'),mm.toFixed(1)+' mm'],[status,run.best+' / '+meta.threshold_samples]];
  }
  const visual={shapes,target:meta.target,palm:meta.first,local:run.local,environment:run.environment,decks:run.decks,kind,zh};
  return {
    mj,get model(){return run.model},get data(){return run.data},
    dt:1/meta.rate,lines:kind?motionLines:lines,raw:run.original,
    guide:kind?explainMotion(kind,t):describe(zh),source:kind?motionSource:source,
    language:kind?'Python · candidate4':'Python · shared',visual,
    camera:{scene:'agendex'},tick:run.tick,reset:run.reset,readout,
    time:()=>Math.max(0,run.data.time-(kind?0:2)).toFixed(3)+' s',
    // Each stop comes from the interpreter while executing the live controller.
    checkpoint:()=>kind?!!run.control?.stop:run.control?.lines.includes(763),
    detail:()=>({grasp:{index:run.index,t:run.cloudTick,cloudPose:run.cloudPose,count:run.frame?.count??0,best:run.best,control:run.control,...run.motion}}),
    get frame(){return run.frame},get scan(){return run.scan},cloud:run.cloud,result:run.result,dispose:run.dispose
  };
}
