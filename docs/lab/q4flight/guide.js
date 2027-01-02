const statements=[
 ['nav','c72','Clock and heading','时钟与航向'],['nav','c73','Position and velocity','真实位置和速度'],
 ['nav','c74','Horizontal position error','水平位置误差'],['nav','c75','Horizontal speed error','水平速度误差'],
 ['nav','c76','Pitch command','俯仰目标'],['nav','c77','Pitch acceleration','俯仰角加速度'],
 ['roll','c39','Nearest scheduled gate','最近的计划过门时刻'],['roll','c40','Time from the gate','相对过门时间'],
 ['roll','c41','Transition progress','变速进度'],['roll','c43','Selected roll regime','实际选用的横滚分支',42],
 ['roll','c44','Desired angle','目标横滚角'],['roll','c45','Roll rate','目标横滚角速度'],
 ['roll','c46','Angular acceleration','目标横滚角加速度'],['roll','c47','Pitch and roll projections','俯仰与横滚投影'],
 ['pose','c48','Current pitch rate','当前俯仰角速度'],['pose','c51','Build desired quaternion','合成目标四元数',49],
 ['pose','c53','Body rates','机体系角速度'],['pose','c58','Body accelerations','机体系角加速度',54],
 ['pose','c78','Receive roll reference','返回横滚参考值'],
 ['trim','c79','Sixth harmonic','六次谐波'],['trim','c80','Six corrections','六个校正系数'],
 ['trim','c81','Radial acceleration','径向加速度'],['trim','c82','Vertical acceleration','竖直加速度'],
 ['trim','c83','Signed lift','有符号总推力'],
 ['torque','c84','Orientation error','姿态误差'],['torque','c85','Measured body rates','实测机体角速度'],
 ['torque','c87','Torque request','力矩请求',86],['torque','c88','Correct x torque','补偿 x 轴力矩'],
 ['torque','c89','Correct y torque','补偿 y 轴力矩'],['torque','c90','Correct z torque','补偿 z 轴力矩'],
 ['mix','a101','Reverse thrust limit','反推下限'],['mix','a104','Motor geometry and sign','桨位和旋向'],
 ['mix','a105','Differential command','差动力'],['mix','a106','Set motor component','写入单桨分量'],
 ['mix','a107','Lowest component','最低分量'],['mix','a108','Highest component','最高分量'],
 ['mix','a110','Limit torque demand','缩放差动力'],['mix','a111','Shift the mean','平移总推力'],
 ['mix','a112','Four bounded thrusts','四路限幅推力'],['mix','c91','Allocated forces','分配完成'],
 ['lag','c95','Motor demand','单桨推力目标'],['lag','c96','Convert to shaft speed','换算目标转速'],
 ['lag','c97','Compensate for delay','补偿响应滞后'],['lag','c98','Request at motor input','电机输入指令'],
 ['init','m81','Reset once','首次初始化'],['init','m82','Flying start pose','飞行初始位姿'],
 ['init','m83','Initial velocity','初始速度'],['init','m84','Forward kinematics','正向计算'],
 ['init','m85','Plant running','动力学已启动'],
 ['shaft','m89','Read rotor speeds','读取桨速'],['shaft','m91','Motor target','限速后的目标桨速'],
 ['shaft','m93','Clear force accumulator','清零平均力'],
 ['shaft','m96','Speed at substep start','子步初始转速'],['shaft','m97','Speed after lag','滞后后转速'],
 ['shaft','m98','Midpoint speed','中点转速'],['shaft','m99','Signed thrust at midpoint','中点实际推力'],
 ['shaft','m100','Save shaft state','保存转速'],['shaft','m101','Advance blade phase','更新桨叶相位'],
 ['shaft','m102','Accumulate mean force','累加平均推力'],['shaft','m103','Queue this motor’s force','写入本桨待施推力'],
 ['physics','m105','Integrate by 0.25 ms','积分 0.25 毫秒'],
 ['gap','m110','Nearest physical gate','空间最近的门'],['gap','m112','Measure this gate?','是否测距'],
 ['gap','m116','Measure the floor?','是否测量离地间距'],['gap','m118','Update collision poses','更新碰撞体位姿'],
 ['gap','m128','New closest pair','更新全程最小间距',125],
 ['gap','m123','Distance queries this substep','本子步的距离查询'],
 ['contact','m133','Contact count','接触点数'],['contact','m134','Count a contact step','记录接触子步'],
 ['contact','m136','First colliding pair','首次接触几何体'],['contact','m137','Stop on contact','触框停止'],
 ['feedback','m142','Position feedback','位置反馈'],['feedback','m143','Attitude feedback','姿态反馈'],
 ['feedback','m144','Linear velocity','线速度反馈'],['feedback','m145','Angular velocity','角速度反馈'],
 ['feedback','c100','Mean motor force','四个子步的平均推力'],['feedback','c101','Update pitch','推进俯仰角'],
 ['feedback','c102','Close the 1 ms tick','结束 1 毫秒控制周期']
];
export function lines(t){
  const files={a:'airframe',m:'mujoco',c:'circuit'};
  return statements.map(([group,key,en,zh,begin])=>{
    const end=Number(key.slice(1));
    return {key,group,begin:begin||end,end:key==='m128'?129:end,label:t(en,zh),file:'src/sim/'+files[key[0]]+'.ts'};
  });
}
export function guide(t){
  return {
    nav:t('Read the complete state every millisecond. Compare horizontal motion with a circular target, then adjust pitch to catch up along the track. A second-order response changes pitch gradually.',
      '每毫秒读取完整飞行状态。飞机沿目标圆周估算水平偏差，通过俯仰改变前进速度。二阶响应让机头角度逐步变化。'),
    roll:t('Each 1.5 s sector adds six rolls and another 112.5°. The opening looks the same after 180°. Within 28 ms of the planned crossing the roll slows to 1% of cruise. Between 28 and 126 ms a cosine blends the speeds. The source integrates the selected segment to keep the desired angle continuous.',
      '每段 1.5 秒横滚六圈再转 112.5°。矩形开口转 180° 后形状相同。在预定穿门时刻前后 28 毫秒，目标横滚降到巡航值的 1%。28 至 126 毫秒间用余弦平滑变速。沿选中的分段积分使参考角连续。'),
    pose:t('Compose heading, pitch and roll in that order. The moving axes couple the body rates. The real quaternion still comes from the aircraft, including any initial error.',
      '依次合成航向、俯仰和横滚。各轴本身也在转动，所以角速度彼此耦合。真实四元数来自飞行器，保留开局扰动。'),
    trim:t('Radial and vertical feedback each add a constant, a cosine and a sine. “Fit” flies four isolated internal trials, selecting the best positive swept bound and rounding to five decimal places. Reverse thrust lets the vehicle support its weight even upside down.',
      '径向和竖直反馈各加一个常量、一个余弦项和一个正弦项。“重拟合”会独立试飞四次，选择最大正净空下界并将系数舍入到五位小数。倒置时双向电机仍可提供升力。'),
    torque:t('Compare measured attitude to the desired rotation. Subtract measured body rates, add angular acceleration, then compensate for inertia coupling and rotational drag.',
      '用实际姿态与参考姿态计算误差，减去实测角速度，叠加参考角加速度，再补偿惯量耦合和转动阻力。'),
    mix:t('Use each rotor’s position and spin direction to split torque among the four motors. Keep the differences when possible and adjust the common thrust to stay within ±6.8 N per motor.',
      '按桨位和旋向将力矩分给四台电机。在单桨 ±6.8 牛范围内先保留桨间推力差，再移动共同推力。'),
    lag:t('A motor takes time to change speed or reverse. Compute a bounded request using the previous speed and the 13 ms motor time constant. The panel separates this request from applied force.',
      '电机变速和反转都需要时间。根据上一拍的桨速和 13 毫秒时间常数计算限幅指令。下方分别显示指令与实际施力。'),
    init:t('An independent aircraft first settles over two laps in the internal model. Initial perturbations are added before the first MuJoCo step. The controller never resets the pose at a gate.',
      '先用独立飞行器在内置模型中预飞两圈。首次进入 MuJoCo 时叠加初始扰动。过门时保持动力学状态连续。'),
    shaft:t('Motor lag turns the request into a signed thrust at the midpoint of each 0.25 ms substep. Line 103 writes one motor at a time to d.ctrl. A dash in the queue means that motor is still waiting. Select M1 to M4 to inspect its latest write.',
      '电机有响应滞后，程序用每个 0.25 毫秒子步的中点桨速计算带方向的推力。第 103 行逐桨写入 d.ctrl，待施力栏中的横线表示本子步还没有写到那台电机。点击 M1 至 M4 可回到该桨最近一次写入。'),
    physics:t('MuJoCo applies the four queued thrusts together and advances the pose by 0.25 ms. The bars update here. After all four substeps, Step 4/4 shows the final thrusts and Mean shows their average over the full millisecond.',
      'MuJoCo 同时施加四路已写入的推力，位姿推进 0.25 毫秒，推力条随之更新。整拍结束后，“子步 4/4”显示最后一次施力，“均值”显示各桨在这 1 毫秒内的平均推力。'),
    gap:t('Only nearby gate distances need explicit queries. The controller measures the box and four complete rotor discs against the six solids of that gate. Each distance row groups the actual queries in one substep. Contact detection still includes every gate.',
      '只对近门主动测距。机身盒与四个完整桨盘分别对照每门的六个实体。测距行汇总本子步的实际调用。接触检测仍覆盖全部门框。'),
    contact:t('A negative distance bound alone cannot prove contact. The collision branch reads the first MuJoCo contact, records both bodies and stops at the actual substep.',
      '仅有负的保守净空下界不足以判定碰撞。进入碰撞分支后读取 MuJoCo 的第一个接触点，记录接触双方，在实际子步停止。'),
    feedback:t('The new pose and velocity replace the previous observations. The next request depends on this updated state. The four applied forces shown after the tick are means across four substeps.',
      '新位姿和速度成为下一拍的观测，影响接下来的电机指令。整拍结束后显示的四路实际推力是四个子步的均值。')
  };
}

