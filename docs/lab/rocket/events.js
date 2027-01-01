const num=(v,d=2)=>v.toFixed(d);
const xyz=(...v)=>v.map(x=>num(x)).join('  ');
export function descriptions(t){
  const pad=i=>i<0?t('Hold','悬停'):'P'+(i+1);
  const pilot='decide › steer › ';
  return {
    sense:['signals = sense(pads, q, contacts)','decide › sense',0,
      (busy,m)=>busy+' / '+m+t(' signalled',' 有信号'),
      t('Each rocket sees a pad bit when another rocket enters the sensor volume or touches that pad. The sensor gives priority to earlier arrivals while they stay there.',
        '另一枚火箭进入平台上空感应区或接触平台时，当前火箭就会收到占用信号。先进入的火箭只要还在感应区里，就优先获得该平台。')],
    rest:['if landed[i] >= 0: continue','decide',0,
      i=>pad(i)+t(' secured',' 已停稳'),
      t('Landed rockets stop requesting actions. MuJoCo keeps simulating them and the referee still checks for a slide or fall.',
        '已停稳的火箭跳过控制器。物理仿真仍在运行，裁判会继续检查火箭是否滑出平台或倾倒。')],
    read:['q, v, free = observe(i, signals)','decide',1,
      (free,z,v)=>free+t(' free',' 空位')+' · '+num(z)+' m · '+num(v)+' m/s',
      t('One controller reads one rocket’s position, quaternion, linear and angular velocity. It also knows pad centres, heights, occupancy and its previous target. It has no access to other rockets’ poses.',
        '每个控制器只读自身位置、四元数、线速度和角速度，另有平台中心、高度、占用信号以及上一目标。控制器拿不到其他火箭的位姿。')],
    keep:['if free[k]: target = k',pilot+'select',3,
      i=>pad(i),t('Keep the previous choice while it stays available. Several rockets can head for the same pad until someone enters its sensor.',
        '上一目标仍空闲就继续飞向它。在首枚火箭进入感应区前，多枚火箭可能同时瞄准同一平台。')],
    rank:['else: target = select(q, v, free)',pilot+'select',4,
      (i,c,n)=>pad(i)+(i>=0?' · '+num(c):'')+' / '+n,
      t('Compare distance after a small tilt and velocity correction. Higher pads get a discount of 0.103 per metre. A target of −2 signals no opening.',
        '用倾角和速度修正横向距离，平台每高一米，代价减 0.103。找不到空位时返回 −2。')],
    approach:['h, u, v = approach(target, q, v)',pilot+'approach',5,
      (d,h)=>'d '+num(d)+' · h '+num(h)+' m',
      t('Height h rises with distance d and falls as the rocket approaches. The desired horizontal velocity includes a small sideways component.',
        '目标高度 h 随水平距离 d 增加而升高，接近时逐渐下降。水平目标速度带有少量横向分量。')],
    hover:['if target < 0: h, u, v = 11.6, 0, 0',pilot+'approach',5,
      (_,h)=>'h '+num(h)+' m',t('With no free pad the rocket aims for 11.6 m and brakes its lateral motion. It checks again on the next decision.',
        '没有空位时先刹住横向运动，在 11.6 米高度等待。下一个决策周期重新检查。')],
    avoid:['h, u, v = avoid(other_pads, h, u, v)',pilot+'avoid',8,
      (h,u,v,n,m)=>'h '+num(h)+' m · '+m+' / '+n,
      t('Look ahead at two distances. Near another pad the rocket raises its path and can steer around it. The ratio counts sideways corrections among the pads checked.',
        '向前预测两个位置。在其他平台附近抬高航线，有时还会侧向绕行。分数表示发生侧向修正的平台数与检查总数。')],
    throttle:['F = lift(h, z, vz, tilt)',pilot+'motor',9,
      (v,f)=>num(v)+' m/s · '+num(f)+' N',
      t('Convert height error to a requested vertical speed, subtract actual speed and add gravity compensation. Tilt reduces the vertical fraction of the thrust. Limit F to 0–22 N.',
        '由高度差得到目标垂直速度，减去当前速度并补偿重力。倾斜时只有部分推力向上，因此还要补偿倾角。最终推力限制在 0 到 22 牛。')],
    torque:['tau = attitude(u, v, q, omega)',pilot+'motor',10,
      (x,y,z)=>xyz(x,y,z)+' N·m',
      t('Roll and pitch torque steer toward the desired velocity while damping body tilt and spin. Yaw torque damps rotation about the long axis.',
        '滚转与俯仰力矩用于追踪目标速度并抑制倾斜和旋转。偏航力矩负责抑制绕箭体长轴的自转。')],
    write:['targets[i], ctrl[i] = target, [F, *tau]','decide',10,
      (i,f)=>pad(i)+' · '+num(f)+' N',
      t('Apply one thrust and three torques. The commands last for four 60 Hz physics ticks unless the rocket settles sooner.',
        '写入一个推力和三个力矩，最多维持四个 60 Hz 物理步。如果火箭提前停稳，指令会提前清零。')],
    advance:['world.advance()','advance › MuJoCo',0,
      (tick,sub)=>num(tick/60,3)+' s · '+sub+' / 4',
      t('The pinned MuJoCo 3.3.2 model advances by 1/60 second. The controller runs every fourth tick and once before the first tick to initialise targets.',
        '固定版本的 MuJoCo 3.3.2 模型推进 1/60 秒。控制器每四步执行一次，第一步之前另有一次目标初始化。')],
    readContacts:['contact = world.readContacts()','readContacts',0,
      (i,count)=>(i===-2?t('Floor','地面'):i<0?t('Air','飞行中'):pad(i))+' · '+count+t(' pairs',' 对接触'),
      t('The floor and every pad have separate contact IDs. The count includes all contact pairs in the world at this tick.',
        '地面与各个平台的接触编号不同。这里还显示当前物理步全场的接触对数。')],
    settle:['landed, stable = settle(contact, q, v)','settle',0,
      (landing,n)=>landing<0?n+' / 12':pad(landing)+' · 12 / 12',
      t('Twelve consecutive stable ticks on one vacant pad secure it. The referee checks contact, foot height, lateral error, speed and tilt before cutting the motor.',
        '在同一空平台连续稳定 12 步才算占位。裁判核对接触、足底高度、水平误差、速度和倾斜，再关停发动机。')],
    judge:['phase = judge(landed, q, v)','judge',0,
      (n,cap,state,safe)=>n+'/'+cap+' · '+state+(state==='checking'?' · '+safe+'/30':''),
      t('Fill as many pads as possible within 18 seconds. Extra rockets must stay airborne. The check lasts at least two more seconds and ends with 30 consecutive safe ticks.',
        '18 秒内须占满可占的平台。多出的火箭必须留在空中。之后至少再检查 2 秒，最后 30 步必须连续稳定。')]
  };
}

export function operations(frame,i){
  const ops=frame.events[i].slice();
  if(frame.first)return ops;
  const s=frame.after;
  const args={
    advance:[s.ticks,frame.substep],
    readContacts:[s.contact[i],frame.pairs],
    settle:[s.landed[i],s.stable[i]],
    judge:[s.count,Math.min(s.landed.length,s.owners.length),s.reason||s.phase,Math.min(30,s.safeSteps)]
  };
  for(const op of frame.ops)ops.push({op,args:args[op]});
  return ops;
}
