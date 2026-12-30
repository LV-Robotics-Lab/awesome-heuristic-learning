import {prepare} from './source.js';
import {invoke} from '../calls.js';

function guideFor({task,revision,shift,layout},t){
  const letters=task==='jepa'||task==='push';
  const sense=letters?t('The head camera finds the letters. A wrist image can send an arm back for a new head view.',
    '俯视相机定位字母，腕部图像可以让手臂回退并重新俯视。'):t(
    'Only one head image is taken. The rest of the motion runs without new camera feedback.',
    '策略只拍摄一张俯视图，此后不再获取相机反馈。');
  const gain=shift==='unit'?t('This comparison forces the camera gains to one.','这组对照把相机增益固定为 1。'):
    t('The evaluator draws the red, green and blue gains from the trial seed.','评测程序根据本局种子生成红绿蓝三通道增益。');
  const held=shift==='unit'?t('This is a local comparison.','这是本地对照实验。'):revision==='w'?
    t('The intermediate program W has no published result on this held-out set.','作者没有公布中间版 W 在此留出集上的成绩。'):
    layout>100?t('The author ran only the final policy on starts 101 to 1,000.','作者仅用终版测试了第 101 至 1,000 个开局。'):
    t('Starts 1 to 100 have paired published logs.','第 1 至 100 个开局有作者公布的配对记录。');
  const policy=revision==='seed'?t('The original compares raw channel values against fixed thresholds.',
    '原版按固定阈值比较输入像素。'):revision==='w'?t('Round one divides each color channel by its peak and rescales it to 255.',
    '第一轮用各通道峰值归一化，再缩放至 255。'):t('The final policy normalizes each channel.'+(letters?' It remembers the last rejected letter so the same wrist warning cannot keep blocking a retry.':''),
    '终版按各通道峰值归一化。'+(letters?'它还记住上次被拒的字母，避免同样的腕部警告反复阻止重试。':''));
  const rule=letters?t('All four positions must be within 20 mm and all yaw errors below 20°.',
    '四个字母的位置误差均须小于 20 毫米，偏航误差均须小于 20°。'):task==='cube'?
    t('The cube must stay upright at 28–36 mm with the face within 0.11 radians of −90°. Both tools must withdraw.',
      '魔方须保持直立，高度在 28 到 36 毫米之间，目标面角度距 −90° 小于 0.11 弧度，双手离开。'):task==='airpods'?
    t('Check the earbud’s position in the left slot, its height and tilt, lid angle above 1.48 radians and both tools clear.',
      '检查耳机在左槽的位置、高度和倾角。盒盖角度须超过 1.48 弧度，双手须离开。'):
    t('Both pens must be upright with their lower ends inside the cup, 2–16 mm above the table. Both tools must withdraw.',
      '两支笔须直立，笔底在杯内，离桌面 2 到 16 毫米，双手须离开。');
  const rows=[
    ['target','cmd = next(stream)',t(
      'Resume the original Python generator. V projects the selected pixels back into the scene. The two numbers are the base angles in radians. Calls and Original identify the actual branch and any camera reads.',
      '继续执行原 Python 生成器。V 将筛选出的像素反投影到场景中。读数为两个基座角，单位为弧度。调用和原文显示实际分支及取图时刻。')+(task==='cube'?t(
      ' The cube solver uses a separate static model to compute tool kinematics.',' 魔方任务用独立的静态模型计算工具运动学。'):t(' M interpolates the arm targets.',' M 插值关节目标。'))],
    ['limit','delta = clip(target - start) / 5',t(
      'Clip the 16 targets to the actuator limits, then bound each change by ±0.22. Split it into five increments. The number is the largest absolute increment.',
      '将 16 个目标截到执行器范围，每次变化限于 ±0.22，再分成五份。读数是最大增量的绝对值。')],
    ['set','d.ctrl[:] = start + i * delta',t(
      'Set the next 10 ms control interval. On a push, the evaluator applies the force for the first interval only. The controller has no push signal.',
      '设置下一个 10 毫秒的控制量。扰动只作用于第一个子区间，控制器收不到推力信号。')],
    ['physics','mj.mj_step(m, d, nstep=4)',t(
      'Integrate four 2.5 ms steps with contacts. The arm pose comes from this updated MuJoCo state.',
      '执行四个 2.5 毫秒的接触仿真步。手臂姿态来自更新后的 MuJoCo 状态。')],
    ['poses','mj.mj_fwdPosition(m, d)',t(
      'Refresh poses after all twenty steps. These positions serve the simulation and scorer. The program only receives its task name and RGB.',
      '二十步后更新各物体位姿，供仿真和评测使用。策略只获取任务名和 RGB 图像。')],
    ...(task==='push'?[['shift','jump_mm = distance_from_start() * 1000',t(
      'After four more control intervals, measure the pushed letter’s horizontal displacement from its settled start. Require at least 1 mm.',
      '再过四个控制周期后，测量受推字母相对初始静止位置的平面位移，至少须达到 1 毫米。')]]:[]),
    ['judge','flags.append(reached(task, d))',rule+' '+t(
      'Hold the last command and keep the ten most recent checks.','保持最后一个指令，保留最近十次判定。')],
    ['result','passed = not error and sum(flags) == 10',t(
      'All ten final checks must pass. Invalid actions, timeouts, excessive speed and missing disturbances also count as failures.',
      '最后十次判定须全部通过。无效动作、超时、速度过大或未发生规定的扰动也算失败。')]
  ];
  return {lines:rows.map(r=>r[1]),indices:Object.fromEntries(rows.map(([k],i)=>[k,i])),
    guide:{title:t('What the camera tells the arms','双臂从相机看到了什么'),summary:[gain,policy,sense,held].join(t(' ','')),notes:rows.map(r=>r[2])}};
}

