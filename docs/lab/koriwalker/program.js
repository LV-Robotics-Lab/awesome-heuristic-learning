const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const base='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+
  '1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/';
const gymSource='https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/box2d/bipedal_walker.py#L783-L851';
const cell=x=>x===null?'None':typeof x==='boolean'?(x?'True':'False'):
  Number.isInteger(x)?String(x):x.toFixed(4);
export const vector=a=>'['+Array.from(a,cell).join(', ')+']';

export function program(mode,text,t){
  const gym=mode==='gym',off=mode==='nofoot',lines=[],notes=[],index=new Map(),conditions=new Set();
  const src=text.split('\n');
  function add(key,line,note){
    index.set(key,lines.length);
    lines.push(line);notes.push(note);
  }
  function group(keys,en,zh){
    for(const key of keys){
      let code=src[key-1].slice(8).split('  #')[0].trimEnd();
      if(gym&&(key===26||key===38))code+=src[key].trim()+')';
      if(!gym&&key===82)code='else: '+code.trim();
      if(!gym&&key===36)code='('+src.slice(36,56).map(x=>x.trim()).join(' ')+') = self.p[:20]';
      if(code.trimStart().startsWith('if '))conditions.add(key);
      const ref=gym?'bipedal_walker.py · '+(key+782):'biped_policy.py · '+key;
      add(key,code,ref+'\n'+t(en,zh));
    }
  }
  const init=gym?'agent = BipedalWalkerHeuristics()':off?'agent = Step(p)':'agent = Step()';
  add('init',init,gym?t(
    'Create Gymnasium’s controller once per episode. It remembers the moving leg, phase and supporting knee target.',
    '每局创建一个 Gymnasium 控制器。它记住摆动腿、阶段与支撑膝目标。'):off?t(
    'Copy all 20 coefficients and set p[16] and p[17] to zero. The foot still senses contact. Only the speed and lean corrections to its landing target disappear.',
    '复制全部 20 个系数，将 p[16] 和 p[17] 清零。脚仍能感知触地，只去掉落脚目标中的速度与倾角修正。'):t(
    'Construct the published 20-parameter controller once per episode. Open Original to read every coefficient at full precision.',
    '每局创建一个使用 20 个参数的原版控制器。打开原文可查看所有系数的完整精度。'));
  add('s','s = env.state',t(
    'Gymnasium returns 24 float32 readings at 50 Hz. The first 14 describe the hull, the hip and knee of each leg and two contact flags. Both programs ignore the ten lidar ranges.',
    '环境每秒提供 50 次观测，每次 24 个单精度数。前 14 项表示躯干、双腿髋膝状态和两脚触地信号。两种程序都不用最后 10 项激光测距。'));
  if(gym){
    group([12,13],'Each leg has five readings. The moving leg starts at 4 or 9 and its contact flag is four slots later.',
      '每条腿有五项观测。摆动腿从 4 或 9 开始，往后四项是触地标志。');
    group(span(15,18),'Reset targets for this decision. A missing target leaves the corresponding feedback term at zero.',
      '本次决策重新设置目标。没有目标时，相应的反馈项为零。');
    group([20,21,22,23,24,25,26,29,30,31],
      'Lift the moving leg. Above speed 0.29 the supporting knee target increases twice as fast. Begin lowering once the supporting hip angle is below 0.10.',
      '抬起摆动腿。速度超过 0.29 时，支撑膝的目标角加速上调。支撑髋角小于 0.10 时开始落脚。');
    group(span(32,38),'Lower the moving foot until it touches the ground. Store its measured knee angle for push-off.',
      '放下摆动脚，直到它接触地面。记住实测膝角供蹬地使用。');
    group(span(41,47),'Push with the old support leg, then switch legs when its knee opens or the body moves fast enough.',
      '原支撑腿蹬地，膝关节伸展或身体前进够快时交换两腿。');
    group(span(49,56),'Use the measured joint angle and speed to compute a hip or knee correction whenever its target is truthy.',
      '目标为真时，用实测角度与角速度计算髋关节或膝关节修正。');
    group(span(58,61),'Correct both hips for body tilt and spin. Vertical velocity damps both knee commands.',
      '用躯干倾角与角速度修正两侧髋关节。用竖直速度抑制双膝振荡。');
    group([...span(63,67),69],'Order the commands by hip 0, knee 0, hip 1, knee 1. Halve and clip all four to the motor limits.',
      '按髋 0、膝 0、髋 1、膝 1 排列指令。各减半后限制到电机范围。');
  }else{
    group([36],off?'The two landing corrections foot and heel are zero. Every other parameter has its original value.':
      'The 20 inputs here are fixed parameters. Foot and heel are the two landing corrections tested by the nofoot variant.',
      off?'落脚修正系数 foot 和 heel 为零，其他参数保持原值。':'这里有 20 个固定参数。nofoot 对照组只改变落脚修正系数 foot 和 heel。');
    group([58,59],'Choose the active leg i and the other leg j. The controller can switch legs later in the same call.',
      '确定本步的活动腿 i 和另一条腿 j。本次调用中可能会交换两腿。');
    group(span(60,63),'Convert the first 14 observations to Python floats. T and U are the two measured foot contacts. u and v are normalized horizontal and vertical speeds.',
      '把前 14 个观测转成 Python 浮点数。T 和 U 表示两脚实测接触，u 和 v 是归一化水平、竖直速度。');
    group(span(64,69),'Swing the active leg forward and tuck the knee. The other hip passing the threshold can trigger planting immediately.',
      '活动腿前摆并屈膝。另一侧髋角低于阈值时，马上进入落脚阶段。');
    group(span(70,74),'Three separate if blocks can run in one decision. Adjust the landing angle for forward speed and lean. Contact starts push-off.',
      '同一次决策可以执行连续三个 if。前进速度与倾角修正落脚角度。接触地面后进入蹬地阶段。');
    group([...span(75,80),82],'Leg j pushes the body forward. A straightening knee or enough speed switches the active leg for the next decision.',
      '腿 j 蹬地推动身体。膝关节伸展或速度够快时，下一次决策换腿。');
    group(span(83,86),'Balance the body with tilt and angular rate. Add a correction for each hip’s target or extension.',
      '根据倾角和角速度保持平衡，再按目标角与伸展量修正两侧髋关节。');
    group(span(87,89),'Combine knee rate and vertical velocity with each knee’s target error.',
      '把膝角速度、竖直速度和各膝关节的目标误差结合起来。');
    group(span(90,96),'There are exactly 20 parameters. The optional six-parameter braking branch is skipped. Its settings are absent from the release.',
      '这里正好有 20 个参数。可选的六参数制动分支会跳过，发布版未给出那组参数。');
    group([97],'Round the four commands to float32 and clip them to [−1, 1] in hip and knee order for each leg.',
      '按两条腿各自的髋、膝顺序，把四项指令转为单精度，再限制在 [−1, 1]。');
  }
  add(0,'a = agent.step_heuristic(s)',t(
    'The Python call has returned. The four pending commands are visible before the physics step.',
    'Python 已返回。可以在推进物理引擎前看到四条待执行指令。'));
  add('physics','env.step(a)',t(
    'Sign sets each motor’s direction. Magnitude sets its torque limit up to 80 N·m. Box2D advances by 20 ms and measures contacts again. Finish means crossing x = 88.67 m. A fall or the 1,600-step limit also ends the run.',
    '符号决定电机方向，绝对值决定力矩上限，最大 80 N·m。Box2D 推进 20 毫秒并重新测量接触。越过 x = 88.67 米算到达终点，摔倒或达到 1,600 步也会结束。'));
  const title=gym?t('The built-in walker','环境自带的步行器'):off?t('Remove two landing corrections','去掉两项落脚修正'):t('Where should the next foot land?','下一步应该落在哪里？');
  const summary=t('On the same 80 terrains, Kori finished 77 times and the Gymnasium heuristic finished 6. Compare seed 1009515986 with and without the landing corrections. Returns include a cost for motor effort.',
    '在相同的 80 个地形上，Kori 走完全程 77 次，Gymnasium 自带策略走完 6 次。可用种子 1009515986 对比有无落脚修正的差异。得分包含电机消耗的代价。');
  const raw=gym?'import numpy as np\n\n'+text:off?text+
    '\n# Experiment setup for the nofoot comparison\np = PARAMS.copy()\np[16] = p[17] = 0\nagent = Step(p)\n':text;
  return {source:gym?gymSource:base+'biped_policy.py',raw,language:'Python',lines,
    guide:{title,summary,notes},reference:base+'USAGE.md',
    inactive:gym?[]:span(91,96).map(key=>index.get(key)),
    emit(key,value){
      if(!index.has(key))throw Error('Unexpected line '+key);
      let shown=Array.isArray(value)?vector(value):typeof value==='string'?value:cell(value);
      if(conditions.has(key)&&typeof value!=='boolean')shown+=' → '+(value?'True':'False');
      return {line:index.get(key),value:shown};
    }};
}
