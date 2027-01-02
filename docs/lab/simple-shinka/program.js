import {base,link} from './engine.js';

export function program(text,t){
  const src=text.split('\n'),lines=[],notes=[],offsets=new Map();
  const add=(id,meaning,code)=>{
    offsets.set(id,lines.length);
    lines.push(code??src[id-1].trim());
    notes.push((code?'':'policy.py · '+id+'\n')+meaning);
  };
  add(3,t('Gymnasium supplies 24 measurements, so the padding branch stays off.',
    '环境提供 24 项观测，无需补零。'));
  add(5,t('a is torso pitch in radians, b is angular speed divided by 25. c and d are horizontal and vertical speeds scaled by 0.12 and 0.08. The other 20 readings include leg and range sensors. This controller ignores them.',
    'a 是躯干俯仰角（弧度），b 是角速度除以 25，c 和 d 是水平和竖直速度分别乘 0.12 和 0.08。策略忽略其余 20 项关节、接触和测距读数。'));
  add(6,t('Combine pitch with forward speed. Products let one input change the effect of another. The tanh function keeps each feature between −1 and 1.',
    '组合俯仰角与水平速度。交叉项让一个输入改变另一个输入的作用。tanh 将每个特征限制在 −1 到 1 之间。'));
  add(7,t('Forward and vertical motion enter with opposite signs. This feature has a large positive weight at the first hip and a negative one at its knee.',
    '水平与竖直运动项的符号相反。它对第一侧髋关节的权重为正，对该侧膝关节的权重为负。'));
  add(8,t('Both torso pitch and pitch rate enter directly. Crossing each with other measurements changes the response as the walker tilts.',
    '俯仰角与角速度可直接作用，也可和其他变量相乘，让不同姿态下的响应发生变化。'));
  add(9,t('A downward speed increases the term with coefficient −8.9. This feature enters the two knee commands with a negative sign.',
    '下降速度使系数为 −8.9 的项增大。它在两个膝关节指令中都带负号。'));
  add(10,t('Hip 0 combines all four features and two products of raw measurements. Its output sign determines direction.',
    '髋 0 组合四个特征和两个原始观测的乘积项，输出符号决定转动方向。'));
  add(11,t('Knee 0 also receives vertical velocity directly. Its magnitude sets the fraction of the available motor torque.',
    '膝 0 还直接使用竖直速度，输出幅值决定电机能用的力矩比例。'));
  add(12,t('Hip 1 multiplies feature pairs, then adds two corrections from the original sensors.',
    '髋 1 计算两组特征乘积，再加上来自原始观测的两个修正项。'));
  add(13,t('Knee 1 alternates the signs of the same four features. Each leg therefore receives its own command.',
    '膝 1 交替加减同一组特征，两条腿的指令可以不同。'));
  add(14,t('Return the hip and knee commands for leg 0 and then leg 1. The simulated body is still at its original pose for this decision.',
    '依次返回腿 0 和腿 1 的髋、膝指令。本轮决策尚未推动身体。'));
  add('clip',t('The evaluator clips each command to the motor range. The four bars show the pending values.',
    '评测器逐项限幅。四个条形显示待执行指令。'),'a = [_clip(x) for x in action]');
  add('physics',t('Box2D updates the motors and advances 20 ms. Each torque limit is 80 N·m times the magnitude of the command. The finish line is at x = 88.67 m, roughly 84 m from the start.',
    'Box2D 更新电机并推进 20 毫秒。力矩上限为 80 N·m 乘指令幅值。终点在 x = 88.67 米处，距起点约 84 米。'),'env.step(a)');
  return {
    source:link,raw:text,language:'Python',lines,reference:base+'src/program_synth/loops/bipedal_fitness_loop.py#L713-L757',
    guide:{title:t('How far can four torso readings take a walker?','靠四个躯干读数能走多远？'),
      summary:t('The search favored distance, using distance per step to break ties. It allowed 6,000 steps. Pause at Gymnasium’s usual 1,600-step limit, then finish the run to see why forward travel and reward can disagree.',
        '搜索按距离排序，距离相同时再看平均每步位移，最多走 6,000 步。可先停在 Gymnasium 通常的 1,600 步时限，再跑到终点，比较前进距离和回报。'),notes},
    inactive:[],
    emit(key,value){
      const number=v=>v.toFixed(4);
      const display=Array.isArray(value)?'['+value.map(number).join(', ')+']':
        key===3?String(value):key==='physics'?number(value)+' m':number(value);
      return {line:offsets.get(key),value:display};
    }
  };
}