export async function load({mj,options,signal=new AbortController().signal,zh=false}){
  const t=(a,b)=>zh?b:a;
  const p=await prepare(mj,options,signal);
  const {model,data:d,file,source,raw,driver,dispose}=p;
  const {lines,guide,indices}=guideFor(options,t);
  const {task}=options;
  const letters=task==='push'||task==='jepa';
  const goals=Array.from('JEPA',(_,i)=>[(i-1.5)*.119,.08,.012]);
  const camera={eye:[0,-.198,1.26],target:[0,-.051,.072],up:[0,0,1],fit:1.3,fov:36};
  if(letters)camera.letterGoals=goals;
  const view=new mj.MjData(model);
  let s,initial,shown;
  function visible(){
    if(s.op!=='physics'&&s.op!=='set')return d;
    if(view.time!==d.time){
      view.qpos.set(d.qpos);
      view.time=d.time;
      mj.mj_fwdPosition(model,view);
    }
    return view;
  }
  function reset(layout=options.layout){
    initial=driver.reset(layout);
    view.time=-1;
    s={at:initial.at,focus:initial.push,step:0,active:false,jump:null,line:null,lines:[],masks:[],flags:[],
       result:null,part:0,op:'start',target:null};
    shown=0;
  }
  reset();

  function display(x){
    const segment=x.part+'/5';
    switch(x.op){
    case 'target':return 'L'+x.line+' · '+x.target[0].toFixed(3)+' / '+x.target[8].toFixed(3);
    case 'limit':return x.delta.toFixed(5);
    case 'set':return segment+' · '+(x.pulse?s.focus+' '+t('push','受推'):d.ctrl[0].toFixed(3)+' / '+d.ctrl[8].toFixed(3));
    case 'physics':return segment+' · '+d.time.toFixed(3)+' s';
    case 'poses':return x.hold?t('Hold ','保持 ')+x.hold:'#'+s.step;
    case 'shift':return s.focus+' · '+x.jump.toFixed(2)+' mm';
    case 'judge':return x.flags.join(' ');
    case 'result':return x.result.passed?t('Pass','通过'):x.result.error?.split(' ')[0]||t('Miss','未通过');
    default:throw Error('Unexpected Python breakpoint');
    }
  }
  function* tick(){
    s.lines=[];
    for(;;){
      const x=invoke('next',driver.next);
      s.op=x.op;s.lines.push(...x.lines);s.line=x.line??null;
      s.masks=x.masks;s.part=x.part??0;
      if(x.op==='target')s.target=x.target;
      if(x.op==='set'){
        // The Python assignment has already happened. Keep the JS view
        // current while paused before the corresponding physics step.
        d.ctrl.set(x.control);s.active=!!x.pulse;
        if(x.pulse)d.xfrc_applied.set(x.pulse.slice(1),6*x.pulse[0]);
      }
      if(x.op==='poses'&&!x.hold)s.step=x.k+1;
      if(x.op==='shift')s.jump=x.jump;
      if(x.op==='judge')s.flags=x.flags;
      if(x.op==='result')s.result=x.result;
      yield {line:indices[x.op],value:display(x)};
      if(x.op==='result')return true;
      if((x.op==='poses'&&!x.hold)||x.op==='judge')return false;
    }
  }
  const pos=name=>visible().xpos.subarray(3*driver.live.bodies[name],3*driver.live.bodies[name]+3);
  function readout(){
    const end=s.result,measured=visible();
    const status=end?[t('Result','结果'),end.passed?t('Pass','通过'):t('Miss','未通过')]:
      s.flags.length?[t('Final checks','最后判定'),s.flags.reduce((a,b)=>a+b,0)+' / 10']:
      [t('Decision','决策'),s.step];
    const shot=driver.shot();
    const reads=[t('RGB reads','取图次数'),shot?.serial??0];
    if(letters){
      let count=0;
      for(let i=0;i<4;i++){
        const c='JEPA'[i],p=pos(c),a=9*driver.live.bodies[c],g=goals[i];
        if(Math.hypot(p[0]-g[0],p[1]-g[1],p[2]-g[2])<.02&&
          Math.abs(Math.atan2(measured.xmat[a+3],measured.xmat[a]))<Math.PI/9)count++;
      }
      return [[t('Aligned','已对齐'),count+' / 4'],reads,status];
    }
    if(task==='cube')return [[t('Turn','转角'),(d.qpos[driver.live.joints.twist[0]]*180/Math.PI).toFixed(1)+'°'],reads,status];
    if(task==='airpods'){
      const a=pos('ear'),b=pos('case');
      return [[t('Slot gap','入槽偏差'),(1000*Math.hypot(a[0]-b[0]+.0155,a[1]-b[1])).toFixed(1)+' mm'],reads,status];
    }
    const raised=['pen','red'].filter(key=>measured.xmat[driver.live.bodies[key]*9+6]>.91).length;
    return [[t('Upright','已立起'),raised+' / 2'],reads,status];
  }
  function detail(){
    const shot=driver.shot();
    const fresh=shot&&shot.serial!==shown;
    if(fresh)shown=shot.serial;
    let delta;
    if(s.focus&&s.step>=s.at&&s.step<s.at+35){
      const i='JEPA'.indexOf(s.focus)*7,p=pos(s.focus);
      const x=initial.initial[i],y=initial.initial[i+1];
      delta=[x,y,p[0]-x,p[1]-y,s.step-s.at];
    }
    return {act:{delta},gain:{...s,file,seed:initial.seed,gains:initial.gains,
      shot:fresh?shot:undefined,reads:shot?.serial??0}};
  }
  return {model,data:d,file,source,raw,language:'Python',lines,guide,camera,tick,reset,readout,
    checkpoint:()=>s.at<0||s.step>=Math.max(0,s.at-8),dt:.05,detail,result:()=>s.result,dispose(){view.delete();dispose()}};
}
