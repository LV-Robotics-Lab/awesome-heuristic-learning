import {repository,revision} from './manifest.js';
export const root='https://github.com/'+repository;
export const link=(file,line)=>root+'/blob/'+revision+'/'+file+(line?'#L'+line:'');
const policy='solution.py',runner='env/run.py',arm='env/robot.py';
const number=(x,n=3)=>x.toFixed(n);
const pair=([x,y],n=2)=>'('+number(x,n)+', '+number(y,n)+')';
const families=['direct','bank','combo','kick'];
const titles=(t)=>[t('Direct','直击'),t('Bank','红球反弹'),t('Combination','借黄球'),t('Kick','白球反弹')];

// Condensed labels for executed expressions. Byte ranges point into the
// verified five-line source, never a reconstructed copy.
export function program(t){
  const [direct,bank,combo,kick]=titles(t);
  const rows=[
    ['layout',runner,85,t('Set the table','摆球'),'layout(group, seed)  # 1000 × 500 RGB',
      t('The simulator places the balls from the seed. The policy receives only the corresponding losslessly stored top-camera image from native MuJoCo.',
        '仿真器按种子摆球。策略只接收原生 MuJoCo 俯视相机拍摄并无损保存的对应 RGB 图像。')],
    ['components',policy,5,t('Find bright regions','检测亮区'),'cv2.connectedComponentsWithStats(mask)',
      t('Threshold the red channel at 151. Round the centroid of each connected region to a pixel. Squares mark these initial estimates.',
        '取红色通道强度至少为 151 的像素，求各连通域的质心并取整。方框标记初步估计。'),[60,132]],
    ['centers',policy,5,t('Refine ball centers','细化球心'),'sorted(F(rgb, x, y) for x, y in pixels)',
      t('F identifies the color and weights a 31 × 31 patch for a finer position. The ordered list begins with white, then red. Policy coordinates span 2,000 × 1,000, twice the camera resolution.',
        'F 用颜色分类，再对 31 × 31 的邻域加权细化位置。排序后白球在前、红球其次。策略坐标范围为 2,000 × 1,000，是相机分辨率的两倍。'),[19,134]],
    ['direct',policy,5,direct,'T(red, yellow) → H(white, red, …)',
      t('T aims the red ball at a pocket. H tests a cue ball approach and calls R to estimate subsequent collision and scratch risks. Arrows show up to 20 top initial velocities in this family, brightest first.',
        'T 让红球瞄准袋口。H 检查白球的入射路径，递归调用 R 估计后续碰撞及白球落袋风险。箭头展示本类分数最高的至多 20 个初速度，最亮的是最高分。'),[137,210]],
    ['bank',policy,5,bank,'B(red, yellow) → H(white, red, …)',
      t('B estimates a cushion rebound for the red ball. H looks for a compatible white-ball strike.',
        'B 计算红球借库边反弹入袋的方案，H 寻找对应的白球击球方式。'),[211,380]],
    ['combo',policy,5,combo,'for ball in yellow: T, B → H → H',
      t('Try each yellow as an intermediate ball. Work back from the pocket to the red ball, then the yellow ball, then the cue ball.',
        '依次尝试用每颗黄球传力，从袋口反推红球、黄球和白球的击球路径。'),[381,602]],
    ['kick',policy,5,kick,'K(white, red, yellow)',
      t('Try a white-ball cushion rebound before contacting the red ball. A family can return no feasible velocity.',
        '尝试让白球先碰库边再撞红球。任一方案族都可能找不到可行的初速度。'),[603,611]],
    ['velocity',policy,5,t('Choose one velocity','选定初速度'),'max(candidates, key=score)',
      t('The highest scoring candidate fixes the shot. Image y increases downward. This is the final output of the 4,494-byte policy. The remaining code belongs to the environment.',
        '取评分最高方案的白球初速度，图像 y 轴向下。4,494 字节策略的决策到此结束，后续是环境的规划与控制程序。'),[619,656]],
    ['drive',runner,75,t('Set cue speed','计算球杆速度'),'drive = speed / 0.775',
      t('Start with a nominal speed transfer from cue to ball. The robot converts the image angle to the table frame.',
        '先按标称速度传递比例估算球杆速度，并把图像角度转换为球桌坐标系下的角度。')],
    ['fit',runner,76,t('Find a reach','搜索可达姿态'),'reach.find(model, centers, yaw, drive)',
      t('The arm planner uses the measured centers and tests inverse kinematics, clearance and joint torque limits. This is a planned impact time.',
        '机械臂规划器用图像测得的球心，检验逆运动学、碰撞间隙及关节力矩限制。此时显示计划击球时刻。')],
    ['transfer',runner,79,t('Estimate deflection','估计偏转'),'transfer(model, motion, yaw, pitch)',
      t('Estimate the lateral offset and speed transfer from the contact Jacobian and the robot mass matrix. The planner does not play a trial shot.',
        '利用接触点雅可比矩阵与机器人质量矩阵估计侧向偏转和速度传递比。规划器不会试打一杆。')],
    ['adjust',runner,80,t('Correct the aim','修正瞄准'),'reach.adjust(model, centers, …)',
      t('Try correcting speed and aim while keeping the same elbow configuration. If this fails, keep the first viable plan.',
        '保持肘部构型，尝试修正速度和角度。若修正不可行，则保留最初的可行方案。')],
    ['ready',arm,137,t('Plan the stroke','规划挥杆'),'time = min(step × 0.0005, end)',
      t('The robot starts from its parked posture. The reference time stops at the end of the motion. MuJoCo continues through 9.4 seconds.',
        '机械臂从停放姿态出发。轨迹结束后参考姿态保持不变，MuJoCo 继续模拟至 9.4 秒。')],
    ['step',arm,164,t('Joint feedback','关节反馈'),'robot.execute → mj_mulM → mj_step',
      t('Every 0.5 ms the controller reads joint angles and speeds, tracks the acceleration reference and sends seven torque commands. The bars show signed command relative to each actuator limit. Step advances one physical tick. Run groups ticks for display.',
        '每 0.5 毫秒读取关节角和角速度，跟踪加速度参考并发送七个力矩指令。条形图按各关节限值显示带符号的指令。单步前进一个物理步，连续运行时多步合并显示。')],
    ['contact',arm,182,t('New contact pair','新增接触对'),'contacts.setdefault(pair, time)',
      t('First time this pair appeared in MuJoCo. The simulator observes all contacts, including later rail rebounds. The policy receives no further image.',
        '记录这对物体在 MuJoCo 中的首次接触时刻。仿真器检测接触，包括之后的库边反弹。策略不会再获得图像。')],
    ['drop',arm,169,t('Ball below table','球低于台面'),'if height < −0.012: record_drop()',
      t('Every tenth tick the environment checks which centers have fallen 12 mm below the surface. The verdict uses the final positions.',
        '环境每十个物理步检查球心是否已低于台面 12 毫米。最终判定采用结束时的球心位置。')],
    ['done',arm,190,t('Evaluate shot','判定结果'),'red_only and tip_hit and safe and still',
      t('Success requires only the red ball sunk, tip-to-white contact, no forbidden contacts and white-ball speed below 0.0001 m/s before impact.',
        '成功要求仅红球落袋、杆头接触白球、没有违规接触，且击球前白球速度低于 0.0001 米/秒。')],
    ['unreachable',runner,92,t('Stop without a stroke','停止击球'),'if motion is None: stop',
      t('The environment cannot execute a missing or unreachable shot. No trajectory is fabricated.',
        '没有可行的击球方案时，环境会停止，不生成轨迹。')]
  ];
  return rows.map(([id,file,line,title,statement,note,range],index)=>({id,file,line,title,statement,note,index,range}));
}

