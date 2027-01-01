import {view,tag} from '../program-view/view.js?v=novak1';
import {viewer} from './scene.js';
import {writing} from './paper.js';
import {home} from './archive.js';
import {order,address} from './source-map.js';
import {program,describe,list,n,millimetres} from './guide.js';

const task='hl-lab-handwriting';
function url(seed,cue='',revision=''){
  const u=new URL(location.href);
  if(seed===910000)u.searchParams.delete('inkSeed');else u.searchParams.set('inkSeed',seed);
  if(revision==='revised')u.searchParams.set('inkVersion','final');else u.searchParams.delete('inkVersion');
  if(cue)u.searchParams.set('inkAt',cue);else u.searchParams.delete('inkAt');
  history.replaceState(null,'',u);
}
function labels(t){
  return {
    begin:t('Find the pen','寻找笔'),thin:t('Thin the target','细化目标'),
    graph:t('Connect pixels','连接像素'),network:t('Join paths','连接路径'),order:t('Plan strokes','规划笔顺'),
    estimate:t('Locate the pen','定位笔'),move:t('Reach','接近'),carry:t('Move to paper','移到纸上'),
    lower:t('Open hand','张开手'),close:t('Pinch','捏合'),hold:t('Hold','握持'),
    lift:t('Lift','抬笔'),steady:t('Settle','稳定握姿'),approach:t('Descend','下降'),
    hover:t('Calibrate','校准'),trajectory:t('Plan motion','规划运动'),write:t('Write','书写'),
    mask:t('Measure ink','测量墨迹'),compare:t('Check glyphs','核对字样'),done:t('Score','评分')
  };
}

function header(t){
  return `<select class="ip-target" aria-label="${t('Target image','目标字样')}" disabled></select>
    <select class="ip-seed" aria-label="${t('Simulation seed','仿真种子')}" disabled></select>`;
}
function layout(t){
  return `<div class="ip-body">
    <div class="ip-pair" hidden>
      <div><button type="button" data-ink-rev="early">${t('First','初版')}</button><button type="button" data-ink-rev="revised">${t('Final','终版')}</button></div>
      <button type="button" class="ip-feedback">${t('Why did G fail?','G 为什么没过？')} ↗</button>
    </div>
    <div class="ip-room">
      <div class="ip-live">
        <canvas class="ip-world" aria-label="${t('Panda arm, Allegro hand, marker and paper','Panda 机械臂、Allegro 灵巧手、笔与纸面')}"></canvas>
        <div class="ip-badge"><b>${t('Finding pen','定位笔')}</b><span>0.000 s</span></div>
        <p class="ip-gl" hidden>${t('WebGL 2 is unavailable. The paper view still follows the simulated tip.','当前浏览器无法使用 WebGL 2，纸面仍显示仿真笔迹。')}</p>
        <button type="button" class="ip-reset">${t('Recenter','复位视角')}</button>
      </div>
      <div class="ip-rail">
        <div class="ip-paper">
          <select aria-label="${t('Inspect strokes','检查笔迹')}" class="ip-sheet">
            <option value="both">${t('Target + ink','字样与墨迹')}</option>
            <option value="paper">${t('Ink only','实际墨迹')}</option>
            <option value="plan">${t('Stroke plan','笔画规划')}</option>
          </select>
          <button type="button" class="ip-zoom" aria-label="${t('Enlarge paper','放大纸面')}" aria-expanded="false"><canvas class="ip-paperpic" width="400" height="300"></canvas></button>
          <small class="ip-caption"></small>
        </div>
        <div class="ip-sensors">
          <div><span>${t('Pen sample','笔位姿')}</span><b class="ip-pose">—</b></div>
          <div><span>${t('Grip','握持')}</span><b class="ip-grip">—</b></div>
          <div><span>${t('Nib force','笔尖力')}</span><b class="ip-force">—</b></div>
          <div><span>${t('Ink samples','墨迹点')}</span><b class="ip-count">0</b></div>
        </div>
      </div>
    </div>
    <div class="ip-line"><span class="ip-now"></span><strong class="ip-score"></strong></div>
    <div class="ip-actions">
      <select aria-label="${t('Inspection camera','观察相机')}" class="ip-camera">
        <option value="auto">${t('Auto view','自动视角')}</option>
        <option value="arm">${t('Whole arm','全景')}</option>
        <option value="grip">${t('Grip','握笔')}</option>
        <option value="paper">${t('Writing','书写')}</option>
        <option value="desk">${t('Overhead','俯视')}</option>
      </select>
      <select aria-label="${t('Run to a checkpoint','运行到指定步骤')}" class="ip-jump" disabled>
        <option value="">${t('Run to…','运行至…')}</option>
        <option value="plan">${t('Stroke plan','笔画规划')}</option>
        <option value="grasp">${t('Grasp','抓笔')}</option>
        <option value="lift">${t('Pickup check','提笔测试')}</option>
        <option value="align">${t('Pen offset','笔的位置偏移')}</option>
        <option value="split" hidden>${t('First change','首个差异')}</option>
        <option value="first">${t('First ink','首次落墨')}</option>
        <option value="second">${t('Next glyph','下个字')}</option>
        <option value="score">${t('Score','最终评分')}</option>
      </select>
      <button class="ip-info" type="button" disabled>${t('Signals','观测')}</button>
      <button class="ip-results" type="button" disabled>${t('Scores','成绩')}</button>
    </div>
    <section class="ip-detail" hidden>
      <div><strong class="ip-name"></strong><button type="button" class="ip-return">${t('Back','返回')}</button></div>
      <div class="ip-report"></div>
    </section>
  </div>`;
}

