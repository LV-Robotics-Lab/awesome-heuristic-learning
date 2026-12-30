import {invoke,nested} from '../calls.js';
// Default adaptive planner and the early rhythmic gait share identical resets,
// dynamics, rewards, camera and termination conditions. Only the policy changes.
import {starts} from './starts.js';
import {makePlanner,observe,step} from './mpc.js?v=paths';

const lines=[
  'obs = read_ant(d)',
  'base = rhythmic(obs, phase)',
  'best = rollout(obs, plan, horizon=10)',
  'for _ in range(95):',
  '    delta = perturb(best.plan, rng)',
  '    trial = rollout(obs, delta, horizon=10)',
  '    if trial.score > best.score: best = trial',
  'plan, phase = shift(best, obs, phase)',
  'u = clip(base + best.plan[0], -1, 1)',
  'obs, reward, done = env.step(u)'
];
const spec={
  repo:'Trinkle23897/learning-beyond-gradients',
  sha:'7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15',
  path:'mujoco/ant/heuristic_ant.py',
  digest:'8a6e200f91d9392e7f752469c3266673dabac1ea3ee7bb50636a2e2ce934514c',
  file:'ant-7cff1ca.py.txt'
};
function explain(t){
  return {
    title:t('Which step moves Ant farther?','怎样迈出下一步，才能走得更远？'),
    summary:t('The gait proposes eight motor commands. A second MuJoCo world tests corrections for the next half second. Only the first 50 ms reach the main world. Then Ant observes the result and plans again.',
      '步态程序先给出八个电机指令。另一个 MuJoCo 环境负责试走未来半秒。主场景只执行最前面的 50 毫秒，接着重新观测、重新规划。'),
    notes:[
      t('Height, orientation, joint angles and velocities give 27 numbers. The published settings give zero weight to foot contact in the gait. The reward still charges for contact.',
        '高度、姿态、关节角和速度共 27 个数。原配置没有用脚底接触力修正步态，计算奖励时仍会扣接触代价。'),
      t('The body’s speed changes the length of the stance phase. Heading and angular velocity adjust the leg targets. Here and below we show the first motor as an example.',
        '前进速度改变支撑期比例，身体朝向和角速度修正关节目标。这里以第一个电机为例显示数值。'),
      t('Try the previous plan with one step removed. At the first step its 10 × 8 corrections are all zero. Each candidate costs 50 MuJoCo steps.',
        '先试上一轮留下的计划。首次规划时，10 × 8 个修正值全为零。每个候选都要推进 50 个 MuJoCo 物理步。'),
      t('Keep the warm start and test 95 more plans. The next three lines run once per trial. A check mark means the new plan won.',
        '保留初始方案，再试 95 个新方案。每个方案都执行下面三行。对勾表示这次试走更新了最优方案。'),
      t('Perturb the best plan so far with NumPy seed 12, clip each correction to ±0.12016 and smooth adjacent steps in a 60/40 mix.',
        '用 NumPy 种子 12 依次扰动当前最优计划。每项限制在约 ±0.12016，再把相邻两步按 60% 和 40% 混合。'),
      t('Score speed, height and stability over ten decisions. Penalize excessive effort, tilted posture and large final joint speeds.',
        '试走十次决策，计算速度、高度和稳定性。电机用力过大、身体歪斜或最后的关节速度过高都会扣分。'),
      t('Keep only a strict improvement. Candidate 0 is the warm start. This score estimates the next half second. The return under the scene comes from actual motion.',
        '只有更高分的方案能替换原方案。0 号是初始方案。这里是未来半秒的估分，场景下方累计的是实际运动得到的奖励。'),
      t('Shift by one time step, multiply the remaining nine corrections by 0.50419 and append zeros. Forward speed determines the new phase.',
        '去掉第一步，剩余九步的修正值乘约 0.50419，末尾补零。前进速度决定下一拍的相位。'),
      t('Add only the first row of the winning correction to the eight commands. Each motor accepts a value from −1 to 1.',
        '只取最优修正表的第一行，加到八个电机指令上。每个电机的指令限制在 −1 到 1。'),
      t('Apply the eight commands for five physics steps. The run ends at 1,000 actions or when the torso leaves the 0.2 to 1 m height range.',
        '八个指令持续五个物理步。躯干高度超出 0.2 到 1 米的范围或执行满 1,000 次动作后结束。')
    ]
  };
}

