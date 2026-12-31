import {assets,compile,world} from './world.js';
import {controller,bind} from './controller.js';
import {invoke,nested} from '../calls.js';

const criteria={
  jepa:['Each letter center must be within 20 mm and its yaw within 20° of the target. Count all four on each of the final ten decisions.',
        '最后十次决策时，四个字母各自的位置误差都须小于 20 毫米，偏航误差都须小于 20°。'],
  cube:['Turn the face to −90° within 0.11 radians. Keep the base at 28–36 mm with a tilt under about 14.1° (cosine above 0.97) and withdraw both tools.',
        '目标面转至 −90°，误差须小于 0.11 弧度。底座高度保持在 28 到 36 毫米之间，倾角小于约 14.1°（余弦大于 0.97），双手离开。'],
  pen:['Stand both markers in the cup. Each tip must be within 29 mm of the center and 2–16 mm above the table. Check tilt and withdraw both tools.',
       '两支笔都须竖立在杯中，笔底距杯中心小于 29 毫米，离桌 2 到 16 毫米。还要检查倾斜角和夹爪距离。'],
  airpods:['Seat the earbud in the left slot within 12 mm, check its height and tilt, close the lid past 1.48 radians and withdraw both tools.',
           '耳机放入左槽，平面偏差小于 12 毫米。检查高度、倾角，盒盖合过 1.48 弧度，两个夹爪离开。']
};

