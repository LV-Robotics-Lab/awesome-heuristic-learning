// Read-only spectator measurements. Scene.finish() remains the sole scorer.
// Nothing measured here is ever handed to the policy or its sensors.
export function diagnosis(s,t){
  const v=s.verdict;
  if(!v)return [];
  if(v.error)return [t('Time or camera limit','时长或相机次数超限')];
  const flags=[];
  function need(test,note){if(!test)flags.push(note)}
  const upright=(k,axis,n)=>s.axis(k,axis)>n;
  const fmt=x=>x.toFixed(2);
  if('turn' in v){
    need(v.bimanual,t('Missing elevated dual grip','没有在空中同时夹牢'));
    need(Math.abs(v.turn-90)<5,t('Face angle ','顶层转角 ')+fmt(v.turn)+'°');
    need(upright('cube',8,.99)&&Math.abs(v.z-28.5)<2,t('Base postural error','底座未平放'));
    const [x,y]=s.xy('cube'),[p,q]=s.meta.poses.cube;
    const r=Math.hypot(x-p,y-q);
    need(r<10,t('Base drift ','底座偏移 ')+fmt(r)+' mm');
  }else if('black_z' in v){
    need(upright('cup',8,.99),t('Cup tilted','杯子倾斜'));
    for(const n of ['black','red']){
      const label=n==='black'?t('Black · ','黑笔 · '):t('Red · ','红笔 · ');
      const gap=Math.hypot(...s.local(n,'cup'));
      need(gap<26,label+t('radial gap ','距杯心 ')+fmt(gap)+' mm');
      need(s.z(n)>64&&s.z(n)<74,label+'z '+fmt(s.z(n))+' mm');
      need(upright(n,7,.96),label+t('axis ','竖直分量 ')+s.axis(n,7).toFixed(3)+' ≤ .96');
      need(s.lift[n]>155,label+t('peak ','最高 ')+fmt(s.lift[n])+' mm');
    }
  }else if('lid' in v){
    for(const n of ['bud','mate']){
      const label=n==='bud'?t('Moved · ','放入耳机 · '):t('Seated · ','原位耳机 · ');
      const [x,y]=s.local(n,'case');
      const xy=Math.max(Math.abs(x+(n==='bud'?15:-15)*v.mate_side),Math.abs(y));
      need(xy<2.5,label+t('slot error ','槽位偏差 ')+fmt(xy)+' mm');
      need(Math.abs(s.z(n)-(30+Math.sqrt(49-4.5**2)))<1,label+'z '+fmt(s.z(n))+' mm');
      need(upright(n,7,.99),label+t('tilt ','倾斜 ')+fmt(Math.acos(Math.max(-1,Math.min(1,s.axis(n,7))))*180/Math.PI)+'°');
    }
    need(s.lift.bud>60,t('Earbud lift too low','耳机抬升高度不足'));
    need(Math.abs(v.lid)<5,t('Lid ','盒盖 ')+fmt(v.lid)+'°');
  }else{
    for(const [i,k] of [...'JEPA'].entries()){
      const gap=Math.hypot(s.x(k)-(i*90-135),s.y(k)+75);
      const yaw=Math.abs(s.angle(k))*180/Math.PI;
      need(gap<5,k+' · '+fmt(gap)+' mm');
      need(yaw<5,k+' · '+fmt(yaw)+'°');
      need(s.lift[k]>50&&Math.abs(s.z(k)-6)<1&&upright(k,8,.99),k+t(' · lift / rest',' · 抬升或平放'));
    }
    if(s.meta.shift)need(s.shifts.length===2,t('Displacements ','移位次数 ')+s.shifts.length+'/2');
  }
  need(v.clear,t('Grippers still near props','夹爪尚未撤开'));
  need(v.stable,t('Scene still moving','尚未静止'));
  need(!v.warnings,t('MuJoCo warning','MuJoCo 警告'));
  return flags;
}

