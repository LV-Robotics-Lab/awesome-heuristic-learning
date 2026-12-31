import {tag} from '../program-view/view.js?v=step6';

const num=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'—';
const tuple=(a,n=1)=>a?.map(x=>num(x,n)).join('  ')??'—';

export function actionName(s,t){
  const p=s.phase,letter='JEPA'[s.glyph]||'';
  return ({
    scan:t('Ready to scan','就位拍摄'),noise:t('Perturb the depth','扰动深度'),
    level:t('Estimate the tabletop','估计桌面偏差'),image:t('Wrist depth','腕部深度'),
    mask:t('Find letter tops','提取字块顶面'),fit:t('Fit','拟合')+' '+letter,
    goal:t('Test the stop rule','判断是否停推'),
    rank:s.escape?t('Look for a way out','尝试脱困'):t('Score pushes','比较推法')+' '+letter,
    decision:s.move?t('Push ','选择推 ')+'JEPA'[s.move[0]]:t('Stop and check','停推并验收'),
    stroke:t('Build the stroke','规划推杆路径'),ik:t('Solve six angles','求六轴角度'),
    motion:[
      t('Approach','移至上方'),t('Lower','下降'),t('Push','推动'),t('Lift','抬起'),
      t('Return for a scan','回到拍摄位'),t('Let the arm settle','等待稳定')
    ][s.segment||0],
    return:t('Measure again','重新观测'),hold:t('Hold for 0.5 s','保持 0.5 秒'),
    grade:s.done?(s.success?t('Pass','通过'):t('Failed','未通过')):t('Apply all limits','检查所有限值')
  })[p]||p;
}
export function reason(s,t){
  return ({
    'out of board':t('An edge crossed the board','字块越界'),
    'unresolved silhouette':t('Contour fit failed','轮廓拟合失败'),
    'no foreground or background':t('Empty or full mask','掩码为空或全满'),
    'insufficient table support':t('Not enough tabletop pixels','有效桌面像素不足'),
    'non-tip collision':t('Arm housing collision','非杆端部位碰撞'),
    'no move':t('No viable move','未找到可行推法'),
    'budget':t('80-push limit','用尽 80 推'),
    'hold':t('Hold outside tolerance','保持时超出容差'),
    'success':t('200 samples passed','200 拍均达标')
  })[s]||s;
}
function focus(box,el){
  if(!el)return;
  const a=box.getBoundingClientRect(),b=el.getBoundingClientRect();
  if(b.top<a.top+39||b.bottom>a.bottom-12)box.scrollTop+=b.top-a.top-box.clientHeight*.4;
}
function detail(s,t){
  if(s.done)return reason(s.reason,t);
  switch(s.phase){
    case 'scan':return '1024 × 768 · 46° · '+t('wrist','腕部');
    case 'noise':return '[b, sx, sy] = '+tuple(s.bias,2)+' mm';
    case 'level':return s.plane?'[b, sx, sy] ≈ '+tuple(s.plane,2)+' mm':'z ≈ b + sx·X + sy·Y';
    case 'mask':return '|z − 540| < 0.8 mm  ·  '+s.on.toLocaleString()+' px';
    case 'fit':return s.residual!=null?t('residual ','残差 ')+num(s.residual,3)+' px · '+t('limit 1.45','上限 1.45'):
      (s.match?.[0]||0)+' / 60 · Δ6°';
    case 'goal':return t('Worst estimate','估计最大误差')+'  '+num(Math.max(...s.dx))+' mm  '+num(Math.max(...s.da))+'°';
    case 'rank':return (s.rows??0).toLocaleString()+' '+t('candidates','条候选')+'  ·  '+t('best gain ','最佳收益 ')+num(s.gain);
    case 'decision':return s.move?'JEPA'[s.move[0]]+'   '+tuple(s.move.slice(1,3))+' → '+tuple(s.move.slice(3))+' mm':t('Enter hold','开始保持');
    case 'ik':return s.points+' × 6  ·  '+t('sampled joint angles','采样关节角');
    case 'stroke':return (s.segments||[]).join(' + ')+' '+t('steps','拍');
    case 'motion':case 'hold':return (s.k||0)+' / '+s.n+'  ·  '+t('Tip contacts','杆端接触')+' '+s.contacts;
    case 'grade':return s.hold?'Δh ≤ '+num(s.hold.max_height_error_mm,4)+' mm':reason(s.reason,t);
    default:return 't = '+num(s.time,4)+' s';
  }
}

