import {project} from './runtime.js';
import {turn} from './scene.js';

const describe={
  A:['Push with the elbow. The rule locates all six ticks, then uses only the last speed. A zero reading chooses positive torque.',
     '从六行找到刻度，只按最后一行的肘关节速度选方向。速度为零时取正力矩。'],
  B1_2:['Shift a 12-step plan. Compare both continuations with 16 schedules of four blocks, then work backward flipping one command at a time.',
     '移动上一拍的 12 步计划，比较两种结尾和 16 种四段方案，再从后往前逐个尝试反转指令。'],
  C1_2:['When energy is at most 13, predict the elbow speed briefly and push with it. Otherwise test paths up to 21 or 16 steps long, keeping earlier arrivals.',
     '能量不超过 13 时，按短时预测的肘速度加力。否则搜索最多 21 或 16 步的路径，倾向更早越线的候选。'],
  B2_2:['Refine the quantized observation using the previous prediction. Test 16-step schedules and local sign changes, skipping unchanged prefixes.',
     '用上一拍的预测修正量化读数。测试 16 步的几种起摆节奏和局部翻转，沿用相同的前段轨迹。'],
  C2_2:['Energy selects 15, 28 or 23 steps of lookahead. Compare last time’s plan, new feedback trajectories and edits of the best sequence.',
     '按能量选 15、28 或 23 步的预测长度。比较上一拍计划、新的反馈轨迹和对优胜序列的分段修改。'],
  B3_2:['Grow the plan from one to 19 steps. A beam retains up to four candidates, preferring different swing phases and the previous plan.',
     '从 1 步逐次扩到 19 步。每层最多保留四个候选，尽量覆盖不同摆动相位并保留之前的计划。'],
  C3_2:['Brake above an absolute elbow speed of 8. Below energy 14, test eight three-command prefixes followed by pumping. Otherwise search 22 or 17 steps ahead.',
     '肘速度绝对值超过 8 时制动。能量低于 14 时尝试八种三步前缀，接着顺势加力。其余情况向前搜索 22 或 17 步。']
};
const labels={
  input:['Input','输入'],pixels:['Pixels','像素'],tick:['Read tick','读刻度'],prior:['Previous?','有预测？'],
  speed:['Elbow','肘速度'],correct:['Gain < 2','低增益'],estimate:['Scale','换算'],refine:['Correct','修正'],
  state:['Estimate','估计状态'],energy:['Energy','能量'],search:['Search?','搜索？'],pump:['Pump','加力'],
  brake:['Brake?','制动？'],short:['E < 14','低能量'],swing:['Prefix','短程起摆'],horizon:['Horizon','预测长度'],
  layer:['Expand','扩展'],beam:['Prune','筛选'],best:['Best plan','选中方案'],plan:['Candidate','候选'],
  edit:['Improve','更新方案'],pick:['Torque','力矩'],predict:['Predict','下一拍'],decide:['Decide','输出'],apply:['Apply','积分']
};
const why={
  input:['One input is 4,626 bytes. The six bright pixels encode the current observation. The policy receives these bytes only.',
    '当前观测画成六条色带，每行一个亮点。策略只接收这 4,626 个字节。'],
  tick:['Locate the colored tick in this row. The center column is 128. Each step to either side equals 1/128 of that row’s full scale.',
    '定位本行亮点。中点是第 128 列，向任一侧移动一像素就是该行量程的 1/128。'],
  pixels:['Read the six tick locations and subtract the midpoint, 128.',
    '取出六行中的亮点列号，再减去中点 128。'],
  prior:['Use the previous one-step prediction only when it exists. The first decision starts without a prior.',
    '仅在已有上次预测时校正。首拍没有历史预测。'],
  estimate:['Decode angles with atan2 and velocities with the two row scales.',
    '用 atan2 还原角度，按不同量程还原两个角速度。'],
  refine:['Correct the measured state using the discrepancy from the previous prediction.',
    '根据上一拍预测和本拍测量的差异，修正估计值。'],
  correct:['The low-gain branch also nudges both angles toward their predictions.',
    '低增益分支还会让两个角度向预测靠近。'],
  state:['The policy works with these two angles and velocities inferred from pixels.',
    '控制器用像素估计两个角度、两个角速度。'],
  speed:['Only the last row sets the initial rule’s torque direction.','首版只用第六行决定力矩方向。'],
  energy:['The policy computes this energy from the decoded state. It can change how far ahead the search looks.',
    '从解码后的状态计算能量。能量会影响后续搜索长度。'],
  search:['Energy above 13 triggers a search. The other branch adds energy locally.','能量高于 13 时搜索路径，否则顺势加力。'],
  brake:['This branch opposes a fast-spinning elbow.','此分支会抑制肘关节的快速空转。'],
  short:['Low energy calls for a short swing-up search.','能量偏低时，只搜索短起摆序列。'],
  pump:['Use the sign of a predicted elbow speed to build up energy.','顺着短时预测的肘速度加力以增加能量。'],
  swing:['A trial prefix improved predicted energy. The first torque is now the candidate.','这个短期候选的预测能量更高，先记下它的首个力矩。'],
  horizon:['The controller chooses how far to predict. Only one torque will reach Gymnasium.','控制器选定前瞻步数。只有第一步力矩实际送给环境。'],
  layer:['Reusing common prefixes expands the search without moving the actual pendulum.','复用相同前缀继续扩展计划，真实双摆尚未移动。'],
  beam:['Keep promising candidates with different swing phases. The chart shows the current leader.','保留潜力较高且相位不同的候选。条形图显示当前领先序列。'],
  plan:['The bars show a candidate torque sequence. High, middle and low mean +1, 0 and −1.','条形显示候选力矩序列。高、中、低依次为 +1、0、−1。'],
  edit:['A tested modification improved the objective. Later trials may replace this plan.','本次修改提高了评分，后续尝试仍可能替换该方案。'],
  best:['The program keeps this sequence and prepares to execute its first command.','保留这组计划，准备执行第一个动作。'],
  pick:['Choose an elbow torque. Physics has not advanced yet.','已选肘力矩，真实环境尚未推进。'],
  predict:['The dashed pose predicts the next sample. This state can help correct the next RGB reading.','虚线表示下一拍预测，可用于修正下次仪表读数。'],
  decide:['The return value is a torque index and the original reason. The matching torque is index minus one.','程序返回动作编号和原始理由。实际力矩为编号减一。'],
  apply:['One Gymnasium step integrates 0.2 s. The graphic shows the resulting pose. The gauges retain the image that produced this command.','Gymnasium 用一次积分推进 0.2 秒。双摆显示执行后的姿态，仪表保留做出此决策时的原图。']
};
const f=n=>typeof n==='number'?(Number.isInteger(n)?String(n):n.toFixed(4)):String(n);
const render=v=>Array.isArray(v)?v.map(render).join('  '):f(v);
const seq=a=>a.map(x=>x===1?'+':x===-1?'−':'0').join('');
export function meaning(op,t){
  const d=op.data,k=op.phase;
  let text=render(d);
  if(typeof d[0]==='boolean')text=d[0]?t('Yes','是'):t('No','否');
  if(['plan','edit','best','beam'].includes(k)){
    text=seq(d[0])+(d[1]===undefined?'':'   ·   '+f(d[1]));
    if(k==='beam')text+='   ×'+d[2];
  }
  if(k==='tick')text='x['+d[0]+'] = '+d[1]+'   →   '+f(d[2]);
  if(k==='pump'||k==='pick')text='τ = '+turn(d[0]);
  if(k==='layer')text=d[0]+t(' sequences of ',' 条序列，每条 ')+d[1]+t(' moves',' 步');
  if(k==='decide')text=String(d[0])+' → τ '+turn(d[0]-1)+' · '+t('RGB only',d[1]);
  if(k==='apply')text='τ '+turn(d[0])+' · '+d[1]+' / 500'+(d[2]==='won'?t(' · reached',' · 已达标'):'');
  return [t(...labels[k]),text,t(...why[k])];
}

