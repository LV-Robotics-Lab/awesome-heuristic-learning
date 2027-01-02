import {names} from './engine.js';

export const arm=i=>'ABCDEF'[i];
export const percent=x=>(100*x).toFixed(Number.isInteger(Math.round(x*1000)/10)?0:1)+'%';
const f=x=>x.toFixed(3);

export function stopValue([n,a,b,c,d,e],t){
  switch(n){
    case -46:return names[c]+' · t='+a+' · '+t('phase ','阶段 ')+(b+1);
    case 28:return 'k='+b+' · '+(e?'window '+e:c?'cap '+c+' · credit '+d:'Global');
    case 36:return arm(a)+' · p '+f(b);
    case 37:return 'delay '+a.toFixed(1);
    case 38:return 'count '+bround(a);
    case 39:return arm(a)+' · '+b+' ≥ '+c.toFixed(1);
    case 40:return arm(a)+' × '+f(b);
    case 41:case 81:return arm(a)+' · '+bround(b)+' / '+bround(c);
    case 55:return arm(a)+' · '+f(b)+' / '+f(c);
    case 56:case 57:case 59:return arm(a)+' · '+f(b);
    case -47:return 'a='+a+' · '+arm(a);
    case -49:return f(c/4294967296)+(d?' < ':' ≥ ')+f(b/1000)+' → '+d;
    case 65:return arm(a)+' · r='+b;
    case 83:return 'size '+a;
    case 86:return arm(a)+' · −('+b+', '+(1-b)+')';
    case 90:return arm(a)+' · '+b+' / '+c;
    case 92:return 'n='+a+' · '+(b?t('test','检验'):t('return','返回'));
    case 62:case 63:return a+'/'+b+' → '+f(c);
    case 93:return f(a);
    case 96:return 'w='+a+' · '+f(c)+(c>=6.5?' ≥ ':' < ')+'6.5';
    case 97:return 'resets '+a;
    case 98:return arm(a)+' · 0 / 0';
    case 100:return arm(a)+' · '+b+' / '+c;
    case -52:return '+'+f((a-b)/1000)+' → '+f(c/1000);
  }
}
function bround(x){return x.toFixed(1).replace(/\.0$/,'')}

