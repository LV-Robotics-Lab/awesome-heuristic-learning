const fmt=(x,n=3)=>Number.isFinite(x)?x.toFixed(n):'—';
const num=n=>String(n+1).padStart(2,'0');
const src=key=>'src/'+key+'.py';
function node(parent,kind,css,text){
  const n=document.createElement(kind);if(css)n.className=css;
  if(text!==undefined)n.textContent=text;
  parent.appendChild(n);return n;
}
function focusRow(box,row){
  if(!row)return;
  const b=box.getBoundingClientRect(),r=row.getBoundingClientRect();
  if(r.top<b.top+42||r.bottom>b.bottom-20)box.scrollTop+=r.top-b.top-box.clientHeight*.44;
}
export function inspect(panel,t,stop){
  const $=s=>panel.querySelector(s),all=s=>Array.from(panel.querySelectorAll(s));
  const bench=$('.bench'),scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),choice=$('.rv-rawbar select'),pre=$('.rv-raw pre'),where=$('.rv-location');
  const dataButtons=all('[data-version]');
  const trace=node(listing,'div','dish-program'),path=node(trace,'div','dish-path');
  const stack=node(trace,'div','dish-stack'),numbers=node(trace,'div','dish-params');
  const calls=node(trace,'details','dish-calls'),summary=node(calls,'summary'),tree=node(calls,'div');
  trace.insertBefore(calls,stack);
  calls.addEventListener('toggle',()=>{if(calls.open){stop();scroll.scrollTop=0}});
  const inspectLine=node(trace,'div','dish-tracebuttons');
  const jump=node(inspectLine,'button','',t('Show command values','查看整组参数'));
  const loop=node(inspectLine,'button','',t('Contact model','接触计算'));
  let current=null,gm=null,source,rawKey,rawLines,mode='',index=20,sourceKey=null,callsKey=null;
  const sections=[
    [t('1 · From timing to two wrist paths','1 · 从节拍到双腕路径'),
     t('Each round takes a parameter set from commands.json. The program adjusts duration to the marked beats, solves both arms by inverse kinematics, then interpolates the knots. Plate centres are planned from the original stack pitch. There is no camera and no replanning from the eventual landings.',
       '每轮从 commands.json 读一组参数。程序按人工标记的节拍修正时长，通过逆运动学解双臂关节，再插值成逐拍目标。盘心按起始堆叠间距规划。控制器没有使用相机，也没有根据落点重新规划。'),'full_pauses',82],
    [t('2 · A fixed torso base, 69 motors','2 · 固定基座与 69 个电机'),
     t('The G1 contributes 29 joints. Each Wuji hand adds 20. The left thumb carries a rigid passive pick. All 26 dishes and the sponge are free bodies, with no motors. Seven bottom plates remain as reserve.',
       'G1 有 29 个关节，两只舞肌手各 20 个。左拇指有一片无动力的刚性薄片。26 只盘子和海绵均为无电机的自由刚体，底下 7 只盘子作垫底。'),'full_station',103],
    [t('3 · One actual motor update','3 · 一次真实的力矩计算'),
     t('At 1,800 Hz the program reads the joint state and bias forces, multiplies desired acceleration by the current mass matrix, then adds feedforward and position and velocity corrections. Select a drive below the robot to follow its values. Joint 20 may brake on the return.',
       '每秒 1,800 拍。读取关节状态与偏置力，计算当前质量矩阵乘目标加速度，叠加前馈项和位置、速度误差反馈。点机器人下方的电机可查看各项。回程时可能额外修正 20 号关节。'),'full_station',128],
    [t('4 · Sponge pressure changes the next command','4 · 海绵压力改变下一拍'),
     t('A wrist Jacobian maps a filtered contact load error back to the seven right-arm motors. The program clips joint torques before MuJoCo integrates. Only the active contact window updates the load estimate, using the previous estimate and solved pad forces across all plates. The left panel reports the current plate only.',
       '腕部雅可比矩阵把滤波后的接触载荷误差换算为右臂七个关节的力矩。程序限幅后由 MuJoCo 积分。接触反馈开启时才用上一拍估计和新解出的海绵对所有盘子的接触力更新载荷。左侧读数只看当前盘子。'),'full_station',134],
    [t('5 · What the dots and stains mean','5 · 触点和污迹'),
     t('Orange dots show loaded left-hand contacts and mint dots show contact with the sponge. The 141 × 141 estimate fades where upper-face pad contacts supply both pressure and tangential slip. It never feeds back into the motors. The model omits the separate water and deformable-foam rendering passes.',
       '橙点表示左手承载的接触，薄荷绿点表示海绵接触。上表面同时有压力和相对滑动时，141 × 141 网格里的污迹才会淡化。估计值不回传给控制器。水流和可变形泡沫属于另一次渲染，此处省略。'),'full_clean',59],
    [t('6 · Separate three outcomes','6 · 分开看三个结果'),
     t('An unsupported pinch must raise the dish by more than 3 mm. Release starts at the first of ten consecutive ticks clear of both hands, arms and sponge. Later contacts count even at zero load. Rear-bin placement uses the centre at the final step. The residue test precedes rinsing. Short-gap clearance is outside this check.',
       '夹持时要脱离其他支撑并抬升超过 3 毫米。连续 10 拍不碰双手、手臂或海绵，首拍记为离手。其后零载荷接触也计数。后槽判定使用末拍盘心，残留判定在冲水前。短暂间隙的空间距离未复测。'),'full_record',154],
    [t('7 · Read the trace','7 · 如何逐行查看'),
     t('Play groups real integration steps. Pause, then Step to stop after the next executed expression or branch. The clock advances only on mj_step2. Tap a live row for its original source. The first-plate controls hold one arm at its home pose or start by lifting the sponge clear.',
       '自动播放会合并多次真实积分。暂停后点单步，停在下一条实际执行的表达式或分支。只有 mj_step2 推进时钟。点击行可查原代码。首盘对照会固定一侧关节目标，或先抬起海绵。'),'full_record',39]
  ];
  sections.forEach(([title,body,key,line])=>{
    const section=node(guide,'section');
    node(section,'h4','',title);node(section,'p','',body);
    node(section,'button','dish-code-link',key+'.py L'+line+' ↗').onclick=()=>reveal(src(key),line);
  });
  const currentSource=()=>sourceKey||[src('full_record'),25];
  function showRaw(key,line){
    if(!source||!source.sources[key])return;
    if(rawKey!==key){
      rawKey=key;choice.value=key;rawLines=[];pre.replaceChildren();
      const frag=document.createDocumentFragment();
      source.sources[key].split('\n').forEach((v,i)=>{
        const row=node(frag,'span','rv-srcrow');rawLines[i+1]=row;
        node(row,'i','',String(i+1));node(row,'code','',v||' ');
      });
      pre.append(frag);
    }
    for(const r of pre.querySelectorAll('.rv-hot'))r.classList.remove('rv-hot');
    $('.rv-raw a').href='https://github.com/'+source.repo+'/blob/'+source.commit+'/'+source.root+'/'+key+(line?'#L'+line:'');
    if(line&&rawLines[line]){
      rawLines[line].classList.add('rv-hot');focusRow(scroll,rawLines[line]);
    }else scroll.scrollTop=0;
  }
  function reveal(key,line){stop();set('raw',false);showRaw(key,line)}
  function set(next,original=true){
    mode=next;bench.dataset.mode=mode;
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    for(const b of dataButtons){b.classList.toggle('on',b.dataset.version===mode);b.setAttribute('aria-pressed',String(b.dataset.version===mode))}
    scroll.scrollTop=0;
    if(mode==='raw'&&original){stop();showRaw(...currentSource())}
    if(where&&mode==='raw')where.textContent=t('Trace','返回');
    if(mode==='trace'&&current)paint(current,index,true);
  }
  choice.onchange=()=>reveal(choice.value,0);
  where.onclick=()=>mode==='raw'?set('trace'):reveal(...currentSource());
  for(const b of dataButtons)b.onclick=()=>set(b.dataset.version);
  jump.onclick=()=>{if(!current)return;const j=Math.max(0,Math.min(18,current.data.stage));
    const key='inputs/commands.json',lines=source.sources[key].split('\n');
    const n=lines.map((s,k)=>s.trim()==='{'?k+1:0).filter(Boolean);
    reveal(key,n[j]||1)};
  loop.onclick=()=>reveal(src('full_clean'),59);
  function ready(info,m){
    source=info;gm=m;
    for(const key of Object.keys(info.files)){
      const o=new Option(key,key);o.title='SHA-256 '+info.files[key].sha256;choice.add(o);
    }
    if(mode==='raw')showRaw(...currentSource());
  }
  function paint(frame,k,force=false){
    const prev=current?.data;
    current=frame;index=k;
    const f=frame.data,n=f.lines,plan=!n.length;
    const line=plan?(f.stage===-2?27:49):f.phase==='done'?(f.mode==='both'?60:58):f.lines.at(-1)===147?
      (n.includes(146)?146:n.includes(133)?133:142):n.at(-1);
    const key=plan||f.done?'full_record':'full_station';
    sourceKey=[src(key),line];bench.dataset.file=key+'.py';bench.dataset.line=line;
    where.textContent=mode==='raw'?t('Trace','返回'):key+'.py · '+line;
    const description=plan?t('IK solves','逆解次数'):t('Torque','关节力矩');
    $('.watch span').textContent=description;
    const j=frame.joints,V=i=>j[i*69+k],tq=i=>fmt(V(i))+' N·m';
    $('.watch output').textContent=plan?String(f.ik.length):'#'+k+'  '+tq(11);
    const anchor=f.done?5:plan?0:n.includes(146)||n.includes(139)?3:n.includes(142)&&f.contacts.length?4:2;
    for(const [i,s] of [...guide.querySelectorAll('section')].entries())s.classList.toggle('rv-hot',i===anchor);
    if(mode!=='trace')return;
    const stamp=f.stage+'/'+f.calls.length+'/'+f.mode;
    if(stamp!==callsKey||force){
      callsKey=stamp;
      const count=Object.values(f.calls).reduce((v,r)=>v+r[6],0);
      summary.textContent=t('Planner calls · ','本轮规划调用 · ')+count;
      tree.replaceChildren();
      for(const [a,b,c,d,e,h,mul] of f.calls){
        const r=node(tree,'button','',b+' → '+e+(mul===1?'':' × '+mul));
        r.title=a+'.py L'+c+' → '+d+'.py L'+h;
        node(r,'small','',a+' L'+c);r.onclick=()=>reveal(src(a),c);
      }
    }
    const seq=f.stage>=0&&f.stage<19?'#'+num(f.stage):f.stage===19?t('Tail','收尾'):t('Setup','准备');
    path.textContent=plan?'integrate → '+(f.stage===-2?'init_full':'programs')+'    '+seq:
      'integrate → robotstep    '+(f.tick+1).toLocaleString('en-US')+' / '+f.total.toLocaleString('en-US');
    const command=f.next_cmd;
    numbers.textContent=command?
      t('Input','输入')+' '+seq+'    grasp '+fmt(command.grasp,2)+'    lift '+fmt(command.lift*1000,1)+' mm    kp_force '+fmt(command.kp_force,2):
      t('Input','输入')+'    '+(f.stage===19?'pause()':f.stage===-1?'hold()':'station_model()')+'    '+(f.length||0)+' '+t('ticks','拍');
    stack.replaceChildren();
    const row=(file,i,name,result,hot=false,code=true)=>{
      const button=node(stack,'button','dish-live-line'+(hot?' hot':''));
      node(button,'span','',String(i));node(button,'b','',name);node(button,'small','',result);
      const raw=source.sources[src(file)]?.split('\n')[i-1]?.trim();
      if(raw&&code)node(button,'code','',raw);
      button.title=file+'.py L'+i+'\n'+(raw||'');
      button.onclick=()=>reveal(src(file),i);
      return button;
    };
    if(plan){
      const ik=f.ik;
      const side=k=>ik.filter(r=>r[0]===k).length;
      row('full_record',f.stage===-2?25:39,f.stage===-2?'station_model()':'programs()',
          f.stage===-2?t('69 drives · 27 free bodies','69 个电机 · 27 个自由刚体'):t('Round ','轮次 ')+seq);
      row(f.stage===19?'full_pauses':'full_drive',f.stage===19?3:88,t('Wrist targets','双腕规划'),side('left')+' L  /  '+side('right')+' R');
      row('contact_model',127,'reach → least_squares',ik.length+' '+t('solves','次求解'));
      row('full_record',line,f.stage===-2?'init_full':'markers.append',f.start+' / '+f.total,true);
    }else{
      const name=gm.joints[k].replace(/_joint$/,'');
      const signs={126:['mj_step1 · '+name,fmt(V(0))+' rad'],
        127:['mj_mulM',tq(8)],
        128:[t('Bias + feedforward + PD','偏置、前馈和误差反馈'),tq(9)],
        129:[t('Brake window','制动窗口'),String(f.tests[129])],
        131:['e, ev',t('Joint 20','关节 20')],
        132:[t('Return blend','回程混合比例'),fmt(f.scale)],
        133:[t('Brake joint 20','制动关节 20'),fmt(j[10*69+20])+' N·m'],
        134:[t('Force window','接触反馈窗口'),String(f.tests[134])],
        136:['wpose',t('Right wrist','右腕')],
        137:['mj_jac',t('3 × 231','3 × 231')],
        138:[t('Load error','载荷误差'),fmt(f.load-f.demand,2)+' N'],
        139:[t('Wrist correction','腕部修正'),fmt(f.wrench,2)+' N'],
        140:[t('Apply to drives 42–48','映射至 42–48 号'),tq(10)],
        141:[t('Bound 69 motors','69 维力矩限幅'),tq(11)],
        142:['mj_step2',fmt(f.n/1800,5)+' s'],
        143:[t('Refresh pressure','更新压力'),String(f.tests[143])],
        144:[t('Geom pairs','接触几何对'),t('Contact list','接触列表')],
        145:[t('Pad × dish','刷垫 × 餐盘'),t('Solver rows','约束行号')],
        146:[t('All plates · filtered','所有盘 · 滤波载荷'),fmt(f.load,1)+' → '+fmt(f.updated,1)+' N']};
      let hot;
      for(const i of n){
        if(!signs[i])continue;
        const r=row('full_station',i,...signs[i],line===i,true);
        if(i===line)hot=r;
      }
      if(f.done){
        const rear=f.ledger.filter(x=>x.rear).length;
        hot=row('full_record',line,t('Integration complete','完成全部积分'),
          f.mode==='both'?t('Rear ','后槽 ')+rear+'/19':f.total+' '+t('ticks','拍'),true);
      }
      if(hot&&!calls.open&&(force||line!==+stack.dataset.last||!prev?.lines.length))focusRow(scroll,hot);
      stack.dataset.last=line;
    }
    if(plan)scroll.scrollTop=0;
  }
  const wanted=new URLSearchParams(location.search).get('view');
  set(['raw','guide'].includes(wanted)?wanted:'trace');
  return {ready,paint,set,recenter(){if(mode==='trace'&&!calls.open)focusRow(scroll,stack.querySelector('.hot'))}};
}