function summary(el,s,t,tab,proof,config){
  el.replaceChildren();
  const text=message=>tag(el,'p','',message);
  const line=(...fields)=>{
    const row=tag(el,'div','ip-item');
    for(const f of fields)tag(row,'span','',String(f));
  };
  if(!s){text(t('Waiting for the first observation.','等待首次观测。'));return}
  if(tab==='feedback'){
    const stats=proof?.paired?.find(row=>row.seed===config.seed);
    text(t('The first submission missed G in two Go Wild! starts. Too much of the ink lay outside the 2 mm tolerance. The author traced part of the problem to old camera samples surviving an occlusion.',
      '初版在「Go Wild!」的两个开局中都没写好 G，太多墨迹超出 2 毫米容差。作者排查发现，遮挡后仍在使用转握前的旧观测。'));
    text(t('The final program keeps only the last 1.2 seconds of samples and raises the first approach from 5.1 to 7.6 mm. It also revises the order of small marks and loops. Several changes landed together.',
      '终版只保留最近 1.2 秒的采样，首次移笔高度从 5.1 增至 7.6 毫米，同时调整了小点和闭环的笔顺。多处改动共同生效。'));
    if(stats){
      text(t('Development comparison','开发复盘')+' · #'+stats.seed+' · '+t('G precision','G 的精确率'));
      line(t('Run','运行'),t('First','初版'),t('Final','终版'),t('Need','阈值'));
      for(const [key,name] of [['native',t('Python','原生')],['chrome','Chrome']]){
        const pair=stats[key];
        line(name,...pair.map(d=>n(d.precision*100,1)+'%'),'75%');
      }
      const change=stats.chromeChange;
      text(t('The first command changed at tick ','第一处指令变化出现在第 ')+change.tick+t(' (',' 拍（')+n(change.seconds,2)+t(' s). Six Panda targets changed. Joint ',' 秒）。Panda 有 6 个关节的目标值变化，变化最大的是关节 ')+change.joint+t(' moved the most in the Chrome check.','。'));
      line('Panda '+change.joint, n(change.first,6),n(change.final,6),'rad');
      text(t('Python and Chrome agree on this tick. Select First change to inspect it in either program.','原生 Python 与 Chrome 的首个差异时刻相同。选择「首个差异」可以逐一查看两个版本。'));
    }
    text(t('These two development starts stay separate from the 140 trials of the frozen policy.','这两个是开发复盘开局，与终版的 140 次冻结测试分开统计。'));
    return;
  }
  if(tab==='measure'){
    const a=s.sensor,u=s.command,z=s.start.material,p=s.calibration;
    text(t('The policy reads joint angles at 100 Hz. The hand gets a fresh pen estimate only when both landmarks pass the visibility test.','策略以 100 Hz 读取关节角。两个标记点都通过可见性检查后，手才会获得新的笔位姿。'));
    line(t('Encoder tick','编码器采样'),a.tick,t('Camera tick','相机采样'),a.stamp??'—');
    if(a.pen){
      text(t('Pen in world coordinates · mm','笔的世界坐标 · 毫米')+'   '+list(millimetres(a.pen),2));
      text(t('Shaft direction','笔轴方向')+'   '+list(a.pen.slice(3),4));
    }else text(t('No visible pen in the delivered sample.','送达的这一帧看不到笔。'));
    if(s.relative)text(t('Last measured pen in the hand frame · mm','最近一次笔在手掌中的位置 · 毫米')+'   '+list(s.relative,2));
    if(p)text(t('Writing calibration','书写校准')+'   '+p.visible+t(' samples · ',' 帧 · ')+n(p.offset)+' mm · '+p.n+t(' ticks',' 拍'));
    text(t('Requested and measured angles · rad','目标与实测角度 · 弧度'));
    line(t('Joint','关节'),'q',t('Target','目标'),t('Error','角度差'));
    for(let k=0;k<23;k++){
      const label=k<7?'Panda '+(k+1):['FF','MF','RF','TH'][Math.floor((k-7)/4)]+' '+(1+(k-7)%4);
      line(label,n(a.q[k],4),n(u?.[k],4),n(u?.[k]-a.q[k],4));
    }
    text(t('FF, MF and RF identify the index, middle and ring fingers. TH identifies the thumb. The force readout and the following simulation parameters are for inspection only.','FF、MF 和 RF 分别代表食指、中指、无名指。TH 代表拇指。面板上的笔尖力与下方仿真参数仅供观察。'));
    line(t('Mass','质量'),n(z.mass*1000)+' g',t('Hand μ','手 μ'),n(z.hand_mu,3));
    line(t('Table μ','桌面 μ'),n(z.table_mu,3),t('Paper μ','纸面 μ'),n(z.paper_mu,3));
    return;
  }
  const r=s.done;
  if(!r){text(t('This trial is still running. Select Run to end for its score.','本次试验还在进行，点击「运行到结束」查看评分。'));return}
  text((r.success?t('Passed','通过'):r.reason)+' · '+n(r.score,4)+' / 100 · '+n(r.duration_s)+' s');
  const {image,grip,pressure,motion}=r.components;
  line(t('Image','字形'),n(image),'50%',n(.5*image));
  line(t('Grip','握笔'),n(grip),'20%',n(.2*grip));
  line(t('Pressure','压力'),n(pressure),'15%',n(.15*pressure));
  line(t('Motion','运动'),n(motion),'15%',n(.15*motion));
  text(t('To pass, each glyph needs at least 75% precision and recall within 2 mm. Ink area must stay below or equal to 2.5 times the target.','每个字符在 2 毫米容差内的精确率和召回率都要达到 75%，且墨迹面积不得超过目标的 2.5 倍。'));
  line(t('Glyph','字'),t('Precision','精确率'),t('Recall','召回率'),t('Area','面积比'));
  for(const g of r.glyphs)line((g.success?'✓ ':'× ')+g.char,n(g.precision*100,1)+'%',n(g.recall*100,1)+'%',n(g.area_ratio,2)+'×');
  text(t('Pen lifted','成功提笔')+' '+(r.lifted?'✓':'×')+' · '+t('Clean finish','收笔悬停')+' '+(r.pen_up?'✓':'×')+' · '+r.strokes+t(' contact fragments',' 段连续接触'));
}


