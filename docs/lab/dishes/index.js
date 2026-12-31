import {mountFrame} from '../program-view/view.js?v=step6';
import {stage} from './scene.js';
import {inspect} from './inspect.js';
import {report} from './report.js';

const ref='https://github.com/Frank-ZY-Dou/Dynamics-Modeling/tree/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing';
const f=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
const label=n=>String(n).padStart(2,'0');
const scenarios=['both','left','right','raised'];
function layout(t){
  return {
    id:'g1-dishes',link:ref,style:new URL('./style.css',import.meta.url),
    top:'<strong class="dish-title">'+t('G1 · Dishwashing','G1 · 洗碗')+'</strong>'+
      '<select class="dish-condition" disabled aria-label="'+t('Motor intervention','手臂干预')+'">'+
        scenarios.map((k,i)=>'<option value="'+k+'">'+[
          t('19 dishes · Both arms','双臂 · 19 只盘子'),t('First · Park left','首盘 · 固定左臂'),
          t('First · Park right','首盘 · 固定右臂'),t('First · Raise sponge','首盘 · 抬起海绵')
        ][i]+'</option>').join('')+'</select>'+
      '<button class="dish-results" disabled>'+t('Results','核对')+' ↗</button>',
    html:'<div class="dish-live">'+
      '<div class="dish-window"><canvas class="dish-render" aria-label="'+t('MuJoCo robot and free dishes. Drag to orbit.','MuJoCo 机器人与自由餐盘。拖动旋转视角。')+'"></canvas>'+
        '<div class="dish-hud"><strong></strong><span></span></div>'+
        '<div class="dish-actions"><select aria-label="'+t('Camera','相机视角')+'">'+
         ['work','hand','follow','rear','full'].map((k,i)=>'<option value="'+k+'">'+[
           t('Sink','水槽'),t('Hands','近看双手'),t('Track dish','跟随盘子'),t('Overhead','俯视'),t('G1','全身')
         ][i]+'</option>').join('')+'</select>'+
         '<button class="dish-camera" aria-label="'+t('Reset camera','复位相机')+'">↺</button></div>'+
        '<button class="dish-event"></button>'+
        '<button class="dish-dots" aria-pressed="true">'+t('Contacts','接触点')+'</button>'+
      '</div>'+
      '<div class="dish-instruments">'+
        '<div class="dish-score"><span>'+t('Pinch','夹持')+' <b></b></span><span>'+t('Dish load','本盘海绵')+' <b></b></span>'+
          '<span>'+t('Film removed','污迹去除')+' <b></b></span></div>'+
        '<div class="dish-motors"><select aria-label="'+t('Inspect one of 69 drives','查看 69 个关节之一')+'"></select>'+
          '<canvas role="img" aria-label="'+t('Bounded torques of all 69 motors','69 个电机实际力矩')+'"></canvas>'+
          '<output></output></div></div>'+
      '<div class="dish-table" role="dialog" aria-modal="false" aria-label="'+t('Comparison','复测结果')+'" hidden>'+
        '<header><strong></strong><button aria-label="'+t('Close','关闭')+'">×</button></header><article></article></div>'+
    '</div>'
  };
}

function bars(canvas,values,k,ranges){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  const c=canvas.getContext('2d'),u=w/69;
  c.setTransform(scale,0,0,scale,0,0);
  c.clearRect(0,0,w,h);
  c.fillStyle='#55635f';c.fillRect(0,h/2,w,1);
  c.fillStyle='#ffb1733b';c.fillRect((k-.5)*u,0,2*u,h);
  for(let i=0;i<69;i++){
    const span=Math.max(Math.abs(ranges[i*2]),Math.abs(ranges[2*i+1]));
    const z=Number.isFinite(values[11*69+i])?values[11*69+i]/span:0;
    const height=Math.sign(z)*Math.max(z?1:0,Math.abs(z)*(h*.5-1));
    c.fillStyle=i===k?'#fff6dd':i<15?'#a9bac7':i<42?'#ff996d':'#70ddc8';
    c.fillRect(i*u+.3,h/2,Math.max(1,u-.7),-height);
  }
}
const loading=(t,phase,n=0)=>({
  sources:t('Checking author files','核验作者原件')+' · '+n,
  packages:t('Loading NumPy and SciPy…','正在载入 NumPy 和 SciPy…'),
  g1:t('Verified G1 model. Loading Python…','G1 模型校验通过，正在载入 Python…'),
  wasm:t('Loading the program and G1 model…','正在载入程序与 G1 模型…'),
  python:t('Loading G1 and Wuji hands…','正在载入 G1 与舞肌手模型…'),
  model:t('Preparing the 69 motors and 27 free bodies…','正在创建 69 个电机与 27 个自由刚体…'),
  plan:t('Compiling the scene and solving both wrists…','正在编译场景并求解双腕位置…')
})[phase];

