import {mountFrame} from '../program-view/view.js?v=notes1';
import {layout,court} from './court.js';
import {program,source,fmt,reason} from './program.js';
import {pins} from './pins.js';

const modes={dual:[5000,50,5011],single:[4000,100,4000],backhand:[4200,24,4200],fast:[4300,24,4300]};
const eventKeys=new Set(['strike','bounce','land','project','fault','grade','serve','done']);
const lastEvent=f=>f.rows.findLastIndex(r=>eventKeys.has(r[0]));
const inRange=(id,mode)=>Number.isInteger(id)&&id>=modes[mode][0]&&id<modes[mode][0]+modes[mode][1];
const attr=(el,key,value)=>{if(el.getAttribute(key)!==value)el.setAttribute(key,value)};
function options(url){
  const q=url.searchParams;
  const trial=q.get('gtPlay'),method=q.get('gtPolicy');
  const mode=Object.hasOwn(modes,trial)?trial:'dual',variant=Object.hasOwn(pins.policies,method)?method:'compact';
  const id=Number(q.get('gtSeed'));
  const cam=q.get('gtCam');
  return {mode,variant,seed:inRange(id,mode)?id:modes[mode][2],
    camera:['follow','line','high',...(mode==='dual'?['p2']:[])].includes(cam)?cam:'follow',
    cue:q.has('gtAt')?Math.min(4000,Math.max(0,Number(q.get('gtAt'))|0)):null,
    focus:q.has('gtOp')?Math.max(0,Number(q.get('gtOp'))|0):-1};
}

function link({mode,variant,seed,camera},n=null,row=-1){
  const url=new URL(location.href);
  for(const [k,v,base] of [['gtPlay',mode,'dual'],['gtPolicy',variant,'compact'],['gtSeed',seed,modes[mode][2]],
    ['gtCam',camera==='orbit'?'follow':camera,'follow'],['gtAt',n,null],['gtOp',row,-1]]){
    if(v===base)url.searchParams.delete(k);
    else url.searchParams.set(k,v);
  }
  if(location.href!==url.href)history.replaceState(null,'',url);
}

