import {notes} from './guide.js';
export const baseName=path=>path.split('/').at(-1);
export function program(data,c,t){
  const {sites:s,policies,meta:m}=data,{rep:r}=c;
  const annotate=notes(m.key,r,t);
  const step=(k,title,detail)=>[s[k],title,detail,'bridge.py'];
  const explain=s=>[s.pos,...annotate(s)];
  return {file:baseName(m.programs[r]),size:m.sizes[r].toLocaleString('en')+' B',lines:[
    step('reset',t('Reset Gymnasium','初始化 Gymnasium'),
      t('The seed initializes PCG64. Gymnasium draws the initial state and runs MuJoCo forward once to obtain the first observation. Both rounds use the same seed.',
        '种子初始化 PCG64。Gymnasium 抽取初始状态，执行一次 MuJoCo 正向计算得到观测。两轮使用相同种子。')),
    step('init',t('Start both instances','建立两个策略实例'),
      t('The original act supplies all commands. A second instance, act*, stops inside each executed statement. Both keep their own state throughout this run.',
        '原作 act 发出所有指令。另一个实例 act* 在实际执行的语句处暂停。两者各自保留本局的内部状态。')),
    step('fill',t('Build the first observation','构造初始观测'),
      t('The project’s observation class copies the Gym vector and the extra fields it needs. Open Values for the numeric arrays.',
        '项目的观测类复制 Gym 向量和所需的其他字段。打开“数值”查看完整数组。')),
    step('sense',t('Read input','读取输入'),
      t('Keep this observation for the action and for scoring the transition. The scene remains fixed while the controller computes.',
        '保留当前观测，供策略计算动作和稍后评分使用。计算控制指令时，场景保持静止。')),
    ...policies[r].map(explain),
    step('act',t('Verify the command','核对控制指令'),
      t('The source act method runs on the same input. A difference in output, shape or dtype stops the simulation before any action reaches the motors.',
        '原始 act 方法读取同一输入。两份输出的数值、形状或类型若有差异，程序会在驱动电机前停止。')),
    step('step',t('Advance MuJoCo','推进物理仿真'),
      t('Apply the original output for '+m.skip+' physics steps of '+(m.tick*1000)+' ms each. Gym computes its own reward and termination flag. This is where the visible pose changes.',
        '使用原始输出推进 '+m.skip+' 个物理步，每步 '+(m.tick*1000)+' 毫秒。Gym 同时计算奖励与终止标记，左侧姿态在这里变化。')),
    step('next',t('Measure the new state','读取新状态'),
      t('Build the next PromptPO input from the resulting state. No future action or trajectory is supplied.',
        '从动作执行后的状态构造下一次输入。仿真不读后续动作或轨迹。')),
    step('reward',t('Score this step','计算本步奖励'),
      t('Run the project’s scoring code on the previous input, the submitted command and the new observation. Compare its output to the Gym reward.',
        '使用上一步观测、已发送的指令和新观测，运行项目的评分代码，逐项核对 Gym 给出的奖励。')),
    step('total',t('Accumulate and test','累计并判定结束'),
      t('Update both returns. The episode ends when the task terminates or the Gym time limit of '+m.cap+' actions is reached. A time limit alone does not establish success.',
        '累计两种奖励。任务主动终止或达到 Gym 的 '+m.cap+' 步上限都会结束一局。走完规定步数不等于任务成功。'))
  ]};
}

export function names(t){
  return {
    reach:t('Reacher','机械臂触点'),swim:t('Swimmer','游泳机器人'),
    hopper:t('Hopper','单腿跳'),ant:t('Ant','四足机器人'),
    cheetah:'HalfCheetah',double:t('Double pendulum','双倒立摆')
  };
}

export function hint(key,t){
  return ({
    reach:t('Round 1 pulls the fingertip toward the orange target. Round 5 checks two elbow bends and selects the nearer joint configuration. Keep the seed to compare them.',
      '第一轮把指尖拉向橙色目标。第五轮比较两种弯肘方向，选择关节位移较小的姿态。固定种子可比较两种控制。'),
    swim:t('Both rounds track a travelling wave. Compare the frequency and gains in Values, then watch the position change. Small rounding differences can change which round leads.',
      '两轮都跟踪行波。打开“数值”比较频率和增益，再看前进位置的变化。微小舍入差异有时会让两轮胜负互换。'),
    hopper:t('The controller uses height to switch between extending and retracting the leg. Round 5 also corrects for forward speed. Inspect the branch taken in Calls.',
      '程序根据高度决定伸腿还是收腿。第五轮还根据前进速度纠偏。在“调用”中查看实际进入的分支。'),
    ant:t('The two gaits time the hips and ankles differently. Even from the same reset, the winner can differ from the native run. The cause remains unresolved.',
      '两轮的髋和踝动作时序不同。即使开局相同，得分较高的一轮也可能与原生结果不同，原因尚未查明。'),
    cheetah:t('Round 1 drives six motors from a clock. Round 5 adds joint feedback and can score less. Contact trajectories and returns can diverge from native Python.',
      '第一轮按时钟驱动六个电机。第五轮加入关节反馈，回报可能反而更低。接触轨迹和得分可能偏离原生 Python。'),
    double:t('Watch the tip height. Gym ends the episode when it reaches 1 m or lower. Both published policies can fail well before the time limit.',
      '观察摆尖高度。降到 1 米或以下时，Gym 会结束本局。两套发布策略都有可能很快失败。')
  })[key];
}

export function sources(info,t){
  const {files,meta:m}=info;
  const out={};
  for(const [key,label] of [[1,'PromptPO 1'],[5,'PromptPO 5'],['observation',t('Observation','观测')],['reward',t('Reward','奖励')]]){
    const name=baseName(m.programs[key]);
    out[name]={...files[name],title:label+' · '+name};
  }
  for(const name of [m.gym,m.xml,'mujoco_env.py','bridge.py'])out[name]=files[name];
  if(m.arm)out['phase.py']=files['phase.py'];
  return out;
}

export function short(x,n=6){
  if(Array.isArray(x))return '['+x.slice(0,n).map(v=>short(v,4)).join(', ')+(x.length>n?' … '+x.length:'')+']';
  if(typeof x==='number')return Number.isInteger(x)?String(x):String(+x.toPrecision(5));
  if(x&&typeof x==='object')return Object.keys(x).join(', ')||'∅';
  return String(x);
}
