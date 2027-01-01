import {tag} from '../program-view/view.js?v=novak1';
import {folders} from './lines.js';
import {suite} from './models.js';
import {f,vector,camera,phase,status,title} from './guide.js';
import {observer} from './scene.js';

export function update(last,e){
  const s={...last,e};
  if(e.packet){
    const p=s.packet=e.packet;
    if(p.phase)s.phase=p.phase;
    if(p.feedback)s.feedback=p.feedback;
    if(p.surface)s.surface=p.surface;
    if(p.spec)s.spec=p.spec;
    if(p.calibration)s.calibration=p.calibration;
    if(p.kind==='policy'||p.kind==='record'||p.kind==='error'){
      s.reads={};
      for(const c of p.trace||[])for(const [name,read] of Object.entries(c.reads||{})){
        (s.reads[name]??=[]).push({...read,file:c.file});
      }
    }
    if(p.kind==='policy')s.digests=[p.input_sha,p.action_sha,p.feedback.step_index];
    if(p.pose)s.pose=p.pose;
    if(p.state)s.state=p.state;
    if(p.n!=null)s.n=p.n;
    if(p.kind==='policy'||p.kind==='record')s.reader=p.read;
    if(p.estimate)s.estimate=p.estimate;
    if(p.kind!=='verified')s.action=p.action;
    if(p.report)s.report=p.report;
    if(p.images?.length){
      s.photos={...s.photos};
      for(const x of p.images){
        const photo={...x,n:p.n,stamp:p.feedback.cameras.find(c=>c.camera_id===x.camera)?.captured_at_s};
        s.photos[x.camera]=s.photo=photo;
      }
    }
  }
  return s;
}

function paintRGB(el,image){
  if(!image||el.dataset.sha===image.sha)return;
  const {rgb,w,h}=image;
  if(rgb.length!==w*h*3)throw Error('Incomplete RGB');
  const ctx=el.getContext('2d');el.width=w;el.height=h;
  const out=ctx.createImageData(w,h);
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
    out.data[j]=rgb[i];out.data[j+1]=rgb[i+1];out.data[j+2]=rgb[i+2];out.data[j+3]=255;
  }
  ctx.putImageData(out,0,0);el.dataset.sha=image.sha;
}

