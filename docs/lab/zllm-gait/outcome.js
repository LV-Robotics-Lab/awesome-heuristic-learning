// Terminal numbers only. These fields are read by the inspector, never by
// the simulation worker. Names match evaluate.py.
const names={
  simulation_s:['Duration · s','时间 · s',3],distance_m:['Distance · m','位移 · m',3],
  measured_height_mm:['Estimate · mm','估计高度 · mm',1],hurdle_height_m:['Bar · m','栏高 · m',4],
  foot_margin_m:['Foot margin · m','脚部余量 · m',4],
  left_margin_m:['L foot gap · m','左脚余量 · m',4],right_margin_m:['R foot gap · m','右脚余量 · m',4],
  bar_contact_ticks:['Bar contacts','触栏拍数',0],
  switches:['Switches','走跑切换',0],walk_m_s:['Walk · m/s','步行 · m/s',3],
  run_m_s:['Run · m/s','跑步 · m/s',3],mean_speed_m_s:['Mean · m/s','均速 · m/s',3],
  gait_score:['Gait score','步态分数',2],gait_cycle_pass_ratio:['Cycles passed','周期通过率',3],
  standing_knee_deg:['Standing knee · °','站立膝角 · °',2],support_knee_deg:['Stance knee · °','支撑膝角 · °',2],
  support_hip_deg:['Stance hip · °','支撑髋角 · °',2],flight_count:['Flight count','腾空次数',0],
  left_landings:['Left landings','左脚着地',0],right_landings:['Right landings','右脚着地',0],
  median_flight_ms:['Median air · ms','腾空中位 · ms',2],flight_s:['Flight · s','腾空 · s',4],
  clearance_m:['Clearance · m','腾空高度 · m',4],hip_rise_m:['Hip rise · m','髋部抬升 · m',4],
  rotation_deg:['Rotation · °','转角 · °',2],peak_rotation_deg:['Peak · °','峰值角 · °',2],
  head_peak_force_n:['Head force · N','头部峰值 · N',2],head_impulse_ns:['Head · N·s','头部冲量 · N·s',4],
  wall_contact_s:['Wall · s','接触墙面 · s',4],stop_speed_m_s:['Stop · m/s','停止时 · m/s',3],
  peak_lateral_m:['Side drift · m','横移峰值 · m',3],max_tilt_deg:['Tilt · °','最大倾角 · °',2],
  peak_temp_c:['Winding · °C','最高温度 · °C',2],min_bus_v:['Bus min · V','最低电压 · V',3],
  energy_j:['Energy · J','能耗 · J',2],saturation_s:['Saturation · s','饱和时间 · s',4]
};
const secondary=['measured_height_mm','hurdle_height_m','foot_margin_m','bar_contact_ticks',
  'switches','walk_m_s','run_m_s','flight_s','clearance_m','rotation_deg','peak_rotation_deg',
  'head_peak_force_n','wall_contact_s','peak_temp_c'];
export function summary(m){
  const checks={...m.motion_checks},values={};
  for(const key of ['running_pass','transition_pass','gait_pass','posture_pass','motion_pass'])
    if(typeof m[key]==='boolean')checks[key]=m[key];
  function include(state,key){
    const x=state?.[key];
    if(key==='foot_margin_m'&&Array.isArray(x)){
      if(Number.isFinite(x[0]))values.left_margin_m=x[0];
      if(Number.isFinite(x[1]))values.right_margin_m=x[1];
    }
    if(key==='switches'&&Array.isArray(x))values[key]=x.length;
    else if(Number.isFinite(x))values[key]=x;
  }
  if(m.stages){
    for(const [k,s] of Object.entries(m.stages)){
      if(s?.start_s!=null)values[k+'.start_s']=s.start_s;
      for(const key of secondary)include(s?.metrics,key);
    }
  }else{
    for(const key of Object.keys(names))include(m,key);
  }
  const track=m.track?.sections;
  return {pass:m.success,x:m.distance_m,checks,values,
    ...(track&&{flights:Object.fromEntries(Object.entries(track).map(([name,a])=>[name,a.flight_count]))})};
}
export function measure(key,t){
  const stage=key.split('.')[0];
  const [en,zh,digits=3]=names[key]??({
    step:['Start hurdle · s','跨栏始于 · s'],auto:['Start route · s','走跑始于 · s'],
    jump:['Start jump · s','跳跃始于 · s'],roll:['Start roll · s','后滚始于 · s']
  })[stage]??[key,key];
  return {title:t(en,zh),digits};
}