// At a selected operation show the exact state available then. P2's local
// observations have to be rotated back before marking the ball on the court.
export function inspect(frames,i,k,ballId){
  const f=frames[i],row=f.rows[k];
  if(!row||!i)return [f,null];
  const [kind,p,,,,v,u]=row,prev=frames[i-1];
  const white=kind==='act'?v.ball_pos:kind==='aim'?v[1]:kind==='sense'?v:null;
  const ghost=white&&white.map((a,i)=>p===2&&i<2?-a:a);
  // An event can occur on the final physics step. Counters and markers
  // must only include events already visited by the reader.
  const snap=f.stops[u],incoming=f.rows.slice(0,k+1);
  const old=!u?prev:f;
  const head={...old,good:prev.good,goal:prev.goal,land:prev.land,n:prev.n,result:null,
    anchors:prev.anchors,waiting:prev.waiting};
  if(kind==='sense'||kind==='grade'||kind==='done')head.anchors=f.anchors;
  if(snap){
    head.t=snap[0];head.pose=snap[1];head.ball=head.pose.slice(3*ballId,3*ballId+3);head.vel=snap[2];
  }
  for(const [op,who,,,,val] of incoming){
    if(op==='serve'){
      head.n=f.n;head.waiting=false;head.anchors=f.anchors;head.goal=head.land=null;
      if(!u){
        head.ball=val[2];head.vel=val[3];head.pose=prev.pose.slice();
        head.pose.set(head.ball,3*ballId);
        head.pose.set([1,0,0,0],head.pose.length/7*3+4*ballId);
      }
    }
    if(op==='strike')head.goal=[who,val[1]];
    if(op==='land'||op==='project'){
      head.goal=null;
      head.land=[f.st,who,op,...val];
      if(val[3]&&f.anchors.length===1)head.good++;
    }
    if(op==='credit')head.good=val[0];
    if(op==='done'||op==='grade')head.result=f.result;
  }
  return [head,ghost];
}
export async function mount(context){
  const {panel,tr:t,svg,signal,onFrame}=context;
  const $=s=>panel.querySelector(s);
  const select=(k,label)=>'<select class="gt-'+k+'" aria-label="'+label+'"></select>';
  const top='<strong class="gt-title">G1 Tennis</strong>'+select('mode',t('Tennis task','网球任务'))+
     select('variant',t('Controller','控制器'));
  const html='<div class="gt-world"><canvas aria-label="'+t('G1 tennis in MuJoCo. Drag to orbit.','G1 网球仿真，可拖动旋转。')+'"></canvas>'+
    '<div class="gt-score"><span></span><output></output></div><div class="gt-camera">'+select('angle',t('Camera','视角'))+
    '<button class="gt-home" aria-label="'+t('Reset camera','重置视角')+'">'+svg('reset')+'</button></div>'+
    '<div class="gt-status"></div><output class="gt-time"></output></div>'+
    '<div class="gt-settings">'+select('seed',t('Trial seed','试验种子'))+
    '<button class="gt-jump" data-jump="strike">'+t('Next hit','下一拍')+' ↦</button>'+
    '<button class="gt-jump" data-jump="land">'+t('Landing','看落点')+' ↦</button>'+
    '<button class="gt-compare">'+t('Compare','对照')+' ↗</button></div>'+
    '<div class="gt-card" hidden><section role="dialog" aria-modal="true" aria-labelledby="gt-heading" aria-describedby="gt-legend"><button class="gt-close">'+t('Close','关闭')+' ×</button>'+
    '<h4 id="gt-heading"></h4><p id="gt-legend"></p><div class="gt-results"></div></section></div>';
  mountFrame(context,{id:'g1-tennis',style:new URL('./style.css',import.meta.url),link:source,top,html});
  onFrame?.();
  const bench=$('.bench'),wait=$('.rv-wait'),mode=$('.gt-mode'),variant=$('.gt-variant'),seed=$('.gt-seed'),angle=$('.gt-angle');
  const run=$('.toggle'),speed=$('.speed select'),step=$('.step'),reset=$('.reset'),prev=$('.rv-prev'),progress=$('.rv-seek'),end=$('.rv-end'),expand=$('.enlarge');
  const jump=[...panel.querySelectorAll('.gt-jump')],status=$('.gt-status'),compare=$('.gt-compare'),card=$('.gt-card');
  const opt=(s,k,l)=>s.add(new Option(l,k));
  opt(mode,'dual',t('Self-play','双机对打'));opt(mode,'single',t('8 serves','八球测试'));
  opt(mode,'backhand',t('Backhands','反手测试'));opt(mode,'fast',t('Fast feeds','快速发球'));
  opt(variant,'compact',t('Compact','紧凑版'));opt(variant,'precision',t('Precision','精确版'));opt(variant,'readable',t('Readable','可读版'));
  opt(angle,'follow',t('Follow P1','跟拍 P1'));opt(angle,'p2',t('Follow P2','跟拍 P2'));
  opt(angle,'line',t('Sideline','边线'));opt(angle,'high',t('Overhead','俯视'));opt(angle,'orbit',t('Orbit','自由'));
  angle.lastElementChild.disabled=true;
  let config=options(new URL(location.href)),session=0,ready=false,failed=false,worker,busy=false;
  let game,arena,ballId,frames=[],idx=0,pc=-1,play=false,seek=null,waitingStep=false,raf=0,clock=0,rest=0;
  let lastNote='',until=-1;
  const editor=program(context,pin,pause,revisit);
  function revisit(key,n){
    let seen=0;
    for(let j=1;j<=idx;j++){
      const k=frames[j].rows.findIndex(r=>r[0]===key&&seen++===n);
      if(k<0)continue;
      editor.trace();
      idx=j;pc=k;
      pause();
      $('.rv-row.on button')?.focus({preventScroll:true});
      return;
    }
  }
  const done=()=>ready&&!!frames[idx]?.result&&pc<0;
  const dual=()=>config.mode==='dual';
  function menu(){
    mode.value=config.mode;variant.value=config.variant;seed.replaceChildren();
    const [first,total]=modes[mode.value];
    for(let i=first;i<first+total;i++)opt(seed,i,t('Seed ','种子 ')+i);
    seed.value=config.seed;
    angle.options[1].disabled=!dual();
    if(!dual()&&config.camera==='p2')config.camera='follow';
    angle.value=config.camera;
    $('.gt-score span').textContent=dual()?t('Returns','有效回球'):t('On target','命中');
    $('.blurb').textContent=dual()?t(
      'Both G1s run the same Python policy. Wait for one bounce, then land inside the opposite court within 1.5 m of the assigned target. Drag to orbit.',
      '两台 G1 各跑一份相同的 Python 策略。等来球弹起后回击，第一落点必须在对方界内且距目标不超过 1.5 米。可拖动视角。'):
      t('The G1 receives eight scheduled serves. A legal return must clear the net and land in bounds within 2.5 m. The judge also checks balance and movement.',
        '单台 G1 接八次计划发球。来球要先落地，回球要过网、在界内且距目标不超过 2.5 米。裁判还检查平衡和步态。');
  }
  function controls(){
    const over=done(),active=play||!!seek;
    const label=active?t('Pause','暂停'):over?t('Rerun','重跑'):t('Play','运行');
    if(run.ariaLabel!==label){
      run.innerHTML=svg(active?'pause':'play')+'<span>'+label+'</span>';
      run.ariaLabel=label;
    }
    run.disabled=step.disabled=!ready;
    reset.disabled=!ready&&!failed;
    step.disabled=over||!ready||waitingStep;
    prev.disabled=!ready||!idx;
    end.disabled=over||!ready||seek?.kind==='end';
    for(const el of jump)el.disabled=!ready||over;
    progress.max=Math.max(0,frames.length-1);
    progress.value=idx;progress.disabled=!ready||frames.length<2;
    progress.ariaValueText=(ready?$('.gt-time').textContent:'—');
    for(const el of [seed,mode,variant,compare,angle,$('.gt-home')])el.disabled=!ready&&!failed;
    $('.runstate').textContent=failed?t('Error','出错'):!ready?t('Loading','加载中'):over?t('Complete','完成'):
      seek?t('Computing','计算中'):play?t('Playing','运行中'):waitingStep?t('Stepping','单步中'):t('Paused','暂停');
    attr(expand,'aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','全屏'));
    Object.assign(bench.dataset,{ready,waitingStep,done:over,cursor:idx,op:pc,seed:config.seed,variant:config.variant,mode:config.mode});
  }
  function fail(e){
    if(signal.aborted)return;
    failed=true;ready=busy=play=false;seek=null;cancelAnimationFrame(raf);
    wait.hidden=false;wait.textContent=t('Tennis could not start. Reset to retry.','网球加载失败。请重置后重试。');
    const txt=document.createElement('small');txt.textContent=String(e?.message||e).slice(0,820);wait.append(txt);
    controls();
  }
  function notify(f,row=lastEvent(f)){
    const r=f.rows[row];
    if(r?.[0]==='credit'&&f.rows[row-1]?.[0]==='land')return notify(f,row-1);
    if(!r)return '';
    if(r[0]==='strike')return 'P'+r[1]+' · '+t('Hit','击球');
    if(r[0]==='bounce')return t('Bounce','弹起');
    if(r[0]==='serve')return t('Serve ','发球 ')+f.n;
    if(r[0]==='land'||r[0]==='project')return (r[5][3]?'✓ ':'× ')+
      (r[0]==='project'?t('Projected ','推演 '):t('Offset ','偏差 '))+fmt(r[5][2],3)+' m';
    if(r[0]==='fault'||r[0]==='done')return reason(r[5],t);
    return '';
  }
  function paint(force=false){
    if(!ready||signal.aborted)return;
    const f=frames[idx],r=f.rows[pc];
    const [head,ghost]=inspect(frames,idx,pc,ballId);
    game.show(dual(),head,frames,idx,ghost);
    $('.gt-score output').textContent=dual()?head.good:head.good+' / '+head.n;
    $('.gt-time').textContent=fmt(head.t,pc>=0?4:3)+' s';
    $('.rv-count').textContent='#'+idx;
    const sp=fmt(Math.hypot(...head.vel)*3.6,1)+' km/h';
    let text;
    if(pc>=0&&r&&!['grade','done'].includes(r[0])){
      text=(notify(f,pc)||((r[1]?'P'+r[1]+' · ':'')+r[4]))+' · '+sp;
    }else if(head.result){
      const g=head.result;
      text=dual()?reason(g.end_reason,t):
        g.physics_ok===false?reason('physics_bad:'+g.physics_reason,t):
        t('Target ','命中 ')+fmt(100*g.metrics.SR,1)+'% · '+
        (config.mode==='backhand'?t('Backhands','反手'):g.passed?t('Pass','通过'):t('Fail','未通过'));
    }else{
      if(force||idx>until||idx<until-20){
        lastNote='';
        for(let j=idx;j>=Math.max(0,idx-20);j--){
          const note=notify(frames[j]);
          if(note){lastNote=note;until=j+20;break}
        }
      }
      const note=notify(f);
      if(note){lastNote=note;until=idx+20}
      text=head.waiting?t('Waiting for serve','等候发球'):((lastNote&&idx<=until?lastNote+' · ':'')+sp);
    }
    status.textContent=text;
    status.title=text;
    status.dataset.tone=/^×/.test(text)?'miss':/^✓/.test(text)?'in':'';
    Object.assign(bench.dataset,{time:fmt(head.t,4),good:head.good,kind:r?.[0]||'',reason:f.result?.end_reason||'',calls:f.rows.length});
    editor.draw(f,pc,force);
    controls();
  }
  function pause(){
    play=false;seek=null;waitingStep=false;clock=rest=0;cancelAnimationFrame(raf);
    if(ready){paint(true);link(config,idx,pc)}
  }
  function pin(i){
    if(!ready)return;
    pause();pc=Math.min(i,frames[idx].rows.length-1);paint(true);link(config,idx,pc);
  }
  function pull(n=4){
    if(busy||!ready||frames.at(-1)?.result)return;
    busy=true;worker.postMessage({type:'pull',seq:session,count:n});
  }
  function next(){
    if(!ready||done())return;
    pause();editor.trace();
    if(pc>=0){
      pc=pc+1<frames[idx].rows.length?pc+1:-1;
      paint(true);link(config,idx,pc);
    }else if(idx+1<frames.length){
      idx++;pc=0;paint(true);link(config,idx,pc);
    }else{waitingStep=true;pull(1);controls()}
  }
  function loop(now){
    if(!ready||!play||signal.aborted)return;
    if(document.hidden){clock=0;raf=requestAnimationFrame(loop);return}
    if(clock)rest+=Math.min(100,now-clock)*Number(speed.value)/20;
    clock=now;
    let advance=Math.floor(rest);
    if(advance>0){
      const was=idx;
      while(advance>0&&idx+1<frames.length){
        idx++;advance--;
        if(lastEvent(frames[idx])>=0)break;
      }
      rest=advance>0&&idx===frames.length-1?0:Math.min(8,rest-(idx-was));
      if(idx!==was)paint();
    }
    if(done()){pause();return}
    if(frames.length-idx<7)pull();
    raf=requestAnimationFrame(loop);
  }
  function start(){
    if(!ready)return;
    if(done()){restart(true);return}
    pause();card.hidden=true;editor.trace();pc=-1;play=true;clock=rest=0;
    link(config);paint(true);pull();raf=requestAnimationFrame(loop);
  }
  function scan(){
    if(!seek)return;
    const {kind,goal,op}=seek;
    // Seek to the actual referee call, including a later operation in the
    // current tick. A tick may contain both a projected return and a serve.
    while(true){
      const f=frames[idx];
      const hit=kind==='strike'||kind==='land'?f.rows.findIndex((r,k)=>k>seek.after&&
        (r[0]===kind||kind==='land'&&r[0]==='project')):-1;
      if(hit>=0||kind==='cue'&&idx>=goal||f.result){
        if(hit>=0)pc=hit+(f.rows[hit+1]?.[0]==='credit'?1:0);
        else if(kind==='cue'&&idx===goal&&op>=0)pc=Math.min(op,f.rows.length-1);
        seek=null;paint(true);link(config,idx,pc);return;
      }
      if(idx===frames.length-1)break;
      idx++;seek.after=-1;
    }
    paint();pull(12);
  }
  function seekEvent(kind,goal=null,op=-1){
    pause();card.hidden=true;editor.trace();
    seek={kind,goal,op,after:pc>=0?pc:frames[idx].rows.length-1};
    pc=-1;link(config);
    if(kind==='cue'&&goal===0){seek=null;paint(true);link(config,0);return}
    scan();
  }
  function inspectTick(i){
    if(!ready)return;
    pause();idx=Math.max(0,Math.min(i,frames.length-1));pc=-1;paint(true);link(config,idx);
  }
  function setupWorker(){
    worker?.terminate();
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onerror=e=>fail(e.message||'Worker');
    worker.onmessage=({data:m})=>{
      if(signal.aborted||session!==m.session)return;
      if(m.type==='error'){fail(m.message);return}
      busy=false;
      frames.push(...m.frames);
      if(m.type==='init'){
        bench.dataset.core=m.core;
        ready=true;wait.hidden=true;
        paint(true);
        if(config.cue!=null)seekEvent('cue',config.cue,config.focus);
        else if(auto)start();
        return;
      }
      if(waitingStep){waitingStep=false;next()}
      else if(seek)scan();
      else controls();
    };
  }
  let auto=true;
  async function resetTrial(autoplay){
    const seq=++session;
    cancelAnimationFrame(raf);
    pc=-1;idx=0;play=false;frames=[];waitingStep=busy=ready=false;seek=null;auto=autoplay;
    lastNote='';until=-1;wait.hidden=false;card.hidden=true;
    wait.textContent=t('Loading Python, MuJoCo and the G1 rackets…','正在加载 Python、MuJoCo 和 G1 球拍模型…');
    if(failed||!worker)setupWorker();
    failed=false;menu();controls();
    try{
      arena??=await layout(signal);
      if(signal.aborted||seq!==session)return;
      game??=court($('.gt-world canvas'),arena,signal,()=>{angle.value=config.camera='orbit'});
      game.view(config.camera);
      const info=arena[dual()?'dual':'single'];
      ballId=info.name.body.indexOf('tennis_ball');
      if(ballId<0)throw Error('No tennis ball');
      const init=await editor.set(config,info);
      if(signal.aborted||session!==seq)return;
      init();
      worker.postMessage({type:'start',seq,config});
    }catch(e){fail(e)}
  }
  function restart(auto){
    config.cue=null;config.focus=-1;
    link(config,auto?null:0);
    resetTrial(auto);
  }
  mode.onchange=()=>{config.mode=mode.value;config.seed=modes[mode.value][2];restart(true)};
  seed.onchange=()=>{config.seed=Number(seed.value);restart(true)};
  variant.onchange=()=>{config.variant=variant.value;restart(true)};
  angle.onchange=()=>{config.camera=angle.value;game?.view(angle.value);link(config,play||seek?null:idx,pc)};
  $('.gt-home').onclick=()=>{angle.value='follow';angle.onchange()};
  progress.oninput=()=>inspectTick(Number(progress.value));
  prev.onclick=()=>inspectTick(idx-1);
  run.onclick=()=>play||seek?pause():start();
  step.onclick=next;
  reset.onclick=()=>restart(false);
  end.onclick=()=>seekEvent('end');
  jump.forEach(b=>b.onclick=()=>seekEvent(b.dataset.jump));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  $('.gt-close').onclick=()=>{card.hidden=true;compare.focus({preventScroll:true})};
  compare.onclick=async()=>{
    pause();card.hidden=false;
    $('.gt-close').focus({preventScroll:true});
    const seq=session;
    const box=$('.gt-results');
    box.replaceChildren();
    $('.gt-card h4').textContent=t('Same starting conditions','同一开局')+' · '+variant.options[variant.selectedIndex].text;
    $('.gt-card p').textContent=t('Loading…','加载中…');
    try{
      const runs=(await (await fetch(new URL('./results.json',import.meta.url),{signal})).json())[config.variant][config.mode];
      if(signal.aborted||seq!==session)return;
      const create=(name,k,text)=>{const n=document.createElement(k);n.textContent=text;name.append(n);return n};
      const info=dual()?t('Valid returns','有效回球'):t('On target / launched','命中 / 实际发球');
      $('.gt-card p').textContent=info+' · '+t('Reference runs in MuJoCo 3.6.0. Select a seed to run it on this device.','MuJoCo 3.6.0 对照实验。点击种子在本机运行。');
      const line=(group,labels)=>labels.forEach(s=>create(group,'span',s));
      const row=create(box,'div','');
      line(row,[t('Seed','种子'),t('Native','原生'),'Chrome',t('This run','本次')]);
      const f=frames[idx];
      const shown=f.result&&pc<0?dual()?f.good:f.good+'/'+f.n:'—';
      for(const [s,a,b] of runs){
        const button=create(box,'button','');
        button.dataset.seed=s;
        if(s===config.seed)button.className='on';
        line(button,[s,a,b,s===config.seed?shown:'—']);
        button.onclick=()=>{config.seed=s;restart(true)};
      }
      const selected=box.querySelector('.on');
      if(selected)box.scrollTop=selected.offsetTop-62;
    }catch(e){if(!signal.aborted)$('.gt-card p').textContent=t('Reference runs unavailable.','本轮没有加载到对照数据。')}
  };
  document.addEventListener('keydown',e=>{
    if(!card.hidden&&e.key==='Tab'){
      const first=$('.gt-close'),last=$('.gt-results button:last-child')||first;
      if(!card.contains(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
        e.preventDefault();
        (e.shiftKey?last:first).focus();
      }
      return;
    }
    if(e.key!=='Escape')return;
    if(!card.hidden){e.preventDefault();$('.gt-close').click();return}
    if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(raf);worker?.terminate();document.body.classList.remove('big-lab');
  },{once:true});
  await resetTrial(true);
}