export function guide(parent,name,t){
  const add=(tag,s)=>{const el=document.createElement(tag);el.textContent=s;parent.append(el);return el};
  parent.replaceChildren();
  add('h3','Acrobot-v1  /  '+name+'.py');
  const parts=[
    [t('The selected program','所选程序'),t(...describe[name])],
    [t('How to read the pendulums','怎么看双摆'),
     t('The two links start nearly vertical. Only the elbow is actuated. Raise the free tip above the dashed line within 500 steps. Tap a lane to inspect it. Once it finishes, the next step follows the moving lane.',
       '两节杆接近竖直向下开局，只有肘关节能加力。500 步内让末端高于虚线即成功。点选一侧查看执行，若该侧已经完成，下一步会跟随仍在运动的一侧。')],
    [t('What each program sees','控制器看到什么'),
     t('Each lane has its own Gymnasium instance and a separate Python namespace. The judge paints six rows at full scales 1, 1, 1, 1, 4π and 9π. The first four represent cosines and sines. The last two represent angular speeds. Tap a row for its pixel column.',
       '两侧各有独立环境和程序变量。裁判把观测画成六行。前四行是角度的余弦和正弦，量程为 1。末两行是角速度，量程为 4π 和 9π。点选一行可核对像素列号。')],
    [t('What changed during development','开发时改变了什么'),
     t('A is the starting rule. B and C each received two revisions with a 4,096-byte limit and a soft 120-second limit per revision. Only C received training performance reports and selected examples. Both B and C use current RGB while running. These are three independent development pairs, with 400 shared evaluation starts.',
       'A 是共同初版。B、C 各有两轮改写，每轮上限 4,096 字节，软时限 120 秒。只有 C 在开发时得到训练成绩和代表局的读数。运行时两者都接收当下的 RGB。共三对独立开发结果，复用相同的 400 个测试开局。')],
    [t('Starts and verdicts','开局与判定'),
     t('T uses the 300 standard starts in ±0.1. S uses 100 wider starts in ±0.3. Compare the first two alternatives in the start menu to find both improvements and reversals. A failure costs 501. The browser runs the frozen programs locally. It does not repeat the development sessions.',
       'T 为 ±0.1 的 300 个标准开局，S 为 ±0.3 的 100 个压力开局。试试开局菜单中第二、第三项，可以看到 C 的优势和反例。失败计 501 步。页面现场运行定版程序，开发过程未重跑。')],
    [t('Step through the execution','逐步查看执行'),
     t('Call pauses after a measured statement or condition. Step completes the current decision on each active lane and advances its real physics. Finish computes the remainder. Calls groups helper returns by source site, gives the first value and counts the actual visits. Source includes the judge and the Gymnasium integration routine.',
       '「调用」在实际语句或条件执行后暂停。「单步」会完成各侧决策，再推进各自的物理环境。「跑完」现场算到终点。调用列表按源码位置汇总辅助函数的首次返回值及实际次数。原始代码可切换裁判和 Gymnasium 的积分实现。')]
  ];
  for(const [h,p] of parts){add('h4',h);add('p',p)}
  const a=add('a',t('Original protocol','原始协议')+' ↗');
  a.href=project+'protocol.md';a.target='_blank';a.rel='noopener noreferrer';
}