const number=(x,n=3)=>Number.isFinite(x)?x.toFixed(n):'—';
export function reading(e,t){
  const {key:k,value:v}=e;
  const fmt=(a,n=3)=>a.map(x=>number(x,n)).join(' ');
  if(k==='c43')return [t('near gate','近门慢滚'),t('blend','变速'),t('cruise','巡航')][v[1]]+' · '+number(v[0],6);
  if(['c44','c45','c46','c76'].includes(k))return number(v[0]*180/Math.PI,2)+({c45:'°/s',c46:'°/s²'}[k]||'°');
  if(k==='c80')return fmt(v,5);
  if(k==='c72')return v[0]+' ms · '+number(v[1],4)+' rad';
  if(k==='m123')return v[0]+' × '+(v[3]?t('gate ','门 ')+(v[1]+1)+(v[2]<.06?' · '+number(v[2]*1000)+' mm':''):t('floor','地面'));
  if(k==='m128')return t('gate ','门 ')+(v[0]+1)+' · '+number(v[3]*1000,5)+' mm';
  if(k==='m133')return v[0]?v[0]+' × '+t('contact','接触'):t('No contact','无接触');
  if(k==='m136')return v[0]+' ↔ '+v[1]+' · '+number(v[2]*1000,5)+' mm';
  if(k==='m137')return number(v[0])+' ms · '+number(v[1],6)+' mm';
  if(k==='m105')return (v[0]+1)+'/4 · '+number(1000*v[1])+' ms';
  if(k==='m110')return t('Gate ','门 ')+(v[0]+1);
  if(k==='m112')return t('Gate ','门 ')+(v[0]+1)+' · '+(v[1]?t('yes','测量'):t('skip','跳过'));
  if(k==='m116')return v[0]?t('yes','测量'):t('skip','跳过');
  if(k==='m85')return t('Started','已启动');
  if(k==='m118'||k==='m84'||k==='m81')return number(v[0]*1000)+' ms';
  if(k[0]==='m'&&Number(k.slice(1))>=96&&Number(k.slice(1))<=103)return (v[0]+1)+'/4 · M'+(v[1]+1)+' · '+number(v[2],5)+(k==='m103'?' N':'');
  if(['c95','c96','c97','a104','a105','a106','m91'].includes(k))return 'M'+(v[0]+1)+' · '+fmt(v.slice(1),5);
  if(k==='c98')return 'M'+(v[0]+1)+' · '+number(v[v[0]+1])+' N';
  if(k==='c83'||k==='c91'||k==='c100'||k==='a112')return fmt(v)+' N';
  return fmt(v,v.length>3?3:5);
}
