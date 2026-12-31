
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
export const fmt=(n,p=2)=>Number(n).toFixed(p);
const mm=x=>fmt(1000*x,1)+' mm';
const v=(arr,p=3)=>arr.map(x=>fmt(x,p)).join('   ');
export function verdict(s,t){
  const k=s.result?.reason;
  return {
    '':t('Placed','放置通过'),unsupported:t('No support before release','松手前未感到支撑'),
    empty:t('Missed the object','未夹到耳机'),lost:t('Lost the grip','抓持丢失'),balance:t('Final lean too high','最终倾角超限'),
    fell:t('Landing out of bounds','落点或姿态超限'),upset:t('Another item moved','扰动其他物品'),
    lean:t('Too much lean','机身倾斜过大'),corridor:t('Left the planned corridor','超出规划走廊'),
    stalled:t('No progress','移动停滞'),jam:t('Blocked','发生阻挡')
  }[k]||t('Stopped','已中止');
}

export function hud({$,all,t,pause,signal}){
  const stage={
    start:t('Check start','检查起点'),approach:t('Approach shelf','驶向置物架'),open:t('Open jaws','张开夹爪'),
    reach:t('Reach around','伸臂绕到架前'),close:t('Pinch','夹住耳机'),lift:t('Lift clear','向上提离'),
    fold:t('Fold arm','收臂携带'),drive:t('Approach desk','驶向桌边'),place:t('Reach desk','伸臂入位'),
    land:t('Probe surface','下探桌面'),test:t('Check support','验支撑'),let:t('Release','松开夹爪'),
    retreat:t('Withdraw','撤回手臂'),score:t('Check pose','验收落点')
  };
  const panel=$('.mp-detail'), article=$('.mp-detail article');
  const mode=$('.mp-event'), visual=$('.mp-fallback'), metrics=all('[data-metric]');
  const yes=v=>v?t('Yes','有'):t('No','无');
  let key='',s,meta,flags={};
  const title=[t('Base and arm','底盘与机械臂'),t('How the gripper closes','夹爪怎样闭合'),
    t('Contact forces','接触力'),t('Why support matters','支撑判定')];
  const forces=()=>meta.jaws.map(b=>s.contacts.reduce((a,c)=>a+(c.body===b?Math.max(c.force,0):0),0));
  const contacts=()=>s.contacts.filter(c=>c.support);
  function rows(){
    const p=s.landing, grip=forces();
    if(key==='drive')return [
      [t('Waypoint program','原生规划指令'),Math.max(0,s.cursor+1)+' / '+meta.count],
      [t('Base X, Y, yaw','底盘 X、Y、朝向'),v(s.at)],
      [t('Base velocity (m/s, rad/s)','底盘速度 (m/s, rad/s)'),v(s.v)],
      [t('Wheel targets (rad/s)','四轮转速目标 (rad/s)'),v([0,2,4,6].map(i=>s.ctrl[i]),2)],
      [t('Steering (rad)','转向目标 (rad)'),v([1,3,5,7].map(i=>s.ctrl[i]),2)],
      [t('Actual lift / goal','升降实际值 / 目标值'),mm(s.actualLift)+' / '+mm(s.lift)],
      [t('Left arm commands (rad)','左臂指令 (rad)'),v(s.ctrl.slice(9,15),2)],
      [t('Left grip centre (m)','夹持中心 (m)'),v(s.hand)],
      [t('Objects in broad phase','近场碰撞刚体'),s.active],
      t('The native planner chose two routes and arm waypoints. This browser reads the base pose, finds the nearest route segment and steers every 2 ms. It waits for motion to settle before proceeding.',
        '原生规划器计算两段行驶路径和各个关节目标。浏览器每 2 毫秒读取底盘姿态，寻找最近路段并控制车轮。下一段动作何时开始由实际稳定时间决定。')];
    if(key==='gap')return [
      [t('Measured aperture','实测开度'),mm(s.gap)],[t('Moving reference','开度指令'),mm(s.now)],
      [t('Requested aperture','目标开度'),mm(s.goal)],[t('Requested pressure per jaw','单侧夹紧力目标'),fmt(s.press)+' N'],
      [t('Jaw actuators','两侧电机力'),v(s.forces,2)+' N'],
      [t('Holding state','控制器记为抓持'),yes(s.holding)],
      [t('Load compensation','负载补偿比例'),fmt(100*s.felt,1)+'%'],
      t('The gap is the sum of two simulated slide joints. After closing, the fingers press against a single 125 × 115 × 42 mm box. Contact and friction carry the object. No suction or weld is applied.',
        '开度是两个滑动关节位移之和。夹爪闭合后压住一只 125 × 115 × 42 毫米的盒状碰撞体。摩擦和接触力负责携带耳机，吸盘与焊接约束均未启用。')];
    if(key==='contact')return [
      [t('Jaw A / B normals','两爪法向力之和（各侧）'),v(grip,2)+' N'],
      [t('Hand contacts','手部触点数'),s.contacts.filter(c=>c.hand).length],
      [t('Upward contacts now','当前支撑触点数'),contacts().length],
      [t('Other headphone contacts','耳机其他触点数'),s.contacts.filter(c=>!c.hand&&!c.support).length],
      [t('All active world contacts','全场当前接触数'),s.ncon],
      [t('Greatest jaw penetration','夹爪最大接触深度'),mm(Math.max(0,...s.contacts.filter(c=>c.hand).map(c=>-c.dist)))],
      [t('Object body origin (m)','耳机刚体原点 (m)'),v(s.object)],
      t('Each orange dot is a contact with the hand. Green marks a support candidate. Jaw load is the mean of both sides’ summed normal forces from mj_contactForce. The five display meshes differ from the solid contact box. Close views hide nearby clutter. Toggle Collisions to see it.',
        '橙点表示手部接触，绿点表示有效支撑触点。夹持力读数先将 mj_contactForce 给出的法向力按左右夹爪分别求和，再取两侧均值。特写会隐去遮挡视线的杂物。外观由五片网格组成，可切换“碰撞体”查看真实接触盒。')];
    return [
      [t('Target (m)','目标点 (m)'),v(meta.target)],
      [t('Support contacts now','当前支撑触点'),contacts().length],
      [t('Deepest support','最深支撑接触'),contacts().length?fmt(Math.max(...contacts().map(c=>-1000*c.dist)),3)+' mm':'—'],
      [t('Pre-release decision','松手前支撑检查'),s.met===null?'—':yes(s.met)],
      [t('Planar error ≤ 80 mm','水平误差 ≤ 80 mm'),p?mm(p.offset):'—'],
      [t('Bottom error ≤ 30 mm','底面高度误差 ≤ 30 mm'),p?mm(Math.abs(p.dz)):'—'],
      [t('Relative up ≥ 0.87','姿态点积 ≥ 0.87'),p?fmt(p.upright,5):'—'],
      [t('End lean ≤ 0.08','最终倾斜量 ≤ 0.08'),s.done?fmt(s.result.lean,5):'—'],
      [t('Objects disturbed','其他物品受扰数'),s.done?s.result.disturbed:'—'],
      t('The program checks support, waits 0.2 s, then releases. A non-robot contact must have negative separation and |normal Z| > 0.5. Landing at the target cannot erase a failed check. Contacts can disappear again when bodies sleep.',
        '程序先检查支撑，等 0.2 秒再松手。支撑触点须来自机器人以外的物体，间距为负且法线竖直分量绝对值大于 0.5。即使最终落点合格，支撑检查失败也会判失败。刚体休眠后，当前接触数可能归零。')];
  }
  function draw(){
    if(!key||!s)return;
    const items=rows();
    article.replaceChildren();
    for(const x of items){
      const el=document.createElement(Array.isArray(x)?'div':'p');
      if(Array.isArray(x)){
        const name=document.createElement('span'),number=document.createElement('output');
        name.textContent=x[0];number.textContent=x[1];el.append(name,number);
      }else el.textContent=x;
      article.append(el);
    }
  }
  function close(){panel.hidden=true;key=''}
  for(const [i,b] of metrics.entries())b.onclick=()=>{
    pause();key=b.dataset.metric;panel.hidden=false;
    set($('.mp-detail strong'),title[i]);draw();$('.mp-close').focus({preventScroll:true});
  };
  $('.mp-close').onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close()}},{signal});
  function status(a){
    if(signal.aborted)return;
    Object.assign(flags,a);
    visual.hidden=false;
    if(flags.flat){
      set(visual,t('Top & side · joints, hand and headphones','俯视与侧视 · 关节、夹爪和耳机'));
      return;
    }
    let note='';
    if(flags.robot===false)note=t('Robot collision shapes','机器人碰撞体');
    if(!flags.headphones)note=flags.finished?t('Headphone collision box','耳机碰撞盒'):t('Loading display meshes','正在加载外观网格');
    else if(flags.finished&&flags.loaded<7)note=t('Some furniture uses collision shapes','部分家具显示碰撞体');
    set(visual,note);visual.hidden=!note;
  }
  function paint(next,info){
    s=next;meta=info;
    const fp=forces(), load=.5*(fp[0]+fp[1]);
    set($('.mp-time'),fmt(s.step*.002,3)+' s');
    set($('.mp-phase'),(s.done?t('Result','验收'):s.cursor<0?t('At start','起点'):stage[s.stage])||s.stage);
    const values=[fmt(s.distance,2)+' m',mm(s.gap),fmt(load,1)+' N',s.met===null?t('Pending','待判定'):s.met?t('Yes','有支撑'):t('No','无支撑')];
    metrics.forEach((b,i)=>set(b.lastChild,values[i]));
    metrics[3].dataset.outcome=s.met===null?'none':s.met?'yes':'no';
    mode.dataset.outcome=s.done?s.result.ok?'yes':'no':s.op==='support'?s.met?'yes':'no':'';
    const touching=s.contacts.filter(c=>c.hand).length,support=contacts().length;
    let note=t('Target ring · 80 mm','目标环 · 80 mm');
    if(s.done)note=verdict(s,t)+(s.landing?' · '+mm(s.landing.offset):'');
    else if(s.landing)note=t('Offset ','水平误差 ')+mm(s.landing.offset);
    else if(s.stage==='test'||s.op==='support')note=s.met===null?t('Check before release','准备检查支撑'):
      s.met?t('Support detected','检测到支撑'):t('No support detected','未检测到支撑');
    else if(touching||s.holding||s.stage==='land'||s.stage==='let'){
      note=t('Hand ','手部 ')+touching+'   '+t('Support ','支撑 ')+support;
    }else if(s.stage==='approach'||s.stage==='drive'){
      if(s.action?.P)note=t('Route ','路径 ')+(s.path+1)+' / '+s.action.P;
      else note=t('Braking','刹停');
    }else if(s.stage==='open'||s.stage==='reach'||s.stage==='close')note=t('Grip centre ','夹持中心 ')+
      mm(Math.hypot(...s.hand.map((a,i)=>a-s.object[i])));
    else if(s.stage==='retreat')note=t('Arm withdrawing','手臂回撤');
    if((touching||s.holding||s.stage==='land'||s.stage==='let')&&!s.done&&!s.landing&&s.stage!=='test'&&s.op!=='support'){
      mode.innerHTML='<em style="color:#ff9a58">●</em> '+t('Hand ','手部 ')+touching+'　<em style="color:#43daa2">●</em> '+t('Support ','支撑 ')+support;
    }else set(mode,note);
    for(const b of all('[data-jump]')){
      b.classList.toggle('mp-active',b.dataset.jump===s.op);
      b.classList.toggle('mp-reached',s.mark[b.dataset.jump]!=null);
      b.title=(s.mark[b.dataset.jump]==null?t('Compute to ','计算至'):t('Inspect ','回看'))+b.textContent.replace(' ↦','');
    }
    draw();
  }
  return {paint,status,close};
}
