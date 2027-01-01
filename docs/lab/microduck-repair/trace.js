import {tag} from '../program-view/view.js';
import {project,tree,release} from './assets.js';
import {context,grading,fmt,put,link,app} from './ui.js';

const deg=x=>fmt(x*180/Math.PI)+'°';
const addr=f=>f==='motors'?app+'pack.py':tree+'src/duck_lab/'+f+'.py';
const title=s=>s.split('.').pop();
const list=(values,k=3)=>values.map(v=>fmt(v,k)).join(' ');
const cache=new WeakMap();
function events(f){
  if(!cache.has(f)){
    const lines=[...f.lines];
    f.ticks?.forEach((x,i)=>lines.splice(x.at+i,0,-1-i));
    cache.set(f,lines);
  }
  return cache.get(f);
}
export function length(f){return f?events(f).length:0}
export function solver(f,phase){
  if(!f?.ticks)return -1;
  return phase<0?3:f.ticks.findLastIndex((x,i)=>x.at+i<=phase);
}
export function stageAt(f,n){return n<0?-1:f.ticks[n].at+n}

export function pane(ctx,config,handlers){
  const {panel,tr:t,pretty}=ctx;
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),menu=$('.rv-raw select'),pre=$('.rv-raw pre'),href=$('.rv-raw a');
  const head=document.createElement('div');head.className='dr-linehead';scroll.before(head);
  const toggle=tag(head,'button','dr-side'),where=tag(head,'span'),calls=tag(head,'button','dr-calls');
  let mode='trace',open=false,action,side,selected,program,programs,file,code,cursor;
  const sources=Object.fromEntries(['sensors','bam_ctrl','v2/verifier','v2/worker','motors'].map(file=>
    [file,config.files[(file==='motors'?'':'duck_lab/')+file+'.py'].split('\n')]));
  const solveLine=1+sources['v2/verifier'].findIndex(x=>x.trim()==='mujoco.mj_step(model, data)');
  if(solveLine<1)throw Error('Missing mj_step line');
  const colors=new Map();
  function highlighted(s){
    if(!colors.has(s))colors.set(s,pretty(s));
    return colors.get(s).cloneNode(true);
  }
  const label=i=>i?t('Try ','第 ')+programs[i].selected+t('',' 版'):t('Frozen','原版');
  const key=n=>n?'repair':'frozen';
  const linesOf=id=>id===key(side)||id==='controller'?code:sources[id]||programs[1-side].source.split('\n');
  function rawFile(name,n){
    file=name;menu.value=name;
    href.href=name==='repair'?release:name==='frozen'?tree+'phase1/'+action.job+'.py':addr(name);
    href.textContent=name==='repair'?t('Release','发布包')+' ↗':name==='motors'?t('Build','构建')+' ↗':t('Source','源码')+' ↗';
    pre.replaceChildren();
    const controller=name==='repair'||name==='frozen';
    if(controller)tag(pre,'p','dr-hash','SHA-256 · '+programs[Number(name==='repair')].sha);
    else if(['v2/verifier','bam_ctrl','motors','v2/worker'].includes(name))
      tag(pre,'p','dr-hash',t('Browser adaptation · Open the source link for the full upstream code.','浏览器适配版 · 可通过上方链接查看原始文件。'));
    linesOf(name).forEach((row,i)=>{
      const h=tag(pre,'span','rv-srcrow');
      tag(h,'i','',i+1);tag(h,'code').append(highlighted(row));
      if(i+1===n)h.classList.add('rv-hot');
    });
    scroll.scrollTop=Math.max(0,(pre.querySelector('.rv-hot')?.offsetTop||0)-scroll.clientHeight*.38);
  }
  menu.onchange=()=>rawFile(menu.value);
  function explain(){
    const {env,job}=action;
    guide.replaceChildren();
    const note=(head,body)=>{tag(guide,'strong','',head);tag(guide,'p','',body)};
    note(t('What changed?','变化在哪里？'),context(env,t));
    if(programs[0].sha===programs[1].sha)
      note(t('No change was selected','保留了原版程序'),t('The selected file matches the frozen program byte for byte. Identical runs are expected.',
        '最终选中程序和原版的每一个字节相同，因此两边表现应一致。'));
    else if(env==='env_02'&&job==='walk')
      note(t('A one-time calibration','开局校准一次'),
        t('At set-down, find_mount combines a nominal gravity direction with a small correction from both legs. It bounds the angle correction to ±0.02 rad, then uses half of it. At every tick the stored rotation aligns gravity and gyro before estimating pitch, roll and turn rate.',
          '第一帧 find_mount 用两腿的读数微调预设重力方向。修正量先限在 ±0.02 弧度内，再取一半。之后每拍都用同一旋转矩阵校正重力和陀螺仪，再估计俯仰、横滚和转向速度。'));
    else if(env==='env_02'&&job==='ground_pick')
      note(t('Two offsets','两个常量'),t('The locked reach program subtracts 0.067 rad from pitch and 0.050 rad from roll.','锁定的低头程序把俯仰角减去 0.067 弧度，横滚角减去 0.050 弧度。'));
    else if(env==='env_02'&&job==='sit_stand')
      note(t('Remembering the offset','记住传感器偏差'),t('The controller keeps a pitch and roll bias in memory and subtracts both before balance control.','程序在内存中记录俯仰和横滚的偏差，平衡控制前先扣除这两项。'));
    note(t('What reaches the program?','程序可用的观测'),
      t('Every 20 ms, step receives gravity, angular velocity, 15 encoder angles and rates, the last targets, time and requested speed. It returns 15 target angles. The judge alone reads true position, orientation and contact forces.',
      '每 20 毫秒，step 收到重力方向、角速度、15 个关节的角度与角速度、上一拍目标、时间及期望速度。输出为 15 个目标角。只有评测器读取真实位置、朝向和接触力。'));
    note(t('Why does a leg move later?','为什么脚会晚动？'),
      t('Targets are clipped to joint limits. Each 5 ms solve draws a delay of 3 to 6 substeps. BAM computes voltage sag, torque and friction from the delayed target, then MuJoCo advances one step.',
        '关节目标先限幅。每次 5 毫秒求解都会抽取 3 到 6 个子步的延时。BAM 根据延迟的目标计算压降、转矩与摩擦，再交由 MuJoCo 推进一步。'));
    if(env==='env_02'&&job==='walk'&&action.seed===1000&&action.test==='nominal'){
      note(t('Compare the first tick','看第一拍'),
        t('At 0.000 s the torso pitch is 0.064°. The two programs estimate 4.071° and 0.025°. Their left ankle targets already differ, 0.326 and 0.185 rad. Reset and select Tick to see both estimates, then Calls to find the calibration.',
          '初始躯干俯仰 0.064°。两份程序的估计值分别为 4.071° 和 0.025°，左踝目标角随即变成 0.326 和 0.185 弧度。重置后选「一拍」比较两个估计，再选「调用」查看校准过程。'));
    }
    note(t('Scoring','通过规则'),grading(job,t));
    note(t('Reading a trace','如何读轨迹'),
      t('Play shows selected executed lines from the current tick. Calls lists instrumented Python functions and four MuJoCo solves. Select a row or use Step line to inspect the actual order, including repeated calls. A fallen robot stays at its final pose.',
        '运行时显示当前周期实际执行过的关键语句。调用列表记录插桩的 Python 函数和四次物理求解。点击语句或逐行执行可查看包含重复调用的实际顺序。跌倒侧停留在最后姿态。'));
    tag(guide,'p').innerHTML=link(project,t('Study','实验'))+' · '+link(release,t('Controllers','控制器'))+' · '+link(app+'README.md',t('Reproduction','复现'));
  }
  function setup(opts,pair,index){
    action=opts;programs=pair;side=index;selected=null;program=pair[index];cursor=null;
    code=program.source.split('\n');open=false;
    menu.replaceChildren(...[
      ['frozen','Phase 1 · '+opts.job+'.py'],['repair',label(1)+' · controller.py'],
      ...Object.keys(sources).map(k=>[k,k+'.py'+(k==='sensors'?'':t(' · browser',' · 浏览器'))])
    ].map(([v,s])=>new Option(s,v)));
    put(toggle,label(side)+' ⇄');
    toggle.title=t('Trace the other robot','切换到另一台机器人');
    toggle.dataset.lane=side;
    put($('.program-size'),'50 Hz');
    if(mode==='raw')rawFile(key(side));
    if(mode==='guide')explain();
  }
  function entry(f,catalog,i){
    const value=events(f)[i];
    if(value<0)return {i,key:'v2/verifier',fn:'mj_step',n:solveLine,line:sources['v2/verifier'][solveLine-1]};
    const [name,fn]=catalog[Math.floor(value/1000)];
    const n=value%1000;
    return {i,key:name,fn,n,line:linesOf(name)[n-1]};
  }
  function row(info,text='',active=false,depth=null){
    const button=tag(listing,'button','dr-row'+(active?' dr-active':''));
    button.dataset.event=info.i;
    button.title=(info.key==='controller'?'controller':info.key)+'.py · L'+info.n+' · '+info.fn;
    if(depth!=null){
      tag(button,'i','',info.n);
      tag(button,'code','',('  '.repeat(depth))+(depth?'↳ ':'')+info.fn+'()');
    }else{
      tag(button,'i','',info.n);
      tag(button,'code').append(highlighted(info.line.trim()));
    }
    if(text)tag(button,'small','',text);
  }
  function summary(f,cat){
    const e=events(f);
    const wanted=[];
    function pick(fn,pattern,value,last=false){
      const match=(raw,i)=>{
        if(raw<0||cat[Math.floor(raw/1000)][1]!==fn)return false;
        return pattern.test(entry(f,cat,i).line.trim());
      };
      const index=last?e.findLastIndex(match):e.findIndex(match);
      if(index>=0)wanted.push([index,value]);
    }
    if(f.verdict){
      const v=f.verdict;
      pick('judge',/^criteria,/,v.test_id);
      for(const [part,label] of [['speed','m/s'],['drift','°']]){
        const c=v.criteria.find(x=>x.name===(part==='speed'?'speed':'yaw_drift'));
        if(c)pick('_judge_walk',new RegExp('^'+part+' ='),fmt(c.value,3)+' '+label);
      }
      if(action.job==='sit_stand')pick('_judge_sit_stand',/^s =/,'3–4 s · 8–9 s');
      if(action.job==='ground_pick')pick('_judge_ground_pick',/^force =/,fmt(v.criteria.find(x=>x.name==='head_force')?.value,3)+' N');
      pick('judge',/^max_tilt =/,fmt(v.criteria.find(x=>x.name==='max_tilt')?.value)+'°');
      pick('judge',/^survived =/,v.aborted?t('Fell','跌倒'):t('Upright','站稳'));
      pick('judge',/^return TestVerdict/,v.passed?t('Pass','通过'):t('Fail','失败'));
    }else if(f.ticks){
      const v=f.values,b=f.ticks[3];
      pick('SensorReader.read_onboard',/^proj_g = proj_g/,list(f.obs.proj_gravity,2));
      pick('step',/find_mount\(/,t('Calibrate','校准'));
      pick('step',/^pitch\s*[-+]?=/,deg(v.pitch),true);
      pick('step',/^roll\s*[-+]?=/,deg(v.roll),true);
      if('stride' in v)pick('step',/^stride =/,fmt(v.stride*1000,1)+' mm');
      else pick('step',/^(ahead|now|target|plan|pose|goal)\s*=/,fmt(f.obs.t)+' s');
      pick('step',/^return\b/,'15 × rad',true);
      pick('BamCommandDelay.set_command',/self.command =/,'L4 · '+fmt(f.cmd[4],3));
      pick('BamCommandDelay.apply',/bam_ctrl.q_target\[/,b.lag*5+' ms',true);
      pick('MicroduckBamController.update',/self.mujoco_data.ctrl\[/,'L4 · '+fmt(b.torque[4],3)+' N·m',true);
      wanted.push([stageAt(f,3),fmt(b.pose.time,3)+' s']);
    }else{
      pick('SensorReader.read_external',/^trunk_pos =/,fmt(f.truth.z*100,2)+' cm');
      pick('SensorReader.read_external',/^true_tilt =/,fmt(f.truth.tilt)+'°');
    }
    return wanted.sort(([a],[b])=>a-b);
  }
  function draw(){
    if(!cursor)return;
    const {f,catalog,pos}=cursor;
    listing.replaceChildren();scroll.scrollTop=0;
    const c=$('.watch span'),v=$('.watch output'),loc=$('.rv-location');
    loc.disabled=true;selected=null;
    if(!f){
      put(where,t('Ready to run','准备运行'));put(c,t('Source','源码'));put(v,'controller.py');
      put(loc,t('Original','原始代码'));loc.disabled=false;
      put(calls,t('Calls','调用'));calls.disabled=true;
      const n=code.findIndex(line=>/^def step\(/.test(line));
      code.slice(n,n+11).forEach((line,i)=>{if(line.trim())row({n:n+i+1,key:'controller',fn:'step',line,i:-1})});
      return;
    }
    const listCalls=[...f.calls],seq=events(f),n=seq.length;
    calls.disabled=false;
    put(calls,open?t('Back','返回'):t('Calls · ','调用 · ')+(listCalls.length+(f.ticks?.length||0)));
    put(where,f.verdict?t('Judge','判分'):f.ticks?t('Tick ','周期 ')+Math.round(f.pose.time*50)+' · '+fmt(f.pose.time,3)+' s':t('Set-down','放置'));
    if(open){
      for(const [i,depth,k] of listCalls){
        const index=i+(f.ticks?.filter(m=>m.at<=i).length||0),[key,fn,n]=catalog[k];
        if(!seq.length||index>=seq.length)continue;
        row({i:index,key,fn,n},key,pos===index,depth);
      }
      for(let j=0;j<(f.ticks?.length||0);j++){
        const i=stageAt(f,j);
        row(entry(f,catalog,i),fmt(f.ticks[j].pose.time,3)+' s',pos===i,0);
      }
      const ordered=[...listing.children].sort((a,b)=>a.dataset.event-b.dataset.event);
      listing.replaceChildren(...ordered);
      put(c,t('Calls','调用'));put(v,t('Select a call to inspect its lines','选择函数查看执行语句'));put(loc,'');
      return;
    }
    if(pos>=0&&pos<n){
      selected=entry(f,catalog,pos);
      put(where,selected.fn+' · '+(pos+1)+' / '+n);
      for(let i=Math.max(0,pos-5);i<Math.min(n,pos+7);i++)row(entry(f,catalog,i),'',i===pos);
      put(c,'L'+selected.n);put(v,title(selected.fn)+'()');put(loc,selected.key+'.py ↗');loc.disabled=false;
    }else{
      const rows=summary(f,catalog);
      rows.forEach(([a,b],i)=>row(entry(f,catalog,a),b,i===rows.length-1));
      put(c,f.verdict?t('Score','分数'):t('Trace','轨迹'));
      put(v,f.verdict?fmt(f.verdict.score):n+t(' line events',' 次行事件'));
      put(loc,f.verdict?t('Inspect verdict','查看判分'):t('Inspect lines','查看执行行'));
      loc.disabled=n===0;
    }
  }
  function paint(f,catalog,pos){
    if(cursor?.f===f&&cursor?.pos===pos)return;
    cursor={f,catalog,pos};if(mode==='trace')draw();
  }
  function show(name){
    mode=name;
    if(mode!=='trace')handlers.pause();
    listing.hidden=mode!=='trace';raw.hidden=mode!=='raw';guide.hidden=mode!=='guide';
    head.hidden=mode!=='trace';scroll.scrollTop=0;
    for(const b of all('[data-version]')){
      const on=b.dataset.version===mode;
      b.classList.toggle('active',on);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
    }
    if(mode==='trace')draw();
    if(mode==='guide')explain();
    if(mode==='raw')rawFile(key(side));
  }
  listing.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    open=false;
    const i=Number(b.dataset.event);
    if(i<0){show('raw');rawFile(key(side),Number(b.querySelector('i').textContent));return}
    handlers.visit(i);
  };
  $('.rv-location').onclick=()=>{
    if(!cursor.f){show('raw');return}
    if(selected){
      const {key:file,n}=selected;show('raw');rawFile(file==='controller'?key(side):file,n);
    }else handlers.visit(0);
  };
  for(const b of all('[data-version]'))b.onclick=()=>show(b.dataset.version);
  toggle.onclick=()=>handlers.switchTo(1-side);
  calls.onclick=()=>{handlers.pause();open=!open;draw()};
  return {setup,paint,trace(){open=false;show('trace')}};
}