export function panel(api,files,trial,restart){
  const {$,all,t,signal,pause}=api,root=$('.bh-scroll'),scene=trial?null:observer($('.bh-world'),signal,pause);
  const next=$('.bh-next'),back=$('.bh-back'),view=$('.bh-view'),dots=$('.bh-dots');
  const gauge=$('.bh-gauge'),bar=$('.bh-gauge i'),banner=$('.bh-banner'),tagline=$('.bh-tag');
  const params=Object.fromEntries(Object.entries(folders).map(([k,v])=>[k,JSON.parse(files[v+'/parameters.json'].text)]));
  const cams=all('.bh-cameras button'),runs=new Map();
  let mode='view',selected=null,x=null,config,mark=false,info,lastScroll;
  const line=(text='')=>tag(root,'p','',text);
  const label=(text)=>tag(root,'h4','',text);
  function datum(k,v,parent=root){
    const row=tag(parent,'div','bh-kv');
    tag(row,'span','',k);
    tag(row,'code','',v);
    return row;
  }
  function link(k,n,label,parent=root){
    const node=tag(parent,'button','bh-link',label);
    node.title=k+' · L'+n;
    node.onclick=()=>{pause();api.detail(k,n)};
    return node;
  }
  function cameras(){
    for(const b of cams){
      const key=b.dataset.camera,p=x?.photos?.[key];
      b.disabled=!p;b.setAttribute('aria-pressed',Boolean(p&&(key===selected||!selected&&trial&&p===x.photo)));
      b.querySelector('span').textContent=camera(key,t)+(p?' · '+f(p.stamp,1)+' s':'');
      b.querySelector('canvas').hidden=!p;
      if(p)paintRGB(b.querySelector('canvas'),p);
    }
    const photo=selected?x?.photos?.[selected]:trial?x?.photo:null,el=$('.bh-photo');
    el.hidden=!photo;
    if(photo)paintRGB(el,photo);
    back.hidden=!selected;
    if(!trial){
      view.hidden=dots.hidden=!!photo;$('.bh-world').hidden=!!photo;
      if(!photo&&x?.pose)scene.display(x,x.surface);
    }
    const blank=$('.bh-placeholder');
    blank.hidden=!trial||!!photo;
    blank.textContent=t('Waiting for the first recorded image','等待记录中的第一幅图像');
    tagline.textContent=photo?camera(photo.camera,t)+' · '+photo.w+'×'+photo.h+' · '+f(photo.stamp,2)+' s':
      trial?'Trial 14 · '+t('Read only','只读'):suite.cases[config.index].label;
    $('.bh-shot').classList.toggle('has-rgb',!!photo);
  }
  function feedback(){
    const s=x?.state,o=x?.feedback,a=x?.action,p=x?.packet;
    const r=p?.report,done=!!x?.e.last;
    const decided=done?status(r,t):trial&&r?(r.exact?'SHA-256 =':'SHA-256 ≠'):null;
    $('.bh-phase').textContent=x?(x.n?'#'+x.n+' · ':'')+phase(x.phase,t):t('Preparing','准备中');
    $('.bh-time').textContent=trial?'r12 · '+(o?f(o.timestamp_s,2)+' s':'Trial 14'):
      s?f(s.t,3)+' s  ·  '+s.steps+' × 2 ms':'MuJoCo 3.6.0';
    banner.hidden=!done;
    if(done){
      banner.dataset.ok=r.passed?'yes':'no';banner.querySelector('b').textContent=decided;
      banner.querySelector('span').textContent=trial?r.exact_matches+' / '+r.steps_replayed:
        r.error?r.error+' · '+r.key:r.terminal_reason;
    }
    $('.bh-command').textContent=done?decided:title(a,t);
    let details=o?.previous_result?.stop_reason||o?.previous_result?.outcome||'';
    if(a?.kind==='grasp')details=f(a.width_m*1000,1)+' mm · '+f(a.effort_nm,1)+' Nm';
    else if(a?.position_m)details='XYZ '+vector(a.position_m,1000,0)+' mm';
    else if(a?.camera)details=camera(a.camera,t);
    else if(a?.reason)details=a.reason;
    $('.bh-feedback').textContent=done?(trial?t('Recorded inputs','记录输入'):r.error||r.terminal_action):details;
    gauge.querySelector('span').textContent=trial?t('Action','指令'):t('Lid angle','实际盖角');
    gauge.querySelector('b').textContent=trial?(x?.n||0)+' / 65':s?f(s.lid,1)+'°':'—';
    bar.style.width=Math.max(0,Math.min(100,(trial?(x?.n||0)/65:(s?.lid||0)/180)*100))+'%';
    if(done&&!trial)runs.set(config.index+'/'+config.version,r);
    next.textContent=trial?t('Check digests','比对摘要'):t('Run ','运行 ')+(config.version==='r13'?'r12':'r13');
    next.disabled=!info;
  }
  function sensors(){
    const s=x.state,o=x.feedback,a=x.action,b=x.estimate;
    label(t('Decision input','本次决策输入')+' · '+f(o?.timestamp_s,3)+' s');
    line(t('Measurements refresh at each reply. An image thumbnail keeps its own acquisition time.',
      '读数在动作回执处更新。缩略图显示各自的采集时间。'));
    if(o){
      datum(t('Observation index','观测下标'),String(o.step_index));
      datum('RGB',o.cameras.map(c=>camera(c.camera_id,t)).join(', ')||'—');
      datum('privileged_geometry',String(o.privileged_geometry));
      if(x.calibration){
        datum(t('Removed at reset','开局移除的位姿'),x.calibration.removed.join(' · '));
        link('hl/arena.py',574,t('Camera and arm calibration · ','相机与双臂标定 · ')+x.calibration.received.length);
      }
      if(x.reader)datum(t('Tracker input at last decision','最近决策交给估计器的相机'),
        x.reader.map(([k,id])=>camera(k,t)+' · '+id.slice(0,10)).join(', ')||t('No frame','无图像'));
      datum(t('Action budget left','剩余动作预算'),o.budget.calls_remaining+' · '+f(o.budget.remaining_s,1)+' s');
      for(const name of ['metal','piper']){
        const r=o[name];
        datum(name==='metal'?'Metal TCP':'PiPER TCP',vector(r.world_tool_position_m,1000)+' mm');
        datum(t('Jaw gap / torque','开度与力矩'),f(1000*r.gripper_opening_m,1)+' mm · '+f(r.gripper_effort_nm)+' Nm');
        datum(t('Tool load / J5','工具负载与 J5'),f(r.tool_force_norm_n)+' N · '+f(r.joint_effort_nm[4])+' Nm');
        datum(t('Telemetry age','读数延迟'),f(1000*r.telemetry_age_s,1)+' ms'+(r.stale?t(' · stale',' · 过期'):''));
        datum('q · rad',vector(r.joint_position_rad,1,3));
      }
    }
    if(b){
      label(t('Policy estimate','策略估计'));
      datum('XYZ',vector(b.box.position_m,1000)+' mm');
      datum(t('Angle / lower bound','盖角与下界'),f(b.angle)+'° · '+f(b.lower)+'°');
      datum(t('Latch / pose valid','锁扣与位姿可用性'),b.latch+' · '+b.box.valid);
      if(b.registration.length)datum(t('Registration','配准结果'),vector(b.registration,1,3));
      if(b.notes)line(b.notes);
    }
    if(Object.keys(x.reads||{}).length){
      label(t('Observed parameter reads','本次决策读取的参数'));
      line(t('Only literal lookups seen by the opcode tracer are listed. Dynamic keys are omitted.',
        '仅显示解释器捕获的字面量键读取。以表达式决定的键会略过。'));
      for(const [key,origins] of Object.entries(x.reads)){
        const row=datum(key,String(origins[0].value));
        const cell=row.querySelector('code');
        for(const origin of origins)for(const n of origin.lines)
          link(origin.file,n,origin.file.split('/').pop()+' L'+n,cell);
      }
    }
    if(a){
      label(t('Issued action','输出指令'));
      for(const [key,v] of Object.entries(a))if(v!=null&&v!==''&&(!Array.isArray(v)||v.length))
        datum(key,typeof v==='string'?v:JSON.stringify(v));
    }
    if(x.digests){
      label(t('Last decision · index ','上次决策下标 ')+x.digests[2]);
      datum(t('Observation SHA-256','观测 SHA-256'),x.digests[0]);
      datum(t('Action SHA-256','动作 SHA-256'),x.digests[1]);
    }
    if(!s)return;
    label(t('Evaluator only','仅供计分器读取')+' · '+f(s.t,3)+' s');
    datum(t('Box XYZ','盒子 XYZ'),vector(s.box,1000)+' mm');
    datum(t('Lid / latch flex','盖角与锁扣挠角'),f(s.lid)+'° · '+f(s.flex)+'°');
    datum(t('Wall compression / catch bow','盒壁压缩与锁舌挠度'),f(s.crush,3)+' mm · '+f(s.bow,3)+' mm');
    datum(t('Box tilt / peak','倾角与峰值'),f(s.tilt)+'° · '+f(s.peakTilt)+'°');
    datum(t('Maximum penetration','最大穿透'),f(s.penetration,4)+' mm');
    datum(t('Arm collisions / Metal–lid contact','双臂相撞与 Metal 触盖'),s.collisions+' / '+s.metalLid+' '+t('ticks','步'));
    datum(t('Peak open tilt / PiPER J5','开盖最大倾角与 PiPER J5 峰值'),f(s.peakOpening)+'° / '+f(s.peakLoad,3)+' Nm');
    datum('ctrl[0:14]',vector(s.ctrl,1,4));
    datum(t('Joint coordinates','关节坐标'),vector(s.joints,1,4));
    label(t('Contact pairs · speed / μ','接触对 · 滑速与摩擦系数'));
    for(const [name,v,mu] of s.pairs)datum(name,f(v*1000,3)+' mm/s · '+f(mu,3));
    datum(t('All contacts','全部接触'),String(s.ncon));
    if(x.packet.kind==='verdict'&&x.report?.criteria){
      label(t('Independent referee','独立判定'));
      const {criteria:c,metrics:m}=x.report;
      for(const k of ['C1_open_box','S_safe_and_valid','V_visual_proof'])datum(k,String(c[k]));
      datum(t('Proof cameras','有效图像来源'),m.valid_proof_cameras.map(k=>camera(k,t)).join(' · ')||'—');
      datum(t('Lid speed / box clearance','盖速与盒底间隙'),f(m.lid_vel_deg_s,3)+'°/s · '+f(m.sole_clearance_mm,3)+' mm');
      datum(t('Rack span in valid evidence','有效图像中架子跨度'),f(m.best_rack_span_px,1)+' px');
      datum('arm_lid_at_done',String(m.arm_lid_at_done));
      datum(t('Faults','异常'),x.report.faults.join(' · ')||'—');
    }
  }
  function calls(){
    label(t('This Python stop','本次 Python 停点')+' · '+x.e.key);
    line(t('Open a return or visited line in Original. Each entry shows the last visit on that path. Repeated entries include generator resumes.',
      '点击返回点或已执行行查看原文。每条路径显示末次进入的读数，次数含生成器恢复。'));
    const trace=x.packet.trace||[];
    const active=new Set(x.e.entries||[]),group=[...active,...trace.keys()].filter((v,i,a)=>a.indexOf(v)===i);
    if(!trace.length)line(t('This summary reports the preceding calls.','汇总显示此前各次调用的结果。'));
    for(const i of group){
      const c=trace[i];
      if(!active.has(i)&&group.indexOf(i)===active.size)label(t('Other calls in this sample','本次采样内的其他调用'));
      const item=tag(root,'div','bh-call'+(active.has(i)?' here':''));
      const path=c.file.split('/').pop()+' · '+c.name+'  ×'+c.n;
      link(c.file,c.line,path,item);
      if(c.caller[0]&&files[c.caller[0]])link(c.caller[0],c.caller[1],'← '+c.caller[2]+' L'+c.caller[1],item);
      tag(item,'small','',c.stack.join(' › '));
      const rows=tag(item,'div','bh-lines');
      for(const n of c.lines)link(c.file,n,''+n,rows);
      for(const [name,read] of Object.entries(c.reads||{}))
        tag(item,'small','',name+' = '+read.value+'  ×'+read.n);
      const values=Object.entries(c.values);
      if(values.length)tag(item,'code','',values.map(([k,v])=>k+'='+JSON.stringify(v)).join('   '));
    }
  }
  function compare(){
    const p=config.version,fileset=folders[p];
    if(trial){
      const r=x.report;
      label('Trial 14 · r12');
      line(t('The verifier consumes the logged observation at every step. Predictions never change the next camera image or the measured pose.',
        '每步都读取日志中的下一份观测。复算指令不会改变后续照片或测得的位姿。'));
      const path=new URL(location.href);
      if(info?.ledger)path.searchParams.delete('ledger');else path.searchParams.set('ledger','1');
      const more=tag(root,'a','bh-link',info?.ledger?t('Return to the 10 input photos','返回 10 幅决策图像核验'):
          t('Also check the Rust log and 250 photos from a local folder','从本机文件夹另核 Rust 日志及 250 幅照片'));
      more.href=path.href;
      const compare=new URL(location.href);
      compare.searchParams.set('rect',info?.rect?'411':'413');
      datum('minAreaRect',info?.rect?t('4.13.0 calipers','4.13.0 旋转卡壳'):t('Bundled OpenCV','内置 OpenCV')+' '+info?.versions?.opencv);
      const button=tag(root,'a','bh-link',info?.rect?t('Use the bundled OpenCV','使用内置 OpenCV'):
        t('Try OpenCV 4.13.0 calipers','对照 OpenCV 4.13.0 的旋转卡壳'));
      button.href=compare.href;
      const jpeg=new URL(location.href);
      jpeg.searchParams.set('jpeg',info?.turbo?'pillow':'turbo');
      datum('JPEG',info?.turbo?'libjpeg-turbo 3.1.3':'Pillow '+info?.versions?.pillow);
      const decode=tag(root,'a','bh-link',info?.turbo?t('Try the browser’s Pillow decoder','改用浏览器中的 Pillow 解码器'):
        t('Use libjpeg-turbo 3.1.3','改用 libjpeg-turbo 3.1.3'));
      decode.href=jpeg.href;
      line(t('Each switch reruns the same inputs. One changes JPEG decoding, the other the oriented rectangle calculation. Convex hulls still use the bundled OpenCV.',
        '每次切换都用同一组输入重新计算。两个选项分别调整 JPEG 解码和最小外接矩形。轮廓凸包仍用内置 OpenCV。'));
      line(t('The strict verdict uses the original canonical SHA-256 test. The 10⁻⁶ column is the author’s separate per-action tolerance diagnostic. It cannot change that verdict.',
        '严格结果采用原程序规范化后的 SHA-256 判定。10⁻⁶ 一栏使用作者另提供的逐动作误差检查，不改变严格结果。'));
      if(r?.steps_replayed){
        datum(t('Exact commands','指令完全一致'),r.exact_matches+' / '+r.steps_replayed);
        datum(t('Within 10⁻⁶','在 10⁻⁶ 以内'),r.detail.within_1e_minus_6+' / '+r.steps_replayed);
        datum(t('First discrepancy · index','首个差异下标'),r.detail.first??'—');
        datum(t('Peak numeric difference','最大数值差'),r.detail.peak.toExponential(4));
        datum(t('Discrete mismatches','离散字段不符的动作数'),String(r.detail.categorical));
        datum(t('Device log','设备日志'),info?.ledger?String(r.rust_log_entries):t('Not included','此模式不读取'));
        datum(t('Final rolling digest','最终累积摘要'),r.final_rolling_cmd_hash);
        datum(t('Policy','策略'),r.policy_sha256);
      }else if(r){
        datum(t('Exact','完全一致'),String(r.exact));
        datum(t('Within 10⁻⁶','在 10⁻⁶ 以内'),String(r.tolerant));
        for(const d of r.changes){
          datum(d.key,JSON.stringify(d.actual)+' ↔ '+JSON.stringify(d.logged)+(d.delta!=null?' · Δ '+d.delta.toExponential(3):''));
        }
        datum(t('Actual','复算'),r.actualHash);
        datum(t('Logged','日志'),r.expectedHash);
        datum(t('Call IDs','调用编号'),r.cids.join(', ')||'—');
        datum(t('Rolling digest','累积摘要'),r.chain);
        for(const [name,val] of Object.entries(r.expected))if(val!=null&&val!==''&&(!Array.isArray(val)||val.length))
          datum(name,JSON.stringify(val));
      }
      if(r?.errors?.length){
        label(t('Verifier messages','核验消息')+' · '+r.errors.length);
        for(const v of r.errors.slice(-3))line(v);
      }
    }else{
      label(suite.cases[config.index].label+' · seed '+suite.cases[config.index].seed);
      line(t('Each version starts from the same model and seed. The rows below remember runs completed here. v1 can ask for a pose removed in H1.5.',
        '每版都从相同模型和种子重新开始。下方保留本页已跑完的结果。v1 可能读取 H1.5 已移除的位姿。'));
      for(const release of ['r13','r12','v1']){
        const result=runs.get(config.index+'/'+release);
        const row=tag(root,'div','bh-result');
        tag(row,'b','',release);
        tag(row,'span','',result?status(result,t)+' · '+(result.error?result.key:f(result.metrics.lid_deg,1)+'° · '+result.terminal_reason):t('No local result','本页尚未跑完'));
        const start=tag(row,'button','',t('Run','实跑'));
        start.onclick=()=>{activate('view');restart(release,'end')};
      }
      const alt=new URL(location.href);
      alt.searchParams.set('rect',info?.rect?'411':'413');
      const method=tag(root,'a','bh-link',info?.rect?t('Compare minAreaRect with bundled OpenCV 4.11','对照内置 OpenCV 4.11 的最小外接矩形'):
        t('Compare minAreaRect with 4.13 calipers','对照 OpenCV 4.13 旋转卡壳'));
      method.href=alt.href;
      line(t('The comparison changes one vision operation and restarts the case. Camera rendering and contact dynamics can also differ by device.',
        '此对照只更改一项视觉运算并重开本局。图像渲染、接触物理也可能因设备而异。'));
      label(t('Compare starts','对照开局'));
      for(const [i,v,cue,reason] of [
        [14,'r13','unhook',t('Latch release','锁扣脱开')],
        [22,'r13','verdict',t('Check the evidence','核验图像')],
        [23,'r12','collision',t('Watch the arm contact','观察双臂接触')],
        [31,'r12','end',t('Inspect a platform difference','观察跨平台差异')],
        [37,'r13','end',t('Did the brace hold?','检查支撑是否维持')]]){
        const b=tag(root,'button','bh-case','#'+i+' · '+v+' · '+reason);
        b.onclick=()=>{activate('view');restart(v,cue,i)};
      }
    }
    const inputs=v=>Object.keys(params[v]).filter(k=>typeof params[v][k]==='number'||Array.isArray(params[v][k]));
    const keys=inputs(p),releases=trial?['r12']:['r13','r12','v1'];
    label(t('Published settings','发布参数')+' · '+keys.length);
    line(t('✓ marks a literal parameter read at the latest decision. Open Values for the source lines. Unmarked keys may be dynamic.',
      '✓ 表示最近一次决策中捕获到直接读取。数值页可跳至读取行。未勾选的参数也可能经动态键访问。'));
    link(fileset+'/parameters.json',1,fileset+'/parameters.json');
    datum(t('Parameter','参数'),trial?'r12':'r13   ·   r12   ·   v1');
    for(const k of new Set([...keys,...releases.flatMap(inputs)])){
      const numbers=releases.map(v=>JSON.stringify(params[v][k])??'—');
      const row=datum(k,numbers.join('   ·   '));
      if(new Set(numbers).size>1)row.classList.add('differs');
      const file=fileset+'/parameters.json';
      const n=files[file].text.split('\n').findIndex(line=>line.includes('"'+k+'"'))+1;
      if(n){
        row.querySelector('span').textContent='';
        const name=k+(x.reads?.[k]?' ✓':'');
        link(file,n,name,row.querySelector('span'));
      }
    }
    if(!trial&&x.spec){
      label(t('H1.5 · Evaluation settings','H1.5 · 评测环境设置'));
      line(t('These values initialize the arena. The policy is not given this record. Some fields apply only to other tasks.',
        '这份记录用于初始化环境，不会交给策略。部分字段仅适用于其他任务。'));
      for(const [k,v] of Object.entries(x.spec))datum(k,JSON.stringify(v));
    }
  }
  function show(s){
    x=s;
    feedback();
    if(mode==='view')cameras();
    else if(s){
      const sample=mode==='calls'?s.e:s.packet;
      if(lastScroll===sample)return;
      lastScroll=sample;
      const position=root.scrollTop;
      root.replaceChildren();
      if(mode==='calls')calls();else if(mode==='sensors')sensors();else compare();
      root.scrollTop=position;
    }else root.replaceChildren();
  }
  function activate(key){
    mode=key;root.hidden=key==='view';$('.bh-live').hidden=key!=='view';
    for(const b of all('.bh-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.tab===mode));
    if(key!=='view')pause();
    lastScroll=null;root.scrollTop=0;show(x);
  }
  for(const b of all('.bh-tabs button'))b.onclick=()=>activate(b.dataset.tab);
  for(const b of cams)b.onclick=()=>{pause();selected=b.dataset.camera;cameras()};
  back.onclick=()=>{selected=null;cameras()};
  if(!trial){
    view.onchange=()=>scene.choose(view.value);
    dots.onclick=()=>{mark=!mark;scene.mark(mark);dots.setAttribute('aria-pressed',String(mark))};
    scene.choose('auto');
  }
  next.onclick=()=>{
    if(trial)return activate('diff');
    activate('view');restart(config.version==='r13'?'r12':'r13','');
  };
  return {
    ready(v){info=v},
    boot(c){
      x=lastScroll=selected=null;config=c;
      scene?.reset();activate('view');
    },
    show
  };
}
