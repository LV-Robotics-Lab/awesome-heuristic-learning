import {commands,knots} from './dynamics.js?v=paths';

const f=x=>x.toFixed(4).replace('-','−');
export function detail(e){
  if(e.progress)return e.progress+' / '+e.of;
  const x=e.value;
  const v=Array.isArray(x)?'('+x[0]+', '+f(x[1])+')':typeof x==='number'&&!Number.isInteger(x)?f(x):String(x);
  return e.key+' = '+v;
}

export function experiment(name,t){
  if(name==='mixing')return null;
  const tank=name==='sloshing',number=tank?11:12;
  const nameTag=tank?t('Sloshing tank','水箱消波'):t('Vortex oscillator','涡激振动');
  const input=tank?t('100 flow samples','100 个流量读数'):t('Step number','步号');
  const cap=tank?t('The goal is to flatten the surface. Both tanks stop here at the first limit crossing so you can compare them at the same instant.',
    '目标是让水面恢复水平。任一箱越界，画面就同时停下，方便比较同一时刻的水面。'):
    t('The goal is to harvest energy from motion. The spring-mounted cylinder earns more for moving and pays for the force applied to the flow.',
    '目标是从振动中获取能量。弹簧上的圆柱振动可以得分，给流动施力要扣分。');
  const source='https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/'+name+'/'+name+'.py';
  const guide=tank?[
    t('Read 100 flow rates across the tank. The sine weights emphasize water near the middle. The first observation comes from reset().',
      '从左到右取 100 个流量读数，正弦权重让中部更重要。第一次观测由 reset() 返回。'),
    t('Scale the weights so their squares sum to one. We put the first and last probes at 0 and 1.',
      '把权重的平方和缩放到 1。这里把首尾两个采样点放在 0 和 1。'),
    t('prev remembers the previous flow projection. u remembers the previous acceleration command.',
      'prev 记住上一步流量投影，u 记住上一次加速指令。'),
    t('One action lasts 0.05 seconds. The tank can run for at most ten seconds.',
      '一个动作持续 0.05 秒。最多运行 10 秒。'),
    t('Multiply each signed flow rate by its weight and add. The controller sees flow. The drawing also shows surface height.',
      '各处流量带方向，乘权重再相加。控制器读取的是流量，画面还显示水位。'),
    t('Subtract the previous projection. With no prior observation, the first change is zero.',
      '减去上次的投影。第一步没有历史观测，差值为 0。'),
    t('Store this projection for the next decision.','保存本次投影，下一步用它来算变化量。'),
    t('Multiply the change by −20 and limit it to the allowed command range.',
      '把变化量乘以 −20，再把指令限制到 −1 至 1。'),
    t('Mix 40% of the old command with 60% of the new one. The orange arrow updates now. The water moves on the next line.',
      '保留上次指令的 40%，加入新指令的 60%。橙色箭头先显示新指令，下一行再推进水面。'),
    t('Advance 200 cells by 50 solver steps. BEACON charges for surface deviation from height 1 and for acceleration.',
      '对 200 个网格推进 50 个小步，按水面偏离高度 1 的程度和加速指令扣分。'),
    t('The highest cell exceeds the orange line at 2. The environment ends this run on action 11, after just 0.55 seconds.',
      '第 11 步最高水位越过橙色虚线 2，环境提前结束。此时只过了 0.55 秒。')
  ]:[
    t('Each decision supplies two inputs to BEACON. The first sets a fixed gain very close to its maximum.',
      '每次给环境两个控制量。第一个固定增益，接近允许的最大值。'),
    t('The full list of 18 phase settings comes from the paper. The two highlighted numbers bracket the current action.',
      '这里列出论文中全部 18 个相位设定值。高亮的两个值用于当前步的插值。'),
    t('The first and last settings go at steps 0 and 799. Adjacent settings are 47 actions apart.',
      '首尾两个点放在第 0 和 799 步，相邻两个点间隔 47 个动作。'),
    t('Read only the step number. The oscillator state evolves in the simulator and does not change this schedule.',
      '程序只看步号。圆柱的运动由仿真计算，不会改变时间表。'),
    t('Interpolate between the two nearest entries. The phase changes continuously from one entry to the next.',
      '在相邻两个设定值之间做线性插值，让相位平滑变化。'),
    t('Limit phase to the allowed interval. BEACON maps it to an angle between −π and π and maps gain to 0–0.3.',
      '限制相位范围。BEACON 把它映射到 −π 至 π，把增益映射到 0 至 0.3。'),
    t('Advance the wake and cylinder together by 0.5 seconds. The score rewards oscillation and subtracts the cost of forcing.',
      '让尾流和圆柱耦合演化 0.5 秒，振动产生收益，外加激励消耗一部分收益。')
  ];
  const notes=tank?[
    t('Garnier and colleagues describe a feedback controller. It estimates how the dominant flow pattern is changing and commands the cart to accelerate.',
      'Garnier 等人给出一个反馈控制器。它估算箱中主要流动模式的变化，决定让小车如何加速。'),
    t('We used the public BEACON observation, 100 mass flow rates. The paper describes a surface observation and omits the grid endpoints. Two other grid conventions also stopped on action 11.',
      '程序接收 BEACON 实际返回的 100 个质量流量读数。论文将输入称作自由表面观测，也未说明网格端点。另两种布点方式同样在第 11 步停止。'),
    t('The tank on the right gets zero acceleration. It can finish 200 actions with a return of −2.156. Comparing that total with a run that stops at 11 actions is misleading. The live view compares equal durations.',
      '右边小车不主动加速。它能跑满 200 步，累计得分 −2.156。把这个总分和 11 步的总分直接相比容易误判，画面只比同样长的时间。'),
    t('The environment overwrites its tentative limit penalty with its usual reward. We keep the returned score and show the termination separately. This is our test of the published rule. The authors’ own episode length is unknown.',
      '环境把临时设置的越界惩罚覆盖成了常规得分。这里保留真实返回值，另标越界。这个结果来自我们运行论文规则，作者当时的回合长度未获确认。')
  ]:[
    t('Flow past a spring-mounted cylinder can make it oscillate. This experiment asks how much energy the motion can yield after paying for external forcing.',
      '流体绕过弹簧悬挂的圆柱会引起振动。这个实验要看扣除外部激励成本后，振动能带来多少收益。'),
    t('The paper supplies a constant amplitude and 18 phase settings. The right cylinder starts from the same state with gain zero. Both use the same displacement scale.',
      '论文给出固定幅度和 18 个相位值。右边的圆柱从相同状态开始，增益为零。两图的位移比例相同。'),
    t('BEACON tracks four numbers for the wake and the cylinder. The spring, cylinder and arrows visualize that reduced model. Blue arrows indicate incoming flow. The orange arrow shows instantaneous forcing.',
      'BEACON 用四个量描述尾流和圆柱。弹簧、圆柱和箭头展示这个降阶模型。蓝色箭头表示来流方向，橙色箭头是瞬时外加激励。'),
    t('We implemented the phase schedule from the appendix in the published environment. The score uses the time divisor in the original code, 0.1 seconds.',
      '按附录的相位表在公开环境中运行。计分时沿用原代码的时间除数 0.1 秒。')
  ];
  return {title:'BEACON '+name+'-v0',nameTag,input,cap,source,guide,number,notes,
    paper:'https://arxiv.org/html/2607.11565v1#alg'+number,
    headers:[tank?t('Flow feedback','流量反馈'):t('Phase schedule','相位表'),
      tank?t('No acceleration','不加速'):t('No forcing','无外加激励')],
    metric:tank?t('Peak height','最高水位'):t('Position y','位移 y'),
    measure:s=>tank?f(Math.max(...s.h)):f(s.y),
    stepCount:tank?200:800,
    time:s=>tank?(s.updates*.001).toFixed(3)+' s':(s.updates*.1).toFixed(1)+' s / 400 s',
    legend:tank?t('Water flow','流量方向'):t('Inflow','来流方向'),
    accent:tank?t('Limit at 2','上限 2'):t('Forcing','外加激励'),
    lines:commands[name],knots:tank?null:knots};
}