export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s);
  const box=$('.bench'),wait=$('.rv-wait'),log=$('.dish-table'),controls=$('.dish-condition');
  const end=$('.rv-end'),toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select');
  const prev=$('.rv-prev'),seek=$('.rv-seek'),count=$('.rv-count'),result=$('.dish-results');
  const camera=$('.dish-actions select'),canvas=$('.dish-render'),points=$('.dish-dots'),status=$('.dish-event');
  const select=$('.dish-motors select'),meter=$('.dish-motors canvas'),torque=$('.dish-motors output');
  const enlarge=$('.enlarge'),clock=$('.dish-hud span'),title=$('.dish-hud strong');
  const [pinch,pad,film]=panel.querySelectorAll('.dish-score b');
  const query=new URL(location.href).searchParams,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initial=scenarios.includes(query.get('wash'))?query.get('wash'):'both';
  controls.value=initial;
  let info,model,viewer,renderTable,active=0,busy=true,ready=false,error=false;
  let photos=[],historyFrames=[],cursor=-1,mode=initial,showDots=true,pending=0;
  let target=0;
  let run=reduce||query.get('view')==='raw'?'':'auto',hold=false,joint=42;
  const current=()=>historyFrames[cursor], done=()=>!!current()?.data.done, review=()=>cursor<historyFrames.length-1;
  const pause=()=>{run='';hold=false;clearTimeout(pending);buttons()};
  const program=inspect(panel,t,()=>{pause();hold=busy});
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const reference=fetch(new URL('./native.json',import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null);
  const clearWait=()=>{wait.hidden=true;wait.textContent=''};
  function showWait(text){wait.hidden=false;wait.textContent=text}
  function failed(reason){
    if(signal.aborted)return;
    clearTimeout(pending);worker.terminate();run='';busy=false;error=true;
    showWait(t('The original program could not run.','原作程序暂时无法运行。'));
    const msg=document.createElement('small');msg.textContent=String(reason).slice(-420);wait.appendChild(msg);
    const link=document.createElement('a');link.href=ref;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent=t('Open the author’s project','查看作者项目')+' ↗';wait.appendChild(link);
    buttons();
  }
  function buttons(){
    const locked=!ready||error||!current(),playing=!!run;
    box.classList.toggle('playing',playing);box.dataset.ready=String(!locked);
    box.dataset.done=String(done());box.dataset.cursor=cursor;box.dataset.wash=mode;
    box.dataset.playing=String(playing);box.dataset.pending=String(busy);
    const label=playing?t('Pause','暂停'):done()?t('Rerun','重新运行'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';toggle.setAttribute('aria-label',label);
    toggle.disabled=reset.disabled=controls.disabled=result.disabled=locked;
    step.disabled=locked||done()||busy;
    end.disabled=locked||done()||run==='end';prev.disabled=locked||cursor<1;
    seek.max=current()?.data.total||1;seek.disabled=locked;
    seek.value=current()?.data.n||0;
    $('.runstate').textContent=error?t('Error','出错'):locked?t('Loading','加载中'):
      done()?t('Complete','已完成'):review()?t('Review','回看'):
      run==='end'?t('Finishing','计算至终点'):run==='to'?'→ '+target:run?t('Running','运行中'):busy?t('Computing','计算中'):t('Paused','已暂停');
    enlarge.setAttribute('aria-label',box.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function stateLabel(f){
    if(f.done){
      if(f.mode!=='both')return t('Peak rise ','最大抬升 ')+f.control.peak_mm.toFixed(1)+' mm  ↗';
      const land=f.ledger.filter(x=>x.rear).length,rel=f.ledger.filter(x=>x.release!=null).length;
      return t('Rear ','后槽 ')+land+'/19  ·  '+t('Released ','离手 ')+rel+'/19  ↗';
    }
    if(f.stage===-2)return t('Joint targets ready','初始关节目标已求解');
    if(f.stage===-1)return t('Settle · Hold pose','稳定初始姿态');
    if(f.stage===19)return t('Final reach · Let dishes settle','收尾 · 等待盘子静止');
    if(f.level.release!=null)return f.level.later?t('Touch after release','离手后再次接触'):t('Released · tick ','离手 · 第 ')+f.level.release+t('',' 拍');
    if(f.level.grip!=null)return t('Unsupported pinch','已夹起并脱离支撑');
    if(f.point[4]>.01)return t('Sponge loaded','海绵承压');
    return f.phase==='plan'?t('Wrist plan ready','双腕目标已求解'):t('Approach / return','靠近或回程');
  }
  function instrumentation(frame){
    const f=frame.data;
    const tor=frame.joints[11*69+joint];
    bars(meter,frame.joints,joint,model.actuator_ctrlrange);
    torque.textContent=Number.isFinite(tor)?tor.toFixed(2)+' N·m':'—';
    select.title='#'+joint+' '+model.joints[joint]+' · '+torque.textContent;
    meter.title=t('69 torques scaled by motor limits. Select a bar.','按各关节限幅归一化的 69 个力矩。点选可查看。');
  }
  function paint(){
    const frame=current();if(!frame){buttons();return}
    const d=frame.data;
    box.dataset.tick=d.n;
    if(d.done)box.dataset.torqueDigest=d.sha256.torques;else delete box.dataset.torqueDigest;
    box.dataset.round=d.stage;box.dataset.rear=d.done?d.ledger.filter(x=>x.rear).length:'';
    title.textContent=d.done?t('Complete','完成'):d.stage<0?t('Prepare','准备'):d.stage===19?t('Finish','收尾'):
      t('Dish ','第 ')+label(d.stage+1)+t(' / ',' 只 / ')+(d.mode==='both'?19:1);
    clock.textContent=f(d.n/1800,4)+' s';
    count.textContent=d.n.toLocaleString('en-US')+' / '+d.total.toLocaleString('en-US');
    status.textContent=stateLabel(d);status.classList.toggle('complete',d.done);
    status.title=t('View release and placement checks','查看离手和落槽明细');
    pinch.textContent=f(Math.min(d.point[2],d.point[3]),1)+' N';
    pad.textContent=f(d.point[4],1)+' N';film.textContent=d.water>99.99?'>99.99%':f(d.water,2)+'%';
    const j=Math.max(1,Math.min(d.stage+1,19));
    $('.dish-score').title=t('Dish ','盘子 ')+j+t(' · weaker opposing load, sponge normal load and modelled film removal',' · 夹持双侧的较小力、海绵法向载荷及估算污迹去除率');
    viewer.paint(frame,showDots);instrumentation(frame);program.paint(frame,joint);buttons();
  }
  function showReport(){
    if(!renderTable||!current())return;
    pause();hold=busy;renderTable(current());log.hidden=false;log.querySelector('button').focus({preventScroll:true});
  }
  function hideReport(){log.hidden=true}
  function schedule(delay){
    clearTimeout(pending);
    if(!run||busy||done()||document.hidden||signal.aborted||error)return;
    pending=setTimeout(()=>advance(false),delay);
  }
  function advance(line=false){
    clearTimeout(pending);
    if(error||busy||signal.aborted)return;
    hideReport();
    if(review()){
      cursor=run==='end'?historyFrames.length-1:cursor+1;
      if(done())run='';
      paint();schedule(run==='end'?0:38/Number(speed.value));return;
    }
    if(done()){run='';buttons();return}
    const d=current().data;
    busy=true;
    const activeContact=d.stage>=0&&d.stage<19&&((d.i||0)<410||d.contacts.some(c=>c[1]===16));
    const stride=Math.max(1,Math.round((activeContact?6:22)*Number(speed.value)));
    const fast=run==='end'||run==='to';
    const batch=activeContact?48:126;
    const span=line?1:fast?Math.min(batch,run==='to'?target-d.n:d.total-d.n):stride;
    worker.postMessage({type:'next',runId:active,line,steps:span,fast});
    buttons();
  }
  function restart(next,play){
    hideReport();
    clearTimeout(pending);active++;mode=next;
    historyFrames=[];photos=[];cursor=-1;busy=true;hold=false;
    run=play?'auto':'';
    showWait(loading(t,'plan'));buttons();
    worker.postMessage({type:'reset',runId:active,mode});
  }
  function keep(msg){
    const first=!historyFrames.length;
    const autoFollow=!review()&&!hold;
    const d=msg.data;
    if(first){
      photos=new Array(26).fill(msg.updates[0][1]);
    }else{
      photos=photos.slice();
      for(const [j,bytes] of msg.updates)photos[j]=bytes;
    }
    historyFrames.push({pose:msg.pose,joints:msg.joints,data:d,films:photos});
    // Keep a bounded review window, plus each original stage start.
    if(historyFrames.length>320){
      const remove=historyFrames.findIndex((x,i)=>i>0&&i!==cursor&&x.data.phase!=='plan');
      if(remove>0){historyFrames.splice(remove,1);if(cursor>remove)cursor--}
    }
    if(first||autoFollow)cursor=historyFrames.length-1;
    busy=false;hold=false;
    if(done()||(run==='to'&&d.n>=target))run='';
    clearWait();paint();
    schedule(run==='end'||run==='to'?0:d.phase==='plan'||d.phase==='init'?280/Number(speed.value):8/Number(speed.value));
  }
  worker.onmessage=async({data:msg})=>{
    if(signal.aborted||msg.runId!==active)return;
    try{
      if(msg.type==='progress'){showWait(loading(t,msg.phase,msg.n));return}
      if(msg.type==='error'){failed(msg.why);return}
      if(msg.type==='ready'){
        info=msg.info;model=msg.scene;
        viewer=stage(canvas,model,signal,()=>{camera.value='work'});
        program.ready(info,model);
        model.joints.slice(0,69).forEach((name,k)=>{
          select.add(new Option(k+' · '+name.replace(/_joint$/,'').replace(/^left_/,'L ').replace(/^right_/,'R ').replaceAll('_',' '),k));
        });
        select.value=joint;ready=true;
        const summary=await reference;
        if(!summary)throw Error('Missing native measurements');
        if(!signal.aborted)renderTable=report(log,info,summary,t);
      }else if(msg.type==='frame')keep(msg);
    }catch(e){failed(e.message)}
  };
  worker.onerror=e=>failed(e.message||'Module worker');
  select.onchange=()=>{joint=Number(select.value);if(current()){instrumentation(current());program.paint(current(),joint,true)}};
  meter.onclick=e=>{
    if(!ready)return;
    select.value=Math.max(0,Math.min(68,Math.floor(69*e.offsetX/meter.clientWidth)));
    select.onchange();
  };
  camera.onchange=()=>viewer?.camera(camera.value);
  $('.dish-camera').onclick=()=>viewer?.camera(camera.value);
  points.onclick=()=>{showDots=!showDots;points.setAttribute('aria-pressed',String(showDots));if(current())viewer.paint(current(),showDots)};
  controls.onchange=()=>{
    const next=controls.value;
    const url=new URL(location.href);url.searchParams.delete('wash');
    if(next!=='both')url.searchParams.set('wash',next);
    history.replaceState(null,'',url);restart(next,true);
  };
  result.onclick=status.onclick=showReport;
  log.querySelector('button').onclick=hideReport;
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'g1-dishes'}));
  toggle.onclick=()=>{
    if(run){pause();return}
    if(done()){restart(mode,true);return}
    hold=false;run='auto';buttons();if(!busy)advance();
  };
  reset.onclick=()=>restart(mode,false);
  step.setAttribute('aria-label',t('Step','单步'));reset.setAttribute('aria-label',t('Reset','重置'));
  step.onclick=()=>{pause();program.set('trace');advance(true)};
  end.onclick=()=>{hold=false;run='end';buttons();if(!busy)advance()};
  const reviewAt=n=>{pause();hold=busy;hideReport();cursor=Math.max(0,Math.min(historyFrames.length-1,n));paint()};
  seek.title=t('Move ahead by computing every tick. Earlier points snap to a retained display sample.','向前会执行每一拍。向后吸附至保留的显示样本。');
  seek.setAttribute('aria-label',seek.title);
  seek.onchange=()=>{
    target=Number(seek.value);
    if(!historyFrames.length)return;
    if(target>historyFrames.at(-1).data.n){
      cursor=historyFrames.length-1;hold=false;run=target===Number(seek.max)?'end':'to';
      hideReport();paint();if(!busy)advance();
    }else{
      let best=0;
      for(let i=1;i<historyFrames.length;i++){
        if(Math.abs(historyFrames[i].data.n-target)<=Math.abs(historyFrames[best].data.n-target))best=i;
      }
      reviewAt(best);
    }
  };
  prev.onclick=()=>reviewAt(cursor-1);
  prev.setAttribute('aria-label',prev.title);speed.title=t('Batch size per visible update','每次显示合并的仿真步数');
  enlarge.onclick=()=>{
    const big=box.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);buttons();
  };
  const resize=new ResizeObserver(()=>{if(current()){instrumentation(current());program.recenter()}});
  resize.observe(meter);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!log.hidden)hideReport();else if(box.classList.contains('expanded'))enlarge.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)},{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(pending);worker.terminate();resize.disconnect();historyFrames=[];photos=[];
    document.body.classList.remove('big-lab');
  },{once:true});
  $('.blurb').textContent=t('Zhiyang Dou · 69 motors at 1,800 Hz. Drag to orbit. Try a first-dish intervention, or run all 19 for a few minutes. Film is a contact estimate. Results compare each run with the author and native MuJoCo.',
    'Zhiyang Dou · 69 个电机，每秒 1,800 拍。拖动旋转视角。可试首盘干预，或用几分钟跑完 19 只。污迹按实际接触估算。点核对比较本次运行、原生复测与作者记录。');
  $('.program-size').textContent='Python';
  showWait(loading(t,'wasm'));buttons();
  worker.postMessage({type:'boot',runId:active,mode});
}