export function runAnt({mj,model,data,zh,dt,options,early}){
  const t=(a,b)=>zh?b:a;
  const mpc=options?.scene!=='gait';
  const controller=mpc?makePlanner(mj,model,data.math):null;
  let count,total,world,winner,evaluated,observation,episode=1;
  function reset(i=episode){
    episode=Number.isInteger(i)&&i>=1&&i<=5?i:1;
    const start=starts[episode-1];
    data.reset();
    data.qpos.set(start.slice(0,15));data.qvel.set(start.slice(15));
    data.forward();
    controller?.reset();early?.reset();
    count=total=0;winner=evaluated=observation=null;world={vx:data.qvel[0]};
  }
  function* tick(){
    let action;
    if(mpc){
      const obs=observation=invoke('observe',()=>observe(data));
      winner=null;evaluated=0;
      yield {line:0,value:'z = '+obs[0].toFixed(4)+' m'};
      invoke('controller.begin',()=>controller.begin(obs));
      yield {line:1,value:'base[0] = '+controller.base[0].toFixed(4)};
      const initial=invoke('controller.warmStart',()=>controller.warmStart());
      winner=0;evaluated=1;
      yield {line:2,value:initial.toFixed(4)};
      for(let trial=1;trial<=95;trial++){
        yield {line:3,value:trial+' / 95'};
        const delta=invoke('controller.perturb',()=>controller.perturb());
        yield {line:4,value:'Δ[0, 0] = '+delta.toFixed(5)};
        const score=invoke('controller.evaluate',()=>controller.evaluate(trial));
        evaluated++;
        yield {line:5,value:'#'+trial+'  '+score.toFixed(4)};
        winner=invoke('controller.select',()=>controller.select(trial));
        yield {line:6,value:(winner===trial?'✓ ':'')+'#'+winner+'  '+controller.score[winner].toFixed(4)};
      }
      invoke('controller.shift',()=>controller.shift());
      yield {line:7,value:controller.phase.toFixed(4)+' rad'};
      action=invoke('controller.act',()=>controller.act());
      yield {line:8,value:'u[0] = '+action[0].toFixed(4)};
    } else action=yield* nested('early.run',early.run());
    world=invoke('step',()=>step(data,action));
    total+=world.reward;count++;evaluated=observation=null;
    yield {line:mpc?9:8,value:mpc?'r = '+world.reward.toFixed(4):data.time.toFixed(2)+' s'};
    return count>=1000||!world.healthy;
  }
  function readout(){
    // All candidates advance a scratch world. During a paused search show
    // its progress without moving the real Ant or counting simulated reward.
    const status=evaluated===null?[t('Speed','速度'),world.vx.toFixed(2)+' m/s']:
      [t('Tested / best','已评估 / 最优'),evaluated+'/96 · '+(winner===null?'—':'#'+winner)];
    return [[t('Step','步数'),count+' / 1000'],status,
      [t('Return','累计奖励'),total.toFixed(2)]];
  }
  reset();
  return {model,data,dt,tick,reset,readout,detail:()=>({ant:{episode,count,total,winner,evaluated,vx:world.vx,x:data.xpos[3],y:data.xpos[4],obs:observation??observe(data),u:data.ctrl.slice()}}),
    camera:{target:[0,0,.42],eye:[1.45,-3.4,2.05],follow:true},
    ...mpc?{lines,guide:explain(t),sourceSpec:spec,limitAdvance:true,
      source:'https://github.com/'+spec.repo+'/blob/'+spec.sha+'/'+spec.path+'#L345-L590'}
    :{lines:early.lines,guide:early.guide,raw:early.raw,source:early.source}};
}