export function guidance(t){
  return new Map([
    [-46,t('Run a pull','开始本轮'),t('Each machine is an arm. Its hidden payout rate can change. A policy sees only its own previous choices and whether they paid. All four players face the same random draw for each machine at each turn.',
      '每台扭蛋机对应一条臂，隐藏的出奖率会随时间变化。策略只知道自己之前选了什么、有没有中奖。同一轮四种策略面对的每台机器随机数相同。')],
    [28,t('Choose an arm','选择机器'),t('k is the number of machines. A2 and S160 revisit old evidence. Global clears all machines on a detected change. W500 remembers the most recent 500 pulls.',
      'k 是机器数。A2 和 S160 会折减旧样本。Global 在检测到变化后重置其他机器。W500 只保留最近 500 轮。')],
    [36,t('Find a reliable rate','估计当前收益'),t('Among machines with at least 25 effective observations, keep the largest success rate after adding one win and one loss to each. At the start p stays zero.',
      '只看有效样本数达到 25 的机器。分别补一次成功和失败，取估计出奖率的最大值。起初 p 为零。')],
    [37,t('Wait before retesting','重试间隔'),t('A2 waits at least 160 rounds. Its wait grows with p/(1−p) when the leading rate exceeds half. S160 always waits 160 rounds.',
      'A2 至少等 160 轮再重试，最佳估计超过一半后按 p/(1−p) 延长间隔。S160 固定等 160 轮。')],
    [38,t('Set retained weight','保留样本量'),t('A2 uses max(8, 2/max(0.01,p)) so rare prizes still carry evidence. S160 uses 8.',
      'A2 用 max(8, 2/max(0.01,p))，出奖稀少时保留更多证据。S160 固定用 8。')],
    [39,t('Check inactivity','检查闲置时间'),t('The branch runs when a machine has gone at least delay rounds without a pull or a retest.',
      '距离上次拉杆或重试已达到 delay 轮时，进入这一分支。')],
    [40,t('Calculate the discount','计算折扣'),t('f limits the old counts. It never increases either count.',
      'f 将旧样本量限制在一定范围内，最多保持原值。')],
    [41,t('Reopen an option','重新考虑'),t('Scale the old win and loss counts together. A wider distribution gives this machine a fresh chance without forcing a pull. The raw history for change detection remains intact.',
      '同比例折减成功与失败次数，让抽样结果有更大波动范围，给该机器更多机会，不强制选中。检测突变的原始历史仍然保留。')],
    [55,t('Sample uncertainty','依据历史抽样'),t('For each machine draw x and y independently from Gamma distributions with shapes wins+1 and losses+1. These are the effective counts, which can be fractional.',
      '每台机器分别抽两个 Gamma 随机数 x 和 y，形状参数是有效成功次数加一与失败次数加一。折扣后的次数可以是小数。')],
    [56,t('Thompson sample','汤普森采样'),t('x/(x+y) is a draw from a Beta distribution for the payout rate. The draw changes each turn. Tap a machine to revisit its sample.',
      'x/(x+y) 是对出奖率 Beta 分布的一次抽样，每轮会改变。点机器可以回看本次抽样。')],
    [57,t('Update the leader','更新领先者'),t('Only a larger sample changes the running best. a is its zero-based index.',
      '只有更大的样本才会改写当前最高值。a 是从零开始的机器编号。')],
    [59,t('Return the choice','返回选择'),t('Take the machine with the highest sample. A score near one can still yield no prize.',
      '选择抽样最高的机器。即使抽样值接近 1 也可能不中奖。')],
    [-47,t('Read the choice','读取选择'),t('The simulator receives only the selected index from the policy.',
      '仿真器从策略接收选中机器的编号。')],
    [-49,t('Dispense a prize','判定是否中奖'),t('Compare a shared random integer divided by 2³² with this arm’s true probability. A capsule is worth one, an empty chute zero.',
      '共享随机整数除以 2³²，若小于这台机器的真实出奖率则掉出扭蛋，奖励 1，否则为 0。')],
    [65,t('Observe one reward','接收一次奖励'),t('Update receives only the arm a and binary outcome r. The payout rate and the other outcomes stay hidden.',
      '更新函数只拿到机器编号 a 和二元奖励 r，读不到实际出奖率及其他机器的奖励。')],
    [81,t('Count wins and losses','统计成功与失败'),t('Add r to wins, 1−r to losses. For W500 a count may be evicted immediately afterward.',
      '成功次数加 r，失败次数加 1−r。W500 随后可能移除最老的一次结果。')],
    [83,t('Remember the pair','记录结果'),t('W500 appends the chosen machine and result to one shared queue across all arms.',
      'W500 将所选机器和结果加入所有机器共用的队列。')],
    [86,t('Forget the oldest','移出旧结果'),t('When there are more than 500 entries, subtract the earliest outcome from that machine’s effective history.',
      '超过 500 条时，从相应机器的有效历史中减去最早一次结果。')],
    [90,t('Store the running sum','累计成功次数'),t('u records cumulative wins since the last reset on this arm. Old retest discounts do not affect this sequence.',
      'u 记录该机器上一次重置以来的累计成功次数。重试时的折扣不影响这个序列。')],
    [92,t('Schedule a test','决定是否检验'),t('Check after every fourth pull on this arm once it has at least 16 observations.',
      '该机器至少已有 16 个观测后，每四次拉杆检验一次。')],
    [62,t('Handle extremes','处理极端样本'),t('A window of all wins or all losses has maximum log likelihood zero.',
      '如果窗口内全是成功或全是失败，最大对数似然为零。')],
    [63,t('Measure evidence','衡量证据'),t('Compute the log likelihood of s successes in n observations at the best fitting rate s/n.',
      '以 s/n 为最佳估计概率，计算 n 次观测中出现 s 次成功的对数似然。')],
    [93,t('Fit one rate','拟合单个概率'),t('The pooled value measures the whole history under a single payout rate.',
      'pooled 是用同一出奖率解释整段历史的对数似然。')],
    [96,t('Test for a change','检测突变'),t('Split off the last w observations, starting with 8 and doubling w. Reset only if fitting two rates improves log likelihood by at least 6.5.',
      '将末尾 w 个观测单列，w 从 8 逐次翻倍。只有分别拟合两个概率后，对数似然提升至少 6.5 才重置。')],
    [97,t('Register a change','记录突变'),t('A detected change can lag behind a real phase shift. The policy never sees the phase boundaries.',
      '检出的变化可能滞后于真实切换。策略看不到阶段边界。')],
    [98,t('Reset other arms','重置其他机器'),t('Global clears the counts and change histories of all other arms.',
      'Global 同时清空其他机器的计数和突变检测历史。')],
    [100,t('Keep the recent window','保留近期窗口'),t('Replace the chosen arm’s counts by the wins and losses in the recent window.',
      '用最近窗口内的成功和失败数量替换所选机器的历史次数。')],
    [-52,t('Accumulate regret','累积遗憾'),t('Add the gap between the best true payout rate and the chosen rate, regardless of this pull’s reward. Lower regret means more expected prizes.',
      '累加当前最高出奖率与所选机器出奖率之差，和这次是否中奖无关。累积遗憾越低，预期奖品越多。')]
  ].map(([n,title,note])=>[n,[title,note]]));
}