export function inspector(panel,t,stop){
  const $=q=>panel.querySelector(q),box=$('.bench'),scroll=$('.scrollcode');
  const listing=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw'),pre=$('.rv-raw pre');
  const choice=$('.rv-rawbar select'),location=$('.rv-location'),tabs=[...panel.querySelectorAll('[data-version]')];
  const trace=tag(listing,'div','pj-program'),active=tag(trace,'div','pj-path'),path=tag(trace,'div','pj-calls');
  const observation=tag(trace,'div','pj-observe');
  const line=tag(trace,'button','pj-current'),caption=tag(line,'b',''),statement=tag(line,'code',''),values=tag(line,'span','');
  const subtitle=tag(trace,'h4','',t('Recent tests and returns','最近的分支与返回值'));
  const timeline=tag(trace,'div','pj-history');
  let files={},meta,shown='',place,mode='trace',current=null;
  function showRaw(file,pos){
    if(!files[file])return;
    if(shown!==file){
      shown=file;choice.value=file;pre.replaceChildren();
      const frag=document.createDocumentFragment();
      files[file].forEach((v,i)=>{
        const row=tag(frag,'span','rv-srcrow');
        tag(row,'i','',String(i+1));tag(row,'code','',v||' ');
      });
      pre.append(frag);
    }
    $('.rv-rawbar a').href='https://github.com/'+meta.repo+'/blob/'+meta.commit+'/'+file+(pos?'#L'+pos:'');
    for(const n of pre.querySelectorAll('.rv-hot'))n.classList.remove('rv-hot');
    if(pos&&pre.children[pos-1]){
      const row=pre.children[pos-1];row.classList.add('rv-hot');focus(scroll,row);
    }else scroll.scrollTop=0;
  }
  function set(key,anchor){
    mode=key;box.dataset.mode=key;
    for(const btn of tabs){
      btn.classList.toggle('on',btn.dataset.version===key);
      btn.setAttribute('aria-pressed',String(btn.dataset.version===key));
    }
    listing.hidden=key!=='trace';guide.hidden=key!=='guide';raw.hidden=key!=='raw';
    scroll.scrollTop=0;
    if(key==='raw'){stop();showRaw(...(anchor||place||['evaluate.py',50]))}
    if(current)paint(current);
  }
  const open=(file,n)=>set('raw',[file,n]);
  const hints=[
    [t('1 · Look before each push','1 · 每推一次，重新看'),
     t('The wrist scans from about 560 mm above the board. The four bodies are free. Only the six arm joints receive commands. Turn the 3D camera freely. The depth map always comes from the moving wrist.',
       '腕部回到约 560 毫米高的拍摄位。四个字块都是自由刚体，只有六个机械臂关节接受指令。可以旋转立体视角，识别程序始终使用腕部相机。'),'evaluate.py',56],
    [t('2 · Noise and correction','2 · 深度扰动与校正'),
     t('Raw adds an offset and two slopes, random noise, millimetre quantisation and 3% missing pixels. Level fits the table from depth alone and filters while preserving edges. Switch modes without changing the seed to keep the same layout.',
       '原始噪声模式加入整体偏差、两个方向的倾斜、随机噪声、毫米量化和 3% 缺失像素。校正模式从深度拟合桌面并做保边滤波。保留种子切换模式就能对照同一开局。'),'experiments/depth.py',35],
    [t('3 · Fit J, E, P and A','3 · 依次拟合四个字母'),
     t('Keep top faces within 0.8 mm of 540 mm. For each glyph compare 60 orientations, then refine the best five against the signed distance field. A residual above 1.45 pixels stops the trial. Mint strokes in the viewer are visual guides only.',
       '保留距离 540 毫米不足 0.8 毫米的顶面。每个字母比较 60 个方向，用有符号距离场细化前五名。残差超过 1.45 像素就中止。画面中的薄荷绿轮廓只作指引。'),'vision.py',77],
    [t('4 · Compare possible pushes','4 · 比较候选推法'),
     t('The author’s short two-axis simulations predict nine poses per push. There are 24,120 candidates across four letters. The live policy rotates them into the measured frame, rewards progress and room for neighbours, then checks swept areas. The gold arrow is the chosen stroke. The thin gold contour is the predicted endpoint.',
       '作者用双滑轨代理做短程仿真，每个候选预测九个位姿。四个字母合计 24,120 条。策略按实测姿态旋转候选，兼顾目标误差和邻近间距，再检查扫过的区域。金色箭头表示选中推法，金色细轮廓是预测终点。'),'policy.py',87],
    [t('5 · Staging and recovery','5 · 中间点与脱困'),
     t('A horizontal gap over 48 mm normally redirects the next target to y = 0. Direct disables that detour. If no action survives, the program tries y = 100 for pieces still far from their goal. Pose stress adds errors to the observation and varies friction and mass.',
       '横向距离超过 48 毫米通常先去 y = 0，直推模式取消这个中间点。没有可用动作时，策略会尝试把离目标较远的字块移到 y = 100。压力模式还会改变摩擦和质量，并扰动观测位姿。'),'policy.py',72],
    [t('6 · Contact and feedback','6 · 接触与反馈'),
     t('The arm approaches, lowers the pin, pushes, lifts and returns. Each 2.5 ms MuJoCo step receives new motor targets. The next image, taken after the stroke, determines the next action. The collision and board checks still run during fast forward.',
       '机械臂依次靠近、下落、推、抬起、返回。MuJoCo 每 2.5 毫秒收到新的关节目标。整次推完后拍摄新图，再决定下一推。快速运行也逐拍积分，保留碰撞和越界判断。'),'sim.py',143],
    [t('7 · The final half second','7 · 最后的半秒'),
     t('A close estimate, the 80-push limit or no remaining move triggers a hold. Across all 200 samples the true worst errors must stay within 8 mm, 8° yaw, 2° tilt and 0.8 mm height. True poses appear for evaluation only.',
       '估计已足够接近、用尽 80 推或没有可行动作时进入保持。200 拍内所有字块的最大真实误差必须同时满足平移 8 毫米、偏航 8°、倾斜 2°、高度 0.8 毫米的限制。真实位姿仅用于评估。'),'sim.py',191],
    [t('Source and reuse','原作与使用条件'),
     t('Runze Lv’s restricted source license requires the full notice. Do not send any code to Claude or use it to train Claude. The browser checks the pinned sources before running. Click a stack entry to inspect its original line.',
       'Runze Lv 的源代码许可要求保留完整声明，禁止将任何代码交给 Claude 或用于训练 Claude。浏览器在执行前核对固定提交的文件。点击调用栈中的一项可查看原行。'),'LICENSE',4]
  ];
  for(const [title,body,file,n] of hints){
    const section=tag(guide,'section','');
    tag(section,'h4','',title);tag(section,'p','',body);
    const btn=tag(section,'button','pj-source',file+' · '+n+' ↗');
    btn.onclick=()=>open(file,n);
  }
  choice.onchange=()=>open(choice.value,0);
  location.onclick=()=>mode==='raw'?set('trace'):open(...place);
  line.onclick=()=>open(...place);
  for(const b of tabs)b.onclick=()=>set(b.dataset.version);
  function ready(info){
    meta=info;
    files=Object.fromEntries(Object.entries(info.sources).map(([key,s])=>[key,s.split('\n')]));
    for(const key of ['evaluate.py','vision.py','policy.py','arm.py','sim.py','letters.py','primitives.py','experiments/depth.py','LICENSE']){
      const item=new Option(key,key);item.title='SHA-256 '+info.files[key].sha256;choice.add(item);
    }
    $(' .program-size').textContent='400 Hz';
  }
  function paint(s){
    current=s;
    const [file,name,n]=s.stack.at(-1);
    place=[file,n];box.dataset.file=file;box.dataset.line=n;
    location.textContent=mode==='raw'?t('Trace','返回'):file.split('/').at(-1)+' · '+n;
    $('.watch span').textContent=s.event==='tick'?t('Contact ticks','接触拍数'):t('Executed','已执行');
    $('.watch output').textContent=s.event==='tick'?String(s.contacts):'#'+s.serial+' · '+num(s.time,4)+' s';
    const hot=[['scan','image'],['level','noise'],['mask','fit'],['rank'],['goal','decision'],['stroke','ik','motion','return'],['hold','grade']].findIndex(a=>a.includes(s.phase));
    [...guide.children].forEach((node,j)=>node.classList.toggle('rv-hot',j===hot));
    if(mode!=='trace')return;
    active.textContent=actionName(s,t);
    observation.textContent=detail(s,t);
    path.replaceChildren();
    for(const [f,func,i] of s.stack){
      const b=tag(path,'button','',func);
      b.title=f+' · '+i;b.onclick=()=>open(f,i);
    }
    caption.textContent=file+' · '+n+'   '+(({enter:t('call','调用'),return:t('return','返回'),test:t('if','判断'),
      tick:t('integrate','积分'),match:t('template','模板')})[s.event]??'');
    if(s.event==='line'||s.event==='for')caption.textContent=file+' · '+n;
    statement.textContent=files[file][n-1].trim();
    values.textContent=s.values||detail(s,t);
    timeline.replaceChildren();
    subtitle.hidden=!s.history.length;
    for(const [f,fn,i,kind,v] of [...s.history].reverse()){
      const b=tag(timeline,'button','');
      tag(b,'i','',String(i));tag(b,'code','',files[f][i-1].trim());tag(b,'span','',v);
      b.title=fn+' · '+f+' '+i+'\n'+v;
      b.onclick=()=>open(f,i);
    }
  }
  set('trace');
  return {ready,paint,set};
}
