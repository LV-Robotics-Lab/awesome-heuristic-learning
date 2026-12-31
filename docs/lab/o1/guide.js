// These are descriptions and source positions. Executed statements are read from verified files.
export const fixed=(x,n=3)=>x==null||!Number.isFinite(x)?'—':x.toFixed(n);
export const topIndex=a=>a.indexOf(Math.max(...a));
export const dot=n=>Math.abs(n)>0&&Math.abs(n)<.0001?n.toExponential(2):fixed(n,5);
export function near(obs){
  let sum=0;
  for(let r=0;r<14;r++)for(let c=15;c<41;c++)sum=Math.fround(sum+obs[768+56*r+c]);
  return Math.fround(sum/364);
}
const F='hl/feedback.c',S='docs/simulation.js',A='docs/actuators.js',C='docs/control.js';
const T='Simulation.tick',P=T+' › controller.act',W=P+' › step',D=T+' › pd';
export function guide(t){
  const at=(key,file,line,owner,title,description,output)=>({key,file,line,owner,title,description,output});
  return [
    at('reset',S,103,'Simulation.reset',t('Initialize the body and camera','复位身体与相机'),
      t('The original robot starts at x = 0.20 m. Reset repeats one reading across the eight history slots. The first observed speed command is zero, even with a forward request.',
      '机器人从 x = 0.20 米起步。复位时把初始读数复制到八帧历史。即使要求前行，首次读到的速度指令仍为零。'),
      e=>'x '+fixed(e.body.q[0],2)+' m · vx '+fixed(e.obs[69],2)),
    at('input',C,13,P,t('Load the 2,336 sensor values','写入 2,336 维观测'),
      t('The WASM input contains 768 history values and 1,568 depths. The sensor casts rays against terrain and rails, with no body occlusion. The outlined 14 × 26 patch is used for stair entry. The requested speed enters the next observation.',
      'WASM 接收 768 个历史读数和 1,568 个深度值。射线只与地面及侧栏相交，没有身体遮挡。相机中标出的 14 × 26 区域用于入梯辅助。本拍提交的速度指令写入下一帧。'),
      e=>'vx '+fixed(e.obs[69],2)+' · '+t('patch ','前区 ')+fixed(near(e.obs)*2.5)+' m'),
    at('project',F,62,W,t('Project 475 features onto 96 axes','将 475 项特征投影到 96 维'),
      t('The deployed C policy limits backward acceleration, pools depth in groups of 14 and smooths 72 readings. It normalizes and clips 475 values, then projects them using the fitted rotation. The first imported exponential marks the point where the completed projection becomes readable.',
      '部署的 C 策略限制倒车加速度，每 14 个深度点取平均，平滑 72 个读数。475 个值经标准化和限幅后投影。第一次调用指数函数时，从 WASM 内存读取已完成的投影。'),
      e=>'vx '+fixed(e.used)+' · y[0] '+fixed(e.xy[0])),
    at('exp',F,72,W,t('Compare 108 gait centers','比较 108 个步态中心'),
      t('The first 20 coordinates score each center. Each exponential receives a score minus the largest score. We count all 108 real calls. The highlighted center has a relative score of zero. Fitted gains mix smoothly across centers.',
      '用前 20 个坐标给每个中心打分，再减去最高分。这里记录全部 108 次实际指数调用。最佳中心的相对分数为零，控制律会在多个中心之间平滑混合。'),
      e=>'exp ×'+e.exp+' · '+t('center ','中心 ')+topIndex(e.logits)),
    at('action',C,14,P,t('Read the 29 normalized targets','读取 29 个归一化目标'),
      t('The compiled law weights 11,048 terms for each joint. It clips the result and can assist a rising knee near a step. Once either knee exceeds its relative threshold of 1.38 rad, the assist latches off. The center grid and the target vector are read from WASM after the call.',
      '每个关节使用 11,048 个特征加权求和。结果经限幅后，近台阶时可辅助正在上抬的膝盖。任一膝相对角超过 1.38 弧度，辅助即锁定关闭。中心权重和动作值取自本次 WASM 调用后的内存。'),
      (e,j)=>'a['+j+'] '+fixed(e.action[j])+' · '+t('gate ','中心 ')+topIndex(e.gates)+' '+fixed(Math.max(...e.gates)*100,1)+'%'),
    at('targets',S,153,T,t('Scale into joint angles','换算为关节角'),
      t('Each joint has its own default angle and scale. A normalized action is converted to a position in radians. The robot configuration maps policy index to motor index.',
      '按每个关节的默认角与比例，把归一化动作换算为弧度。关节在策略中的编号与电机编号按原配置对应。'),
      (e,j)=>'q*['+j+'] '+fixed(e.target[j])+' rad'),
    at('pd',A,91,D,t('Compute feedback torque','计算反馈力矩'),
      t('The servo reads current angles and velocities every 5 ms. The proportional term corrects angle error and damping opposes motion. Individual motor limits apply here except for the three linked pairs.',
      '伺服每 5 毫秒读取关节角和速度。比例项修正角度误差，阻尼项抑制运动。三个联动关节对留给下一步限幅。'),
      (e,j,m)=>e.sub+'/4 · τ['+m.actuator+'] '+fixed(e.raw[m.actuator],2)+' N·m'),
    at('pla',A,96,D,t('Limit the parallel mechanisms','并联机构限幅'),
      t('Each of the three linked pairs gets its own Jacobian. The code converts requested torques to motor space, applies speed-dependent limits, then projects back to joint space.',
      '逐对计算三个并联机构的雅可比矩阵。请求力矩先换算到电机空间，根据转速限幅，然后投影回关节空间。'),
      (e,j,m)=>e.sub+'/4 · '+fixed(e.raw[m.actuator],2)+' → '+fixed(e.ctrl[m.actuator],2)+' N·m'),
    at('physics',S,157,T,t('Advance MuJoCo by 5 ms','推进物理 5 毫秒'),
      t('The current control vector enters the real MuJoCo step. Four steps advance one policy tick. Link transforms and the contact count are taken directly from the returned simulator state. No extra forward step is inserted for drawing.',
      '把当前控制量写进 MuJoCo，实际推进一次。四次物理步对应一拍控制。画面从返回的状态读取连杆变换与接触数，不为渲染额外推进物理。'),
      e=>e.sub+'/4 · '+fixed(e.body.time)+' s · '+e.body.contacts+t(' contacts',' 接触')),
    at('ground',S,162,T,t('Check clearance and falls','判断离地高度与跌倒'),
      t('A pelvis clearance under 0.35 m or a nonfinite pose ends the run. The source uses zero for the floor when it lies below −0.9 m, which matters over the slot. Each official terrain test has its own time window.',
      '骨盆离地小于 0.35 米或位置非有限时结束。原程序遇到低于 −0.9 米的地面时按零计算，这会影响跨沟。官方各地形的测试时长不同。'),
      e=>fixed(e.body.q[2]-(e.floor<-.9?0:e.floor))+' m · '+(e.fell?t('fall','跌倒'):t('upright','站立'))),
    at('sense',S,146,T+' › observe',t('Update the next observation','采集下一拍观测'),
      t('Only a surviving tick shifts the eight-frame histories, writes the speed command and last actions, and raycasts the 56 × 28 image. The updated image becomes the next policy input. A fall skips this call.',
      '仅在未跌倒时滚动八帧历史，写入速度指令与上次动作，再重算 56 × 28 深度图。更新的图像随即成为下一拍输入。跌倒时不会执行此调用。'),
      e=>'vx '+fixed(e.next[69],2)+' · '+t('patch ','前区 ')+fixed(near(e.next)*2.5)+' m')
  ];
}

export function calls(e){
  const paths=[];
  const add=(path,n=1)=>{
    if(paths.at(-1)?.path===path)paths.at(-1).n+=n;
    else paths.push({path,n});
  };
  const root=e.tag==='reset'?'Simulation.reset':T;
  const titles={tick:T,act:P,pd:D,project:D+' › project',jacobian:D+' › jacobian',
    limit:D+' › project › limit',ground:root+' › ground',observe:root+' › observe',
    depth:root+' › observe › depth',mj_step:T+' › mj_step'};
  for(const key of e.calls||[])add(titles[key]);
  if(e.tag==='project')add(W+' › env.exp');
  if(e.tag==='exp')add(W+' › env.exp',e.exp-1);
  return paths;
}