const ball=(n,t)=>n===0?t('white','白球'):n===1?t('red','红球'):t('yellow ','黄球 ')+(n-1);
function label(name,t){
  if(name==='tip')return t('tip','杆头');
  if(name.startsWith('orb'))return ball(Number(name.slice(3)),t);
  if(name.startsWith('rail_'))return t('rail ','库边 ')+name.slice(5);
  return name;
}
const time=s=>s.toFixed(4)+' s';
function outcome(e,t){
  const sunk=e.sunk.map(v=>ball(v,t)).join(' + ')||t('none','无');
  return (e.ok?t('Success','成功'):t('Miss','未成功'))+' · '+t('Sunk ','落袋 ')+sunk;
}
export function evaluate(packet,prev,t,lines){
  const e={...packet};
  let id=e.kind,value='',metric='',cue='';
  if(id==='layout'){
    value=e.group+' · '+e.seed+' · '+t('1000 × 500 RGB','1000 × 500 RGB');
    metric=t('Goal · sink red only','目标 · 仅红球落袋');
  }else if(id==='components'){
    value=e.pixels.map(z=>pair(z,0)).join(' ');
    metric=e.pixels.length+t(' regions',' 个区域');
  }else if(id==='centers'){
    value=e.centers.map(z=>pair(z,1)).join(' ');
    metric=t('White ','白球 ')+pair(e.centers[0],1)+' · '+t('Red ','红球 ')+pair(e.centers[1],1);
  }else if(families.includes(id)){
    const top=e.options[0];
    e.best={...prev.best,[id]:top};
    value=metric=e.count+t(e.count===1?' candidate':' candidates',' 个候选');
    if(top){
      metric+=' · '+t('best ','最高分 ')+number(top[0],4);
      value=metric+' · '+pair(top.slice(1),4)+' m/s';
    }
  }else if(id==='velocity'){
    const hi=families.map(k=>prev.best[k]?.[0]??-Infinity);
    const i=hi.indexOf(Math.max(...hi)),best=prev.best[families[i]];
    const name=best&&best[1]===e.velocity[0]&&best[2]===e.velocity[1]?titles(t)[i]:t('Shot','击球');
    metric=name+' · '+number(Math.hypot(...e.velocity),4)+' m/s';
    value=name+' · '+pair(e.velocity,6)+' m/s';
  }else if(id==='drive'){
    value=metric=number(e.drive,4)+' m/s';
  }else if(id==='fit'||id==='adjust'){
    metric=e.viable?t('Plan ','计划 ')+time(e.hit):id==='fit'?t('No path','无路径'):t('Keep first plan','保留原方案');
    value=metric+(e.viable?' · '+t('slope ','斜率 ')+number(e.slope,4):'');
  }else if(id==='transfer'){
    metric=value=number(e.offset*180/Math.PI,4)+'° · '+t('ratio ','速度比 ')+number(e.ratio,4);
  }else if(id==='ready'){
    value=metric=e.steps.toLocaleString('en-US')+t(' ticks · 0.5 ms',' 步 · 0.5 毫秒');
  }else if(id==='step'){
    const fresh=e.contacts.slice(prev.contacts?.length||0);
    const dropped=Object.keys(e.dropped).filter(k=>!Object.hasOwn(prev.dropped||{},k));
    const names=fresh.map(([a,b])=>label(a,t)+' ↔ '+label(b,t));
    const fallen=dropped.map(k=>t('Below table · ','低于台面 · ')+ball(+k,t));
    const command=e.ctrl.reduce((j,v,k,a)=>Math.abs(v)>Math.abs(a[j])?k:j,0);
    if(names.length||fallen.length){
      id=names.length?'contact':'drop';
      metric=[...names,...fallen].join(' · ');value=metric+' · '+time(e.time);
      e.source=names.length?182:169;
    }else{
      metric=t('Tick ','步 ')+e.step.toLocaleString('en-US')+' / '+prev.steps.toLocaleString('en-US');
      value=time(e.time)+' · J'+(command+1)+' '+number(e.ctrl[command],2)+' N·m · '+number(e.speed[command],3)+' rad/s';
    }
    cue=e.ctrl.map((v,j)=>'J'+(j+1)+'  '+number(v,3)+' N·m   '+number(e.joints[j],4)+' rad   '+number(e.speed[j],4)+' rad/s').join('\n');
  }else if(id==='done'){
    metric=outcome(e,t);
    value=metric+' · '+t('peak ','峰值 ')+number(prev.peak,3)+' m/s · '+t('forbidden ','违规 ')+prev.bad.length;
  }else{
    metric=value=t('No executable plan','无可执行方案');
  }
  const row=lines[id];
  const calls=(e.calls||[]).map(([path,n])=>{
    const labels=[];
    for(let j=0;j<path.length;){
      let k=j+1;
      while(k<path.length&&path[k]===path[j])k++;
      labels.push(path[j]+(k-j>1?'['+(k-j)+']':''));
      j=k;
    }
    return {path:labels.join(' › '),n};
  });
  const owner=e.owner.join(' › ');
  for(const [name,n] of e.low||[]){
    if(id==='step'||id==='drop'||id==='contact'){
      calls.push({path:owner+' › '+name,n});
    }else if(!calls.some(c=>c.path.split(' › ').at(-1)===name))calls.push({path:'MuJoCo › '+name,n});
  }
  const state={...prev,...e};
  return {...e,state,metric,cue,value,line:row.index,id,owner,calls,title:row.title};
}