function trace(options,t){
  const {condition,task}=options;
  const gerald=options.policy==='gerald';
  const replay=condition==='replay',push=['push','replay','mild','strong'].includes(condition);
  const spec=[
    ['read',replay?'obs = read_poses(clean)':'obs = read_poses(d)',t(
      'The original play() holds references to MuJoCo positions and rotation matrices. Refresh these views in place. The program has direct simulator access, including tool poses. It does not infer them from images.',
      '原版 play() 保留了 MuJoCo 位置和旋转矩阵的引用。原地更新这些数组。程序直接读取仿真状态和工具位姿，无需从图像估计。')],
    ['command','action = next(policy)',gerald?t(
      'Resume play() in pose_src.py. ik computes a joint configuration for one tool. move interpolates the targets. The call tree records the functions entered or resumed in this decision. L marks the suspended line. The two angles are the left and right base targets.',
      '继续执行 pose_src.py 的 play()。ik 求解单臂关节角，move 插值生成目标。调用树记录本次决策中实际进入或恢复的函数。L 标记暂停行，两个角度为左右基座目标。'):t(
      'Resume the original Python generator. I solves inverse kinematics, f interpolates joint targets and K reads yaw. Calls lists only functions actually entered this tick. L is the last visited source line. The two angles are the left and right base targets.',
      '继续执行原 Python 生成器。I 求逆运动学，f 在关节目标间插值，K 读取偏航角。调用面板仅列出本周期实际进入的函数。L 是原始代码最后访问的行号，两个角度为左右基座目标。')],
    ...(replay?[
      ['clean','advance(clean, action)',t(
        'A second simulation runs without external forces. It supplies the exact same 16 commands to the visible arms at every step. The visible arms cannot report a displaced J to that policy.',
        '另一个无扰动仿真每步都把相同的 16 个目标发给可见的双臂。可见场景中 J 的位移不会反馈给那套策略。')]
    ]:[]),
    ['limit','du = rate_limit(action, d.ctrl) / 5',t(
      'Clamp each target to the actuator range. Limit the change to ±0.22 per decision and divide it into five increments. The value shown is the largest absolute increment.',
      '先按执行器范围截断目标，再将每次指令变化限制在 ±0.22 以内，分成五份。读数是最大绝对增量。')],
    ['set','d.ctrl[:] = start + i * du',t('Every 10 ms, update all 16 targets. The first number gives the subinterval and the next two are base angles in radians.',
      '每 10 毫秒更新 16 个目标。首个数字是子区间，后两项为左右基座目标角，单位为弧度。')],
    ...(push?[['force','apply_force(d, load[k, j])',t('Apply the supplied force and torque at each 2.5 ms step. The trace samples one force magnitude per group of four. The controller receives no push alert.',
      '每个 2.5 毫秒的物理步单独施加指定力和力矩。每四步显示一次力的大小。策略不会收到扰动通知。')]]:[]),
    ['step','mj_step(m, d, nstep=4)',t('Simulate four contact steps. Each 50 ms decision contains five such blocks. The viewer follows the new joint and object coordinates.',
      '推进四个接触物理步。一次 50 毫秒的决策包含五组，左侧模型按当前关节和物体坐标更新。')],
    ['refresh','mj_fwdPosition(m, d)',t('Refresh object and site poses after all twenty steps. The counter shows completed decisions in this episode.',
      '完成二十个物理步后，刷新物体和工具位姿。计数显示本局完成的决策数。')],
    ['check','last_ten.append(reached(d, goal))',t(...criteria[task])],
    ['result','passed = stable and all(last_ten)',t('Require ten consecutive final successes and finite positions. A speed above 50 also fails the run.',
      '最后十次判定须全部通过，位置数值须有限。速度峰值超过 50 也判为失败。')]
  ];
  const summary=gerald?t(
    'Gerald’s pose policy reads the task and simulator poses directly. It sends 16 actuator targets every 50 ms. Switch to Shuai with the same start and ACT condition to compare their responses.',
    'Gerald 的位姿策略直接读取任务名和仿真位姿，每 50 毫秒发送 16 个执行器目标。开局和 ACT 条件不变时，可切到 Shuai 比较双臂反应。'):replay?t(
    'The visible J is pushed twice. The policy reads only a separate undisturbed twin, so it follows the clean commands.',
    '画面里的 J 被推两次。策略只读另一个无扰动仿真的位姿，因此仍沿原路径走，错过重新抓取的机会。'):
    t('One Python controller sends 16 actuator targets to two PiPER arms at 20 Hz. It checks poses at specific points in the motion and uses inverse kinematics to plan the next reach.',
      '同一个 Python 控制器每秒 20 次向两台 PiPER 发出 16 个执行器目标。它在动作的特定位置复查位姿，并用逆运动学规划接近路径。');
  return {lines:spec.map(row=>row[1]),indices:Object.fromEntries(spec.map(([key],i)=>[key,i])),
          guide:{title:t('Two arms, 20 decisions per second','两台手臂，每秒决策 20 次'),summary,notes:spec.map(row=>row[2])}};
}
export async function load({mj,zh=false,options,signal=new AbortController().signal}){
  const t=(a,b)=>zh?b:a;
  const {condition,task}=options;
  if(options.policy==='gerald'&&!['clean','mild','strong'].includes(condition))
    throw Error('Gerald requires an original 11M-ACT test');
  const [files,code]=await Promise.all([assets(options,signal),controller(signal,options.policy)]);
  const m=compile(mj,files);
  if(m.opt.timestep!==.0025||m.nu!==16||mj.mj_versionString()!=='4.2.0')throw Error('Expected 400 Hz 11M-ACT');
  const visible=world(mj,m,files,options),{data:d,state,kicks}=visible;
  const clean=condition==='replay'?world(mj,m,files,{...options,condition:'control'}):null;
  const driver=bind(mj,clean||visible,code,task);
  const {lines,guide,indices}=trace(options,t);
  const event=(key,value)=>({line:indices[key],value});
  let lastLines=[],line=null;
  function reset(){visible.reset();clean?.reset();driver.reset();lastLines=[];line=null}
  reset();
  function* tick(){
    const obs=invoke('read poses',driver.read);
    const xyz=Array.from(obs.subarray(16,19),x=>(1000*x).toFixed(1)).join(', ');
    yield event('read',(task==='jepa'?'J':task==='airpods'?'case':task)+' · ['+xyz+'] mm');
    const [action,path,at]=invoke('next',driver.command);
    lastLines=path;line=at;
    yield event('command','L'+(line??path.at(-1))+' · '+action[0].toFixed(3)+' / '+action[8].toFixed(3));
    if(clean){
      for(const _ of nested('undisturbed arm pair',clean.advance(action))){}
      yield event('clean',t('Clean step ','无扰动步 ')+clean.state.tick);
    }
    for(const [op,value] of nested('sim.step',visible.advance(action)))yield event(op,value);
    return state.done;
  }
  function readout(){
    const {result,final10,tick}=state;
    const v=visible.metric();
    const status=result?[t('Result','结果'),result.ok?t('Pass','通过'):t('Miss','未通过')]:
      tick>visible.horizon-10?[t('Final checks','末尾判定'),final10+' / 10']:
      [t('Decision','决策'),tick+' / '+visible.horizon];
    const mm=x=>x.toFixed(1)+' mm',deg=x=>x.toFixed(1)+'°';
    if(task==='jepa')return [[t('Aligned','已对齐'),v.aligned+' / 4'],[t('J error','J 偏差'),mm(v.first)],status];
    if(task==='pen')return [[t('Upright','已放好'),v.count+' / 2'],[t('Clear','已松开'),v.clear?'✓':'–'],status];
    if(task==='cube'){
      // A correct twist can still fail if the push tips the entire cube over.
      const cos=d.xmat[9*visible.bodies.cube+8];
      const tilt=Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
      const metric=result&&['clean','mild','strong'].includes(condition)
        ?[t('Base tilt','底座倾角'),deg(tilt)]:[t('Goal','目标'),'−90°'];
      return [[t('Turn','转角'),deg(v.degrees)],metric,status];
    }
    return [[t('Ear gap','耳机偏差'),mm(v.mm)],[t('Lid','盒盖'),deg(v.lid)],status];
  }
  const camera={eye:[0,-.192,.805],target:[0,-.035,.045],up:[0,0,1],fit:1.04,fov:41};
  if(task==='jepa')camera.letterGoals=files.rows[options.layout-1].target;
  function motion(){
    if(task!=='jepa'||!state.origin||state.tick-state.lastPush>=33)return;
    const [x,y]=state.origin,pos=3*visible.bodies[visible.focus];
    return [x,y,d.xpos[pos]-x,d.xpos[pos+1]-y,state.tick-state.lastPush];
  }
  return {dt:.05,model:m,data:d,tick,reset,readout,source:code.source,raw:code.raw,language:'Python',lines,guide,camera,
    checkpoint:()=>!kicks.length||state.tick>=Math.max(0,kicks[0]-8),
    result:()=>state.result,
    detail:()=>({act:{delta:motion(),line,lines:lastLines,kick:kicks[0],condition,focus:visible.focus,
      active:state.active,at:state.tick,count:state.pulses,mm:state.pushes.at(-1)}}),
    dispose(){driver.dispose();clean?.dispose();visible.dispose();code.destroy();m.delete()}
  };
}