function snapshot(previous,e,count,steps){
  const s={...previous,count};
  const k=e.kind;
  if(k==='begin'){s.start=e;s.blank=true}
  if(k==='begin'||k==='state')s.sensor=e;
  if(e.frame)s.frame=e.frame;
  if(e.skeleton)s.skeleton=e.skeleton;
  if(e.strokes)s.paths=e.strokes;
  if(e.command)s.command=e.command;
  if(steps[k])s.stage=k==='move'&&e.transfer?'carry':k;
  if(e.local)s.relative=e.local;
  if(k==='trajectory')s.calibration=e;
  if(k==='settle'){s.held=e.held;s.lifted=e.lifted}
  if(e.force!==undefined)s.force=e.force;
  if(e.tip)s.tip=e.tip;
  if(e.pixels)s.mask=e.pixels;
  if(e.result)s.done=e.result;
  return s;
}
function title(name,targets,t){
  const chars=targets[name].cells.map(a=>a[0]).join('');
  return chars+(name==='target'?t(' · ink',' · 字帖'):name==='kai'?t(' · Kai',' · 楷体'):'');
}
function playSequence(context,api,labels,proof){
  const {$,bench,signal,t}=api;
  $('.stage-head').prepend(context.digitPicker(task));
  const name=$('.ip-target'),seed=$('.ip-seed'),jump=$('.ip-jump'),camera=$('.ip-camera');
  const info=$('.ip-info'),result=$('.ip-results'),sheet=$('.ip-sheet'),reset=$('.ip-reset');
  const detail=$('.ip-detail'),back=$('.ip-return'),zoom=$('.ip-zoom'),report=$('.ip-report');
  const head=$('.ip-badge b'),clock=$('.ip-badge span'),action=$('.ip-now'),score=$('.ip-score');
  const pose=$('.ip-pose'),grip=$('.ip-grip'),pressure=$('.ip-force'),count=$('.ip-count');
  const body=$('.ip-body'),caption=$('.ip-caption');
  const ink=writing($('.ip-paperpic'));
  const camera3d=viewer($('.ip-world'),ink.plane,signal,()=>api.pause());
  if(!camera3d){
    $('.ip-gl').hidden=false;
    body.classList.add('ip-nogl');
    reset.disabled=camera.disabled=true;
  }
  let guide,early=false;
  const pair=$('.ip-pair'),story=$('.ip-feedback'),split=$('.ip-jump option[value="split"]');
  const versions=[...pair.querySelectorAll('[data-ink-rev]')];
  const hasPair=k=>k==='early'||k==='revised';
  const wanted=new URLSearchParams(location.search);
  const initial=wanted.get('inkAt')||'';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let targets,sources,s,current,frames=[],config,tab='',sourceText,lastWide=false;
  function toCue(k){
    const first=targets[name.value].cells[0][2];
    const divergence=proof?.paired?.find(row=>row.seed===+seed.value)?.chromeChange?.tick;
    const probes={
      split:e=>e.kind==='limits'&&e.tick===divergence,
      plan:e=>e.kind==='order',grasp:e=>e.kind==='close',
      lift:e=>e.kind==='settle'&&e.lifted,align:e=>e.kind==='trajectory',
      first:e=>e.kind==='ink',
      second:e=>e.dots?.some(([x])=>(x+.2)*1000>=first),
      score:e=>e.last
    };
    const check=Object.hasOwn(probes,k)&&probes[k];
    return check?(e=>check(e)||e.last):null;
  }
  function insert(group,id){
    name.value=hasPair(group)?'early':group;
    seed.replaceChildren();
    for(const n of targets[group].seeds)seed.add(new Option('#'+n,String(n)));
    seed.value=String(id);
    return {name:group,seed:id};
  }
  function select(k){
    const group=k??name.value;
    const n=targets[group].seeds.includes(+seed.value)?+seed.value:targets[group].seeds[0];
    url(n,'',group);api.start(insert(group,n));
  }
  function close(restore=false){
    detail.hidden=true;
    if(restore)(tab==='feedback'?story:tab==='measure'?info:result).focus({preventScroll:true});
    tab='';
  }
  function show(next){
    api.pause();tab=next;
    $('.ip-name').textContent=tab==='feedback'?t('Two development starts','两个开发开局'):tab==='measure'?t('Policy inputs and joint targets','策略输入和关节目标'):t('This trial','本次书写');
    detail.hidden=false;report.scrollTop=0;
    summary(report,s,t,tab,proof,config);
    back.focus({preventScroll:true});
  }
  function enlarge(enabled){
    body.classList.toggle('ip-wide',enabled);
    zoom.setAttribute('aria-expanded',String(enabled));
    zoom.setAttribute('aria-label',enabled?t('Reduce paper','缩小纸面'):t('Enlarge paper','放大纸面'));
    lastWide=enabled;
  }
  function render(force=false){
    if(!s||!current){
      head.textContent=t('Ready','已就绪');clock.textContent='0.000 s';
      score.textContent=caption.textContent='';action.textContent='Panda + Allegro';
      pose.textContent=grip.textContent=pressure.textContent='—';count.textContent='0';
      bench.dataset.tick='0';bench.dataset.step='';bench.dataset.ink='0';
      return;
    }
    const {stage,done}=s,dirty=ink.paint(s,sheet.value,force);
    const {tick,kind,sub}=current;
    camera3d?.paint(s,dirty);
    if(tab)summary(report,s,t,tab,proof,config);
    head.textContent=labels[stage];
    clock.textContent=n(sub*.002,3)+' s';
    grip.textContent=s.held?t('Held','握住'):t('Free','未握住');
    grip.classList.toggle('ip-ok',Boolean(s.held));
    const seen=s.sensor.stamp;
    pose.textContent=seen==null?t('Occluded','遮挡'):'#'+seen+' · '+(s.sensor.tick-seen)*10+' ms';
    pressure.textContent=n(s.force,3)+' N';
    count.textContent=s.count.toLocaleString('en');
    caption.textContent=sheet.value==='plan'?s.paths?s.paths.length+t(' paths',' 条路径'):t('Target','目标字样'):
      s.mask?t('Scoring mask','评分掩码'):s.count?t('Ink · 1 mm / px','墨迹 · 1 毫米 / 像素'):
      s.paths?t('Planned strokes','规划笔画'):s.skeleton?t('Thin strokes','笔画中线'):t('Target · 400 × 300','目标 · 400 × 300');
    const line=current.pos-1;
    action.textContent=done?(done.success?t('Passed','通过'):done.reason):
      guide[line][1]+' · '+current.value;
    score.textContent=done?n(done.score,3)+' / 100':'#'+tick+' / 6000';
    score.classList.toggle('ip-ok',Boolean(done?.success));
    score.classList.toggle('ip-fail',Boolean(done&&!done.success));
    result.disabled=!done;
    bench.dataset.tick=tick;bench.dataset.step=kind;bench.dataset.ink=s.count;
    if(done&&!api.playing()&&!force)url(config.seed,'score',config.name);
  }
  name.onchange=()=>select();
  seed.onchange=()=>select(config.name);
  story.onclick=()=>show('feedback');
  for(const button of versions)button.onclick=()=>{
    if(button.dataset.inkRev!==config.name)select(button.dataset.inkRev);
  };
  camera.onchange=reset.onclick=()=>camera3d?.set(camera.value);
  sheet.onchange=()=>render(true);
  zoom.onclick=()=>enlarge(!lastWide);
  info.onclick=()=>show('measure');
  result.onclick=()=>show('score');
  back.onclick=()=>close(true);
  body.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(tab){e.preventDefault();close(true)}
    else if(lastWide){e.preventDefault();enlarge(false);zoom.focus({preventScroll:true})}
  },{signal});
  jump.onchange=()=>{
    const cue=jump.value;
    jump.value='';
    const hit=toCue(cue);
    if(hit){close();url(config.seed,cue,config.name);api.seekTo(hit)}
  };
  return {
    files:response=>response.sources,
    ready(response){
      ({targets,sources}=response);
      sourceText=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.text.split('\n')]));
      const trial=Number(wanted.get('inkSeed'));
      let initialName=Object.keys(targets).find(k=>targets[k].seeds.includes(trial));
      if(hasPair(initialName)&&wanted.get('inkVersion')==='final')initialName='revised';
      for(const k of Object.keys(targets)){
        if(hasPair(k))continue;
        name.add(new Option(title(k,targets,t),k));
        if(k==='target')name.add(new Option(t('Go Wild! · Compare','Go Wild! · 对照'),'early'));
      }
      seed.disabled=name.disabled=jump.disabled=info.disabled=false;
      return initialName?insert(initialName,trial):insert('target',910000);
    },
    landmark(){return toCue(initial)||(reduced?e=>e.kind==='begin':null)},
    program(c){
      config=c;s=current=null;frames=[];early=c.name==='early';guide=program(t,early);
      pair.hidden=!hasPair(c.name);
      split.hidden=split.disabled=pair.hidden||!proof?.paired;
      for(const button of versions)button.setAttribute('aria-pressed',String(button.dataset.inkRev===c.name));
      close();ink.reset();camera3d?.clear();camera3d?.set(camera.value);
      result.disabled=true;
      if(!initial||bench.dataset.step)url(c.seed,'',c.name);
      return {file:early?'round1/plain.py':'plain.py',size:early?'7,328 B':'7,559 B',lines:guide};
    },
    sourceLine(pos){return address(order[pos-1],early)[1]},
    statement(pos,path){
      const [,a,b=a]=address(order[pos-1],early);
      return sourceText[path].slice(a-1,b).map(k=>k.trim()).join(' ');
    },
    value:e=>describe(e,t),
    received(e){
      if(frames.length!==e.idx)throw Error('Handwriting task lost its place');
      frames.push(snapshot(frames.at(-1),e,ink.add(e),labels));
      if(e.yieldFrame)e.delay=e.kind==='begin'?400:e.kind==='estimate'?260:
        ['thin','graph','network','order','mask','compare'].includes(e.kind)?310:
        e.firstDot||e.kind==='trajectory'?430:140;
    },
    paint(e){
      s=e?frames[e.idx]:null;current=e;
      if(tab&&api.playing())close();
      render();
    }
  };
}
export function play(context,style,bytes,proof){
  const {tr:t}=context;
  view(context,{
    id:task,worker:new URL('./worker.js',import.meta.url),boot:{bytes},style,link:home,
    top:header(t),html:layout(t),cycles:true,showInitial:true,followFiles:true,
    chunk:900,seekChunk:475,cyclesPerFrame:5,delay:18,
    loading:t('Starting Python, MuJoCo and the hand model…','正在启动 Python、MuJoCo 和手模型…'),
    note:t('The hand reads joint angles and a delayed estimate of the pen pose. Contact with paper leaves the blue marks. Drag to orbit.','手读取关节角和延迟送达的笔位姿估计。笔尖接触纸张才会出现蓝色墨迹。拖动可以旋转视角。'),
    traceNote:t('These are selected stops in the running Python program. Calls counts function entries and generator resumptions since the previous stop. A 10 ms command spans five 2 ms physics steps.','这里显示运行中 Python 程序的关键停点。调用面板统计上一停点后的函数进入与生成器恢复次数。每条 10 毫秒指令下有 5 个 2 毫秒的物理步。'),
    bind:api=>playSequence(context,api,labels(t),proof)
  });
}