// Positive and negative outcomes use the same physical quantities.
// Show a limiting margin even on successful runs.
function margins(s,t,waits){
  const v=s.verdict;
  if('turn' in v){
    const [x,y]=s.xy('cube'),[a,b]=s.meta.poses.cube;
    return t('Base drift ','底座偏移 ')+Math.hypot(x-a,y-b).toFixed(2)+' mm · '+t('limit 10 mm','门限 10 毫米');
  }
  if('black_z' in v){
    return t('Axes · black / red ','竖直分量 · 黑 / 红 ')+['black','red'].map(k=>s.axis(k,7).toFixed(4)).join(' / ');
  }
  if('lid' in v){
    return t('Slot X / Y ','槽位横纵偏差 ')+v.x.toFixed(2)+' / '+v.y.toFixed(2)+' mm';
  }
  return t('Image waits ','因帧差等候 ')+waits+' · '+t('Outside moves ','外部移位 ')+s.shifts.length;
}
const labels={
  363:['Earbud','耳机'],379:['Cube','方块'],384:['Letters','拼字'],387:['Markers','插笔']
};
export function status(run,t){
  const {stepEvent:kind,lastLine:n,task,values,look,mask,action,motion,stroke,detected}=run.info();
  const s=run.scene;
  const name=task?t(...labels[task]):t('Identify task','判断任务');
  const camera=look?t(...[['Head','头部'],['Left wrist','左腕'],['Right wrist','右腕']][look.camera]):'';
  const time=s.steps;
  const route=name+(look?' · '+s.samples.length+' RGB':'');
  if(s.verdict){
    const issues=diagnosis(s,t);
    return [s.verdict.success?t('Passed','通过'):t('Missed','未通过'),
      issues.length?issues.join(' · '):margins(s,t,detected)];
  }
  if(!kind)return [t('Parked','已归位'),t('Waiting for 40 holds','先保持 40 步')];
  if(kind==='request')return [t('RGB request','请求图像'),['head','wrist0','wrist1'][run.info().request]];
  if(kind==='see')return [camera,'#'+look.serial+' · RGB 320 × 240'];
  if(kind==='carry')return [t('Outside hand','外来人手'),stroke[0]+' · '+s.shifts.length+'/2'];
  if(kind==='probe'){
    if(n===133)return [camera,t('Mask ','掩码 ')+mask.count+t(' pixels',' 个像素')];
    if(n===115)return [t('Normalize','归一化'),'RGB'[values[0]]+' · '+values[1]];
    if(n===554)return [t('Changed pixels','变化像素'),values[0]+(values[0]>140?' > 140':' ≤ 140')];
    if(n===559)return [t('Look again','再次观察'),t('Image changes ','画面变化 ')+detected];
    if(n===604)return ['JEPA'[values[0]]+' · '+(values[1]?t('Right','右臂'):t('Left','左臂')),
      t('Attempt ','尝试 ')+values[2]];
    if(labels[n])return [t('Visual decision','视觉判断'),name];
    if(n===196)return ['IK','q₁ '+values[0].toFixed(3)+' · q₂ '+values[1].toFixed(3)];
    if(n===533)return [t('Cube drift','方块偏移'),Math.hypot(...values).toFixed(2)+' mm'];
    if(n===434)return [t('Well pixels','槽位像素'),'L '+values[0]+' · R '+values[1]];
    if(n===750)return [t('Wrist points','腕部点数'),values[1]+' / 15'];
    if(n===624)return [t('Wrist points','腕部点数'),values[1]+' / 80'];
  }
  if(s.hand)return [t('Moving block ','移动字母 ')+s.hand.n,s.shifts.length+'/2 · '+route];
  if(!task&&time<40)return [t('Initial hold','初始保持'),time+' / 40'];
  if(motion&&action){
    const name=[t('Left','左臂'),t('Right','右臂'),t('Park','归位'),t('Hold','保持')][motion.arm];
    const phase=motion.k>motion.n||motion.n===0?t('Hold','保持'):name;
    const step=motion.k>motion.n||(motion.arm===3)?(motion.k-motion.n)+'/'+motion.hold:motion.k+'/'+motion.n;
    return [phase+' '+step,route];
  }
  return [name,t('Images ','图像 ')+s.samples.length];
}

export function readout(s,t,sight='live'){
  const last=s.verdict?[t('Result','结果'),s.verdict.success?t('Pass','通过'):t('Miss','未通过')]:
    [sight==='live'?t('Images','图像'):t('Replies','返回图像'),s.samples.length];
  const m=s.metrics(),mm=n=>n.toFixed(1)+' mm';
  if('deg' in m)return [[t('Max error','最大偏差'),mm(m.mm)],s.meta.shift?[t('Moves','移位'),m.shifts+'/2']:
    [t('Max yaw','最大角偏差'),m.deg.toFixed(1)+'°'],last];
  if('turn' in m)return [[t('Turn','顶层转角'),m.turn.toFixed(1)+'°'],
    [t('Dual hold','双爪夹持'),m.bimanual?'✓':'—'],last];
  if('lid' in m)return [[t('Lid','盒盖'),m.lid.toFixed(1)+'°'],
    [t('Tilt','耳机倾角'),m.lean.toFixed(1)+'°'],last];
  return [[t('Black','黑笔'),mm(m.black_z)],[t('Red','红笔'),mm(m.red_z)],last];
}
