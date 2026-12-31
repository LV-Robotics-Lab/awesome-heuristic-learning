
import {tracePanel} from '../trace-panel.js?v=survey4';
import {repo,sha,upstream} from './world.js';
import {fmt,verdict} from './readouts.js';
const remote=f=>'https://github.com/'+repo+'/blob/'+sha+'/'+f;
const local=f=>new URL('./'+f,import.meta.url).href;
const vec=(a,p=2)=>a.map(x=>fmt(x,p)).join('  ');
const set=(el,x)=>{if(el.textContent!==x)el.textContent=x};

function labels(t){
  const c='controller.js', body='body.js', r='robot_tools.py';
  // Every JS excerpt below is located in the loaded file. The original Python
  // line is a separate source comparison, never a simulated Python line trace.
  return {
    ready:[c,'yield* this.start();','tries.py',42,t('Initialize the scene','初始化场景'),t(
      'The controller settles for 250 physical steps, then prepares the same initial conditions as the original. The planner and controller read simulator state, without an RGB camera.',
      '先执行 250 个物理步让场景稳定，再准备原作相同的初始条件。规划与控制读取仿真状态，没有 RGB 摄像头输入。')],
    begin:[c,'const a=this.program[i];','tries.py',68,t('Read the next instruction','读取下一条指令'),t(
      'Native Python has already searched routes and solved inverse kinematics. Each instruction is a waypoint, jaw command or wait. Way 2 first requests the start pose again, adding a brake and hold. No measured joint states or actuator sequences are loaded.',
      '上游 Python 已完成路径搜索和逆运动学。指令包含路点、关节目标、夹爪命令与等待条件。方案 2 先再次请求起点姿态，多执行一次停车和等待。浏览器没有载入逐帧关节状态或电机序列。')],
    follow:[c,'const w=clamp(3*(this.aim',r,412,t('Steer from pose','根据姿态转向'),t(
      'Search up to 25 waypoints ahead and pick a near-term goal. Clearance from the original 3 cm grid limits speed. The current yaw rotates the command into the base frame.',
      '从实测姿态向前搜索最多 25 个路点，选取短期目标。原作 3 厘米网格的净空限制速度，当前偏航角把指令转换到底盘坐标系。')],
    creep:[c,'const v=Math.min(fast',r,431,t('Slide away','直线退离'),t(
      'A short lateral segment lets the arm withdraw without turning into furniture. The controller stops within 8 mm of the target.',
      '抬起后保持朝向侧移，避开柜体。距目标不足 8 毫米时结束微移。')],
    face:[c,'const e=turned(a-',r,447,t('Correct yaw','修正偏航'),t(
      'When the remaining yaw exceeds 0.01 rad the controller turns in place. This stop is only reached if a correction runs.',
      '当剩余偏航超过 0.01 弧度时原地修正。实际需要修正时才会进入这一步。')],
    back:[c,'while((this.far=Math.abs(distance)',r,1908,t('Back up','后退'),t(
      'Retreat after release. Travel distance, a new chassis contact or a timeout ends this move.',
      '松手后后退，达到目标距离、遇到新的底盘接触或超时就停止。')],
    send:[c,'this.sendTime=seconds',r,661,t('Synchronize joints','同步各轴'),t(
      'Recompute the duration and seven rates from the previous motor commands, the lift limit and the arm waypoint. This target is reached gradually.',
      '根据上一次电机指令、升降限速和当前关节目标，重算持续时间与七轴速率，再逐步逼近目标。')],
    lift:[c,'this.goal[8]=a.lift;this.rate[8]=a.speed',r,1626,t('Lift before clearing','先抬升再撤离'),t(
      'The planner supplied one safe lift and a short base motion. The lift changes at 0.12 m/s and the arm must keep holding the object.',
      '按预先规划的净空位置，以每秒 0.12 米改变升降高度，再短距离移动底盘。控制器同时检查耳机仍在手中。')],
    grip:[c,'const h=this.left;h.press=0',r,672,t('Set the gap','设定开度'),t(
      'The jaws open to 157 mm before reaching. During closure, pressure is computed from the 30 g mass and distance to the planned pinch point.',
      '伸臂前将开度设为 157 毫米。闭合时根据 30 克物体质量及其到规划夹持点的距离计算夹紧力。')],
    wedged:[body,'this.hard=this.wedged()',r,395,t('Check for a jam','检查阻挡'),t(
      'Every 20 ticks, contact forces above the base are projected into a tipping moment. A jam permits only motion away from the obstacle.',
      '每 20 步把机身上方的接触力换算成倾覆力矩。若出现卡滞，只允许反向退开。')],
    limits:[body,'this.v[0]=close',r,86,t('Limit acceleration','限制加速度'),t(
      'The forward, lateral and angular rates can change by at most 1.2, 1.2 and 5 units per second. Excess tilt blocks commands that worsen the lean.',
      '前进和横移加速度上限都是 1.2 米每二次方秒，角加速度上限为 5 弧度每二次方秒。倾斜过大时禁止进一步失衡。')],
    wheels:[body,'this.wheels();','fast.py',165,t('Steer four wheels','四轮转向'),t(
      'Each fork can face either way. Choose the closest legal angle, then reduce wheel speed until it lines up.',
      '每个舵轮都可以正转或反转，先选最近的可用舵角，再按当前方向的对齐程度降低轮速。')],
    motors:[body,'for(const i of this.motors)ctrl',r,90,t('Apply joint rates','递推关节指令'),t(
      'The lift and both six-axis arms approach their command targets by a bounded amount each tick.',
      '升降轴和两条六轴机械臂每个物理步都按各自速率向目标移动。')],
    fingers:[body,'this.left.step(m,d);','hand.py',73,t('Drive both hands','控制双手'),t(
      'The finger controller changes the gap gradually. During the pinch it uses motor stiffness and measured jaw positions to hold pressure.',
      '夹爪开度缓慢改变。闭合后根据电机刚度与实测指尖位置保持压力。')],
    near:[body,'if(n%50===0){this.near()',r,122,t('Update nearby bodies','更新近场物体'),t(
      'Every 0.1 s, update collision masks for awake objects and nearby sleeping groups. The original 695 bodies remain in MuJoCo.',
      '每 0.1 秒按 2.3 米距离更新碰撞掩码，把休眠接触组整体启用或停用。原场景的 695 个刚体都保留在 MuJoCo 中。')],
    burden:[body,'const extra=this.burden();',r,104,t('Feel the load','估计负载'),t(
      'While carrying, the object mass ramps into the compensation over half a second. The Jacobian at its centre of mass maps this force to the joints.',
      '抓住后用半秒渐进加入负载。用物体质心处的机械臂雅可比矩阵，把载荷换算为关节补偿。')],
    weight:[body,'this.ownWeight(extra);','robot.py',163,t('Compensate gravity','重力补偿'),t(
      'Add joint bias and load compensation within motor limits, then reduce the available force range accordingly.',
      '将关节偏置力和负载补偿合并，限幅后从可用电机力区间中扣除。')],
    physics:[body,'try{this.mj.mj_step',r,99,t('Integrate 2 ms','物理推进 2 毫秒'),t(
      'MuJoCo advances the full scene with slip correction. The jaws carry by contact and friction, without a weld. The displayed sensor pose follows the same sampling convention as native Python.',
      'MuJoCo 推进整个场景，使用三次滑移修正。两指依靠接触和摩擦抓持，未使用焊接约束。画面与原生 Python 按相同方式采样物体姿态。')],
    settle:[c,'this.still=this.motors.every',r,150,t('Wait for stability','等待稳定'),t(
      'The program normally waits for 60 stable ticks. It tests control error, jaw readiness and joint speeds. Timeout or excess lean can end the wait.',
      '通常要连续 60 步满足电机误差、夹爪到位与关节速度条件。超时或倾斜过大也会结束等待。')],
    press:[c,'this.left.press=this.jawForce',r,673,t('Hold pressure','保持夹紧力'),t(
      'Command the computed force for 0.4 seconds before checking actual jaw contact.',
      '先按算出的夹紧力保持 0.4 秒，再验证真实接触。')],
    grasp:[c,'this.grasp();yield',r,1546,t('Confirm hand contact','确认夹爪接触'),t(
      'At least one left-hand contact must involve the headphones. Store the object orientation as a reference for placement and begin load compensation.',
      '耳机必须与左手部件发生接触。记录此时的物体朝向，作为放置时的姿态基准，同时开始补偿负载。')],
    probe:[c,'this.stopDescent=this.stands();',r,2024,t('Probe for support','下探检查'),t(
      'At the end of a descent waypoint the live simulation is checked. Early support ends the downward approach.',
      '每完成一个下探路点就读取现场接触。如果提前出现支撑，随即结束下探。')],
    support:[c,'this.met=this.stands();',r,2075,t('Latch support','记录支撑判定'),t(
      'A contact outside the robot must penetrate slightly, with |normal Z| above 0.5. The result is saved before the 0.2 s wait and cannot be replaced by a later contact.',
      '至少一个非机器人触点需要间距为负且法线竖直分量绝对值大于 0.5。在等候 0.2 秒之前记录，后来触桌不会改变此次结果。')],
    let:[c,'this.release();yield',r,2025,t('Open by 30 mm','额外张开 30 毫米'),t(
      'Read the measured gap, add 30 mm and turn pressure off. Keep the released object awake for one second so it can fall.',
      '把实测开度增加 30 毫米，取消夹紧力。释放后让物体保持唤醒一秒，允许它在重力下落下。')],
    placement:[c,'this.landing=this.placement();',r,2028,t('Measure the landing','测量落点'),t(
      'The box centre must land within 80 mm horizontally. The bottom tolerance is 30 mm and relative up must be at least 0.87. The earlier support decision is still required.',
      '耳机碰撞盒中心的水平误差须在 80 毫米内，底面高度误差须在 30 毫米内，朝向点积至少 0.87。还要通过先前的支撑判定。')],
    score:[c,'const reason=this.aborted','tries.py',70,t('Check the whole move','验收整次动作'),t(
      'After the final wait, the base lean must remain within 0.08 and other loose objects must stay within the original displacement and tipping limits.',
      '最后再等半秒，核对机身倾斜量是否在 0.08 以内，并检查周围可动物体的位移和倾倒是否超限。')]
  };
}
function describe(x,s,t){
  const mm=v=>fmt(1000*v,1)+' mm';
  switch(x.op){
    case 'ready':return '695 '+t('bodies','刚体')+' · 250 '+t('ticks','步');
    case 'begin':return '#'+(x.cursor+1)+' · '+(s.action?.op||'');
    case 'follow':return 'P['+x.path+'] · '+fmt(x.far,3)+' m';
    case 'creep':case 'back':return mm(x.far);
    case 'face':return fmt(x.at[2],3)+' rad';
    case 'send':return fmt(x.sendTime,3)+' s · '+mm(x.lift);
    case 'lift':return mm(x.lift);
    case 'grip':return mm(x.goal);
    case 'wedged':return fmt(x.torque,3)+' N·m';
    case 'limits':return vec(x.v,3);
    case 'wheels':return vec([0,2,4,6].map(i=>x.ctrl[i]),2)+' rad/s';
    case 'motors':return mm(x.ctrl[8])+' · '+fmt(x.ctrl[10],3)+' rad';
    case 'fingers':return mm(x.now)+' → '+mm(x.goal);
    case 'near':return String(x.active)+' '+t('active','已启用');
    case 'burden':return fmt(x.felt*100,1)+'%';
    case 'weight':return fmt(x.weight,1)+' N · '+fmt(x.shoulder,2)+' N·m';
    case 'physics':return fmt(x.step*.002,3)+' s · '+x.ncon+' '+t('contacts','触点');
    case 'settle':return x.still+' / 60 · '+fmt(x.lean,4);
    case 'press':return fmt(x.press,1)+' N';
    case 'grasp':case 'let':return mm(x.gap);
    case 'probe':return x.touched?t('Supported','已有支撑'):t('No support','未检出支撑');
    case 'support':return 'met = '+x.met;
    case 'placement':return mm(s.landing?.offset||0);
    case 'score':return verdict(s,t);
  }
}
export function guide({$,all,t,signal,pretty,pause,inspect}){
  const spec=labels(t),keys=Object.keys(spec);
  const scroll=$('.scrollcode'),listing=$('.listing'),notes=$('.rv-guide'),raw=$('.rv-raw');
  const select=$('.rv-raw select'),pre=$('.rv-raw pre'),where=$('.rv-location'),out=$('.watch output');
  const requests=new Map(),source={},rows=[],cards=[],output=[];
  let s,mode='trace',focused='',shown=[],currentLine=0,request=0;
  const trace=tracePanel(scroll,t,(_line,i)=>inspect(s.rows[i].index),{signal,activeCall:true,
    note:t('These are real JavaScript calls in this control cycle. Pick an operation to inspect the exact pose and readings. Original opens the corresponding Python function.',
      '这里记录当前控制周期实际进入的 JavaScript 调用。点选操作可回到对应姿态和读数。原始代码栏提供相应的 Python 实现。')});
  function reveal(el,pad=0){
    if(!el||scroll.hidden||trace.expanded)return;
    const a=scroll.getBoundingClientRect(),b=el.getBoundingClientRect();
    if(b.top<a.top+pad||b.bottom>a.bottom-1)scroll.scrollTop+=b.top-a.top-scroll.clientHeight*.36;
  }
  async function show(file,pos){
    const n=++request;
    select.value=file;
    const py=file.endsWith('.py');
    $('.rv-raw a').href=(py?remote(file):local(file))+(pos?'#L'+pos:'');
    if(!source[file]){
      pre.textContent=t('Checking original SHA-256…','正在核验原始文件 SHA-256…');focused='';
      try{
        if(!requests.has(file))requests.set(file,upstream(file,signal));
        const b=await requests.get(file);
        source[file]=new TextDecoder().decode(b).trimEnd().split('\n');
      }catch(_){
        requests.delete(file);if(n===request)pre.textContent=t('Could not verify this file. Use the source link.','未能核验该文件，请打开源码链接。');
        return;
      }
    }
    if(n!==request||signal.aborted)return;
    if(focused!==file){
      focused=file;shown=[];currentLine=0;pre.replaceChildren();
      const fragment=document.createDocumentFragment();
      for(const [i,line] of source[file].entries()){
        const el=document.createElement('span');el.className='rv-srcrow';
        const count=document.createElement('i');count.textContent=i+1;
        const code=document.createElement('code');code.textContent=line||' ';
        el.append(count,code);fragment.append(el);shown.push(el);
      }
      pre.append(fragment);scroll.scrollTop=0;pre.scrollLeft=0;
    }
    shown[currentLine-1]?.classList.remove('rv-hot');
    currentLine=pos;
    if(pos){shown[pos-1]?.classList.add('rv-hot');reveal(shown[pos-1],44)}
  }
  async function init(){
    for(const file of ['controller.js','body.js']){
      const r=await fetch(local(file),{signal});
      if(!r.ok)throw Error('Missing JS source');
      source[file]=(await r.text()).trimEnd().split('\n');
    }
    for(const f of ['robot_tools.py','hand.py','robot.py','fast.py','tries.py','moves.py','controller.js','body.js']){
      select.add(new Option((f.endsWith('.py')?t('Original','原作'):t('Running','实跑'))+' · '+f,f));
    }
    for(const key of keys){
      const [file,needle,ref,ln,title,note]=spec[key];
      const lines=source[file],i=lines.findIndex(l=>l.includes(needle));
      if(i<0)throw Error('Cannot locate '+key+' in '+file);
      spec[key].line=i+1;
      const statement=lines[i].trim();
      const row=document.createElement('div');
      row.className='rv-row';row.dataset.op=key;row.dataset.pos=i+1;row.dataset.source=file;
      row.innerHTML='<button class="statement"><b>'+(i+1)+'</b><span class="rv-statement"><small>'+title+' <output></output></small><code></code></span></button>';
      row.querySelector('code').append(pretty(statement));
      row.firstChild.onclick=()=>{
        const hit=s?.rows.findLast(x=>x.op===key);
        if(hit){inspect(hit.index);return}
        pause();choose('raw',false);show(file,i+1);
      };
      listing.append(row);rows.push(row);output.push(row.querySelector('output'));
      const section=document.createElement('section');
      section.innerHTML='<h4>'+title+'</h4><p>'+note+'</p>'+
        '<button class="mp-source">'+file+' · L'+(i+1)+'</button><a target="_blank" rel="noopener noreferrer" href="'+
        remote(ref)+'#L'+ln+'">'+ref+' · L'+ln+' ↗</a>';
      section.querySelector('.mp-source').onclick=()=>{pause();choose('raw',false);show(file,i+1)};
      notes.append(section);cards.push(section);
    }
    const param=new URL(location.href).searchParams.get('view');
    choose(['raw','guide'].includes(param)?param:'trace');
  }
  function paint(next){
    if(!next)return;
    s=next;
    const seq=s.first+1,active=keys.indexOf(s.op),visited=[],values=[],ops=[];
    for(const x of s.rows){
      const line=keys.indexOf(x.op),value=describe(x,s,t);
      values[line]=value;visited[line]=seq;
      ops.push({line,sourceLine:spec[x.op].line,value,owner:x.owner,calls:x.calls});
    }
    rows.forEach((r,i)=>{
      r.classList.toggle('on',active===i);cards[i].classList.toggle('rv-hot',active===i);
      set(output[i],values[i]||'');
      r.firstChild.title=values[i]||t('Inspect the JS source','查看实跑源码');
    });
    const label=s.done?t('Result','结果'):'#'+s.step;
    trace.paint({trace:{seq,label,visited,ops,complete:s.done||s.op==='settle'||s.op==='physics'},line:active,values},mode==='trace',rows,-1);
    const [file,_,ref,ln,title]=spec[s.op];
    set($('.watch span'),title);set(out,values[active]);out.title=values[active];
    set(where,mode==='raw'?t('Trace','执行'):file+' L'+spec[s.op].line);
    if(mode==='trace')reveal(rows[active]);
    else if(mode==='guide')reveal(cards[active]);
    else show(ref,ln);
  }
  function choose(k,refresh=true){
    mode=k;$('.bench').dataset.mode=k;
    for(const b of all('[data-version]'))b.setAttribute('aria-pressed',String(b.dataset.version===k));
    listing.hidden=k!=='trace';notes.hidden=k!=='guide';raw.hidden=k!=='raw';
    trace.close();scroll.scrollTop=0;if(refresh)paint(s);
  }
  select.onchange=()=>{pause();show(select.value,0)};
  where.onclick=()=>{pause();if(mode==='raw')choose('trace');else{choose('raw',false);show(spec[s.op][0],spec[s.op].line)}};
  for(const b of all('[data-version]'))b.onclick=()=>{if(b.dataset.version!=='trace')pause();choose(b.dataset.version)};
  return {init,paint};
}
