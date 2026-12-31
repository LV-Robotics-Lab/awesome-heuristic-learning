import {brief,link as classicLink} from '../classic-golf/details.js';
import {pin} from '../classic-golf/runtime.js';
export const policy='tantansir.py';
export const board='https://github.com/tantansir/policy-golf/blob/'+pin+'/results/board.json';
export function link(file){
  if(file===policy)return 'https://github.com/tantansir/policy-golf/blob/'+pin+'/entries/inverted-pendulum/'+policy;
  if(file==='mujoco.py'||file==='bridge.py')
    return 'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/ip-golf/'+file;
  return classicLink(file);
}
export const badge=file=>file.includes('/wrappers/')?'TimeLimit':file===policy?'play':
  file.includes('inverted_pendulum_v5')?'InvertedPendulum':file.split('/').at(-1);
export const values=v=>v.map(n=>brief(n,6)).join(' · ');
export const short=(v,n=6)=>v==null?'—':(v>0?'+':'')+brief(v,n);
export function describe({op,state},t){
  const {key:k,data:v}=op;
  const angle=()=>brief(state.pose[1],7)+' rad';
  switch(k){
    case 'reset':return [t('Reset','重置'),values(v),t(
      'Gymnasium draws two positions and two speeds from the seed. Each starts between −0.01 and +0.01.',
      'Gymnasium 根据种子为两个位置和两个速度分别采样。初值均在 −0.01 到 +0.01 之间。')];
    case 'setup':return [t('Start','开局'),t('Seed ','种子 ')+v+' · 1,000 × 40 ms',t(
      'The first observation comes from the physical state. Use Call to inspect one operation or Step for one full decision.',
      '首个观测来自当前物理状态。点「调用」逐个查看操作，点「单步」推进一个完整决策。')];
    case 'read':return [t('Read o','读取 o'),values(v),t(
      'The policy receives cart position, hinge angle, cart velocity and angular velocity in that order.',
      '按顺序读入小车位置、铰链摆角、小车速度、摆杆角速度。')];
    case 'gains':return [t('Weights','系数'),'o @ ['+v.join(', ')+']',t(
      'Python has reached the matrix product. Position has zero weight, so drifting along the rail is allowed.',
      'Python 已执行到点积运算。小车位置的系数是零，控制器允许小车沿轨道缓慢移动。')];
    case 'raw':return ['play(o)',String(v),t(
      'NumPy returns one float64. The side bars show the four signed contributions to this single dot product.',
      'NumPy 返回一个双精度值。侧栏的四根柱子分解同一次点积中的各项贡献。')];
    case 'action':return [t('Cast & clip','转换与裁剪'),'float32  '+String(v),t(
      'The evaluator creates a one-element float32 vector and clips it to [−3, 3]. The original output remains visible.',
      '评测器转成单元素 float32 数组，再限制到 [−3, 3]。左侧保留转换前的值。')];
    case 'manual':return [t('Trial','手动试验'),short(v[0])+' → '+short(v[1]),t(
      'Only this command has been changed, in the trial world. Subsequent commands come from the policy. Step to apply it.',
      '在独立试验里只改这一次指令。之后仍由原程序控制。点「单步」施加这次指令。')];
    case 'motor':return [t('Motor','电机'),'ctrl[0] = '+String(v),t(
      'The control input has reached MuJoCo. It stays fixed for two integrations. Force appears after the first tick.',
      '控制量已写入 MuJoCo，接下来的两次积分保持不变。第一次积分后才显示推力。')];
    case 'tick1':
    case 'tick2':return ['RK4 · '+(k==='tick1'?'1/2':'2/2'),v[4].toFixed(2)+' s · θ '+angle(),k==='tick1'?t(
      'First 20 ms. The XML motor gear is 100. Multiply measured actuator force by 100 to get the force along the rail.',
      '完成前 20 毫秒。模型中电机传动比为 100，执行器的实测力乘以 100 得到沿轨道的推力。'):t(
      'The same action has now driven both physical ticks. Gymnasium next reads the four state variables.',
      '同一指令已驱动两个物理步。接下来由 Gymnasium 读取四个状态量。')];
    case 'sensor':return [t('Sensor','观测'),values(v),t(
      'Position and velocity are concatenated into a new observation. The program will receive it on its next call.',
      '把新位置与新速度拼成下一次调用所需的观测。')];
    case 'health':return [t('Balance','平衡'),angle()+' · r = '+v[0],v[1]?t(
      'The hinge has crossed ±0.2 rad. This last step earns zero. Passing still depends on the total return.',
      '铰链角度已经越过 ±0.2 弧度。这一步得零分，是否达标还要看总回报。'):t(
      'All four readings are finite and the hinge angle is within ±0.2 rad. This step earns one point.',
      '四个读数均有限，摆角仍在 ±0.2 弧度以内，本步得 1 分。')];
    case 'limit':return [t('Clock','时限'),v[0]+' / '+v[1],v[2]?t(
      'TimeLimit has reached 1,000 decisions and truncates the episode.','TimeLimit 已计满 1,000 次决策，按时限结束。'):t(
      'TimeLimit counts environment steps, each with two MuJoCo ticks.','TimeLimit 按环境步计数，每个环境步对应两个 MuJoCo 物理步。')];
    case 'reward':return [t('Return','回报'),t('Step ','第 ')+v[0]+t(' · total ',' 步 · 累计 ')+v[1],
      state.term||state.trunc?t('The episode has stopped. The evaluator now checks the return.','本局结束，接下来评测器核对累计回报。'):
      t('This step is complete. The next policy call reads the new state.','本步完成，下次调用将读取新状态。')];
    case 'judge':return [t('Verdict','判定'),state.ret+(v?' ≥ 950':' < 950'),v?
      t('The total return meets the board threshold. The intervention trial never changes the official run.',
        '总回报达到榜单门槛。试验中的手动指令不会改变正式运行。'):
      t('The total return is below 950. Return to the original to continue from the preserved state.',
        '总回报不足 950。可退出试验，从保留的正式运行继续。')];
    default:throw Error('Unknown trace event '+k);
  }
}
export function guide(t){
  return [
    [t('What keeps the pole upright?','怎样把摆杆扶正？'),t(
      'The cart moves under a leaning pole. The program computes 3θ + v + ω. It triples the hinge angle θ, then adds cart speed v and angular speed ω with their signs. The term for position x is zero. The cart can drift while the pole stays balanced.',
      '小车向摆杆倾倒的方向移动，托住支点。程序把摆角 θ 乘以 3，再加上带方向的小车速度 v 和角速度 ω。位置 x 的系数为 0，所以摆杆平衡时小车仍可能缓慢漂移。')],
    [t('How to read the instruments','怎样读图'),t(
      'The drawing uses the original capsule dimensions. The dial reads milliradians. Dashed rays mark the ±0.2 rad limit. The graph shows up to 200 measured 20 ms ticks. Its range expands from ±0.02 to ±0.22 rad after a large push. The coloured bars explain one dot product and share a scale within each column of readings.',
      '侧视图使用模型的胶囊体尺寸。表盘用毫弧度，虚线标出 ±0.2 弧度边界。下图显示最近至多 200 个 20 毫秒物理步，角度刻度会从 ±0.02 扩到 ±0.22 弧度。右侧将一次点积分解成四项，同一列的色条共用刻度。')],
    [t('One observation every 40 ms','每 40 毫秒读一次'),t(
      'The original 25 bytes return a scalar. common.py casts it to float32 and clips it to [−3, 3]. The slide motor has gear 100. Each command drives two RK4 integrations. The observation comes directly from the simulation.',
      '25 字节原程序返回一个标量。common.py 转为 float32 并裁剪至 [−3, 3]。直线电机的传动比为 100，同一指令驱动两次 RK4 积分。传感器观测直接来自仿真。')],
    [t('Step through the calls','逐步查看调用'),t(
      'Step completes one decision. Call shows one recorded operation of the current run. The evaluator pauses after the policy, casting, the environment update and scoring. Nested operations within each segment retain their own values and time. Use the slider to inspect computed steps or Go to calculate a later step.',
      '「单步」完成一次决策，「调用」查看当前实跑的一个操作。评测器在策略返回、指令转换、环境更新和判分后暂停。各段内部的调用保留各自的值和时间。滑块只回看已计算的步骤，「前往」可以继续算到指定步。')],
    [t('Push once','只推一下'),t(
      'Try seed 851028023. After Reset, select −3 and run. A second MuJoCo world starts with that one changed command. The original controller takes over on the next step. Return restores your untouched run.',
      '选种子 851028023，重置后点 −3 再运行。另一个 MuJoCo 实例只在第一步换用这条指令，下一步就交还原控制器。点「返回」恢复原来的正式运行。')],
    [t('A fall can still pass','倒下也可能达标'),t(
      'On seed 851027616, compute 849 completed steps and press −3. Repeat after 850. The last, unhealthy step earns zero when |θ| exceeds 0.2 rad. The board checks total return ≥ 950. These trials have their own results.',
      '选种子 851027616。先算完 849 步再按 −3，然后试试算完 850 步再按。|θ| 超过 0.2 弧度时，最后一步得零分。榜单按总回报是否达到 950 分来判定。两次试验均单独计分。')],
    [t('Leaderboard entry','榜单程序'),t(
      'tantansir used a grid search over four integer gains. The 500 starts from 851027616 through 851028115 come from the commit that added this entry. This later result is separate from the five initial classic-control tasks.',
      'tantansir 对四个整数系数做网格搜索。榜单从新增这份程序的提交哈希算出 851027616 至 851028115 共 500 个开局。这次后续提交与原研究的五个经典控制任务分开统计。')]
  ];
}
