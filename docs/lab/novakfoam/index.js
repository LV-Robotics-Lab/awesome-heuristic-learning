import {view,tag} from '../program-view/view.js?v=novak1';
import {sources,asset} from './assets.js';
import {statements,order} from './source-map.js';
import {guide,describe,f,vec,leg,verdict} from './guide.js';
import {viewer} from './scene.js?v=pa9';
import {lens} from './lens.js?v=pa9';

const letters=['J','E','P','A'];
const sourceLine=pos=>statements[order[pos-1]][1];
const looks=e=>e.kind==='plan';
const caught=e=>e.kind==='contact'||e.kind==='hold'&&e.stage.endsWith(':grip_close');
const feedback=e=>['lost','slip','update'].includes(e.kind);
const decisions={plan:looks,grip:caught,check:feedback,retry:e=>e.kind==='slip'||e.kind==='update'&&e.missed,end:e=>e.last};
const splitAt=(r,e)=>e.kind==='plan'&&e.move===r?.first?.[0];
function url(seed,cue,move){
  const u=new URL(location.href);
  for(const k of ['seed','cue','attempt'])u.searchParams.delete(k);
  if(seed!==100)u.searchParams.set('seed',seed);
  if(cue)u.searchParams.set('cue',cue);
  if(cue&&cue!=='end'&&move>1)u.searchParams.set('attempt',move);
  history.replaceState(null,'',u);
}
function frame(prev,e){
  const s={...prev,e};
  if(e.scene)s.start=e;
  if(e.pose){s.pose=e.pose;s.contacts=e.contacts||[]}
  if(e.kind==='exposure'){
    s.photo=e.pixels;s.mask=null;s.found=null;s.stage=null;s.ctrl=null;
    if(e.mode!=='after')s.plan=null;
    if(e.mode==='before'||e.mode==='rest')s.decision=null;
  }
  if(e.kind==='colors')s.mask=e.pixels;
  if(e.kind==='letters')s.found=e.found;
  if(e.kind==='plan'){s.plan=e.plan;s.decision=null}
  if(e.kind==='stage')s.stage=e.stage;
  if(e.ctrl)s.ctrl=e.ctrl;
  if(feedback(e))s.decision=e;
  if(e.kind==='verify')s.test=e;
  return s;
}

function labels(s,t){
  const {e,plan}=s;
  const l=plan?.label;
  if(e.last)return [verdict(e.result.pass,t),e.result.moves+' '+t('moves','次搬运')+' · '+t('maximum error','最大误差')+' '+f(e.result.gt_max_pos_err_mm,2)+' mm'];
  if(e.kind==='verify')return [t('Final checks','最终验收'),t('Vision','视觉')+' '+verdict(e.vision.pass,t)+' · '+t('Physics','物理')+' '+verdict(e.physical.pass,t)];
  if(e.kind==='rest')return [t('Check for drift','检查漂移'),f(e.hold/50,2)+' / 1 s'];
  if(e.kind==='model')return [t('New layout','新开局'),t('Mat height','垫面高度')+' '+f(e.mat,2)+' mm · μ × '+f(e.friction,2)];
  if(e.kind==='start')return [t('Arm parked','机械臂就位'),t('Foam settles for 0.4 s','泡棉静置 0.4 秒')];
  if(e.kind==='exposure')return [t('Look again','拍照观察'),t('Overhead camera','俯视相机')+' · 1,280 × 720'];
  if(e.kind==='colors')return [t('Separate colors','按颜色分区'),t('Blue, yellow and coral','蓝、黄、珊瑚色')];
  if(e.kind==='fit')return [e.letter+' · '+f(e.yaw)+'°',t('Template overlap ','模板重合率 ')+f(e.overlap*100)+'% · '+t('holes ','孔洞 ')+e.holes];
  if(e.kind==='letters')return [t('Read letters','识别字母'),Object.keys(e.found).length+' / 4 · '+(
    e.mode==='before'?t('before pick','抓取前'):e.mode==='after'?t('after release','放置后'):t('for scoring','验收'))];
  if(e.kind==='lost')return [e.letter+' · '+t('Lost sight','未识别'),t('No position update','本次无法更新位置')];
  if(e.kind==='slip')return [l+' · '+t('Slip','滑脱'),f(e.shift)+' / '+f(e.planned)+' mm · '+
    (e.blocked.length?t('skip grasp ','跳过抓法 ')+e.blocked.map(n=>'#'+n).join(', '):'Δz '+f(e.height)+' mm')];
  if(e.kind==='update')return [l+' · '+t('Moved','已移动')+' '+f(e.shift)+' mm',
    e.corrected?t('Adjust next target','下次位置修正')+' '+vec(e.bias.slice(0,2),1)+' mm':t('Keep current correction','保持原有补偿')];
  if(!plan)return [t('No next move','无下一步'),t('Check position and stability','检查位置与稳定性')];
  if(e.kind==='targets')return [t('Nine waypoints','九个路点'),t('Pick height','抓取高度')+' '+f(e.z)+' mm'];
  return [l+' · '+(s.stage?leg(s.stage,t):plan.is_staging?t('Make space','先腾位置'):t('Move to goal','移到目标')),
    t('Grasp ','抓法 ')+'#'+plan.grasp_idx+' → '+vec(plan.dst_pose.slice(0,2),1)+' mm'];
}
function ui(t,letters){
  const choice=(cls,title,items)=>'<select class="nf-'+cls+'" aria-label="'+title+'">'+items.map(
    ([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select>';
  const buttons=items=>items.map(([id,label])=>'<button type="button" data-nf="'+id+'">'+label+'</button>').join('');
  const top='<strong class="nv-title">SO-101 · JEPA</strong>'+
    choice('foam',t('Foam task','泡棉任务'),[['jepa','JEPA · V5'],['pa','P+A · V9']])+
    choice('seed',t('Starting layout','初始布局'),Array.from({length:20},(_,i)=>[i+100,t('Seed ','种子 ')+(i+100)]))+
    '<button class="nf-record" type="button" aria-pressed="false">'+t('20 runs','20 局对照')+'</button>';
  const html='<div class="nf-board"><div class="nf-menu"><div>'+buttons([
    ['arm','3D'],['rgb','RGB'],['colors',t('Masks','掩膜')],['axes',t('Joints','关节')],['score',t('Score','判定')]])+'</div>'+
    choice('camera',t('Inspection camera','观察视角'),[['arm',t('Arm','全景')],['top',t('Top','俯视')],['grip',t('Grasp','抓取')]])+'</div>'+
    '<div class="nf-body"><div class="nf-screen"><canvas class="nf-world" aria-label="'+t('Simulated SO-101 arm and foam letters','仿真 SO-101 机械臂与泡棉字母')+'"></canvas>'+
    '<div class="nf-image" hidden><canvas class="nf-photo"></canvas><small class="nf-image-text"></small></div>'+
    '<div class="nf-report" hidden></div></div><aside class="nf-side">'+
    '<button class="nf-preview" type="button"><span class="nf-shot"></span><canvas></canvas></button>'+
    '<div class="nf-observed"><div><span></span><span>x</span><span>y</span><span>°</span></div>'+
    letters.map(l=>'<div data-l="'+l+'"><b>'+l+'</b><output>—</output><output>—</output><output>—</output></div>').join('')+
    '<small>'+t('Last detection · mm, °','上次检测 · 毫米、度')+'</small></div></aside></div>'+
    '<div class="nf-rail"><div><b class="nf-title"></b><span class="nf-detail"></span></div><output class="nf-time"></output></div>'+
    '<div class="nf-progress"><output class="nf-move"></output>'+
    '<button class="nf-next" type="button">'+t('Next grasp','下一抓')+' →</button>'+
    choice('jump',t('Run to a decision','运行至指定节点'),[['',t('Jump to…','跳至…')],['plan',t('First plan','首次规划')],
      ['grip',t('First grip','首次合拢')],['check',t('First check','首次复查')],['retry',t('First slip or end','首次滑脱或终局')],['end',t('Final score','最终验收')]])+
    '</div><section class="nf-pairs" hidden></section></div>';
  return {top,html};
}

function dashboard(api,data,choose,pa){
  const {$,t}=api,box=$('.nf-pairs'),open=$('.nf-record');
  const buttons=[];
  const head=tag(box,'div','nf-nav');
  tag(head,'strong','',(pa?'P+A · V9':'JEPA · V5')+' · '+t('20 layouts','20 个开局'));
  const close=tag(head,'button','',t('Back','返回')+' ×');
  const wrap=tag(box,'div','nf-log');
  const total=key=>data.rows.filter(r=>r[key].pass).length;
  tag(wrap,'p','',pa?t(
    'Python passed '+total('native')+'/20. Chrome passed '+total('browser')+'/20. These are fixed P+A layouts. Six also appear in regression tests. Select a row to run it.',
    '原生 Python 通过 '+total('native')+'/20，Chrome 通过 '+total('browser')+'/20。P+A 使用固定开局，其中六个也用于回归。点击任意一行开始仿真。'
  ):t('Native Python passed 17. Chrome passed 16. The verdict changed on three starts. Select any row to run that layout.',
    '原生 Python 通过 17 局，Chrome 通过 16 局。其中三局结论不同。点选任意一行可实跑该局。'));
  tag(wrap,'p','nf-muted',t('Each result shows the verdict and number of moves. The last column gives the first different letter, grasp or temporary placement. Your device may produce a different run.',
    '每格给出成败和搬运次数。末列标出两次运行首次选不同字母、抓法或临时位置的手数。当前设备可能得出不同的结果。'));
  if(pa)tag(wrap,'p','nf-muted',t(
    'The failures differ. Chrome missed A in the final camera check on 109 even though the letters were in place. On 116, the native run ended after four attempts. Chrome tried twice more and succeeded.',
    '失败开局不同。109 已经摆好，但 Chrome 的最终视觉检查漏掉了 A。116 中原生程序在第四次尝试后停止，Chrome 又试了两次，最后通过。'));
  const cols=tag(wrap,'div','nf-comp nf-muted');
  for(const h of [t('Seed','种子'),t('Native','原生'),'Chrome',t('Split','分歧')])tag(cols,'span','',h);
  for(const row of data.rows){
    const b=tag(wrap,'button','nf-comp');
    tag(b,'b','',String(row.seed));
    for(const run of [row.native,row.browser])tag(b,'span',run.pass?'nf-ok':'nf-no',verdict(run.pass,t)+' · '+run.moves);
    tag(b,'span','',row.first?'#'+row.first[0]:'—');
    b.classList.toggle('changed',row.browser.pass!==row.native.pass);
    b.onclick=()=>{show(false);choose(row.seed)};
    buttons.push([b,row.seed]);
  }
  tag(wrap,'p','nf-muted',pa?t(
    'Hardware results are separate. Novak reports 9/10, including one aborted run as a failure. Rechecking the saved readings at earlier tolerances gives 7/10.',
    '真机单独评测。Novak 报告 9/10，含一次中止计为失败。把同批观测按早期容差重新判定，结果为 7/10。'
  ):t('With identical photographs and OpenCV 4.11, the two interpreters agreed on all 331 decisions. Here the camera and physics run afresh. Hardware logs cover two trials, one successful.',
    '同一批照片和 OpenCV 4.11 下，两种解释器的 331 次选择完全一致。这里相机与物理过程都会重新计算。另有两次真机记录，一次成功。'));
  function show(on){
    if(on){api.pause();for(const [b,id] of buttons)b.setAttribute('aria-current',String(id===Number($('.nf-seed').value)))}
    box.hidden=!on;open.setAttribute('aria-pressed',String(on));
    if(on){wrap.scrollTop=0;close.focus({preventScroll:true})}
  }
  open.onclick=()=>show(box.hidden);close.onclick=()=>show(false);
  box.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();show(false);open.focus()}});
  return show;
}

function report(el,tab,s,t,scorecard){
  el.replaceChildren();
  const line=(...fields)=>{
    const d=tag(el,'div','nf-line');
    for(const field of fields)tag(d,'span','',field);
    return d;
  };
  if(!s){tag(el,'p','',t('Waiting for setup','等待初始化'));return}
  if(tab==='axes'){
    tag(el,'strong','',t('Arm and jaw · radians','机械臂与夹爪 · 弧度'));
    line(t('Joint','关节'),t('Target','目标'),t('Actual','实际'));
    const axes=[t('Pan','底座'),t('Shoulder','肩'),t('Elbow','肘'),t('Pitch','腕俯仰'),t('Roll','腕旋转'),t('Jaw','夹爪')];
    axes.forEach((name,i)=>line(name,f(s?.ctrl?.[i],4),f(s?.pose?.q[i],4)));
    tag(el,'small','',t('Target includes simulated motor offsets. The actual angles change after mj_step.',
      '目标含仿真电机偏差。实际关节角在 mj_step 后变化。'));
  }else{
    const r=s?.test;
    tag(el,'strong','',t('Final errors · mm and degrees','最终误差 · 毫米和度'));
    if(scorecard)return scorecard(el,s,line,t);
    if(!r){
      tag(el,'p','',t('After the last move, the arm parks for one second. The evaluator then compares the overhead estimate and simulator state to the four goals.',
        '最后一次搬运之后机械臂停靠一秒。评测器分别检查视觉和物理真值与四个目标的偏差。'));
      for(const l of letters)line(l,'x '+s.start.goals[l][0],'y '+s.start.goals[l][1]);
      tag(el,'small','',t('Choose Run to end for the measured errors.','点击运行到结束，查看实际误差。'));
      return;
    }
    line(t('Letter','字母'),t('Vision','视觉'),t('Physics','真值'));
    const err=d=>d?.present?f(d.pos_err_mm)+' / '+f(d.yaw_err_deg)+'°':t('Missing','未识别');
    for(const l of letters){
      const a=r.vision.letters[l],b=r.physical.letters[l],row=line(l,err(a),err(b));
      row.children[1].className=a.pass?'nf-ok':'nf-no';
      row.children[2].className=b.pass?'nf-ok':'nf-no';
    }
    line(t('Flat','平放'),verdict(r.upright,t),verdict(r.settled,t)+' · '+t('still','静止'));
    tag(el,'small','',t('Limits 15 mm, 12°. Drift ','容差 15 毫米、12°。漂移 ')+f(r.drift,3)+' mm / '+f(r.driftYaw,2)+'°');
  }
}

const v5={asset,sources,labels,guide,describe,letters,order,statements,sourceLine};
export async function mount(context){
  const pa=new URLSearchParams(location.search).get('foam')==='pa';
  const {asset,sources,labels,guide,describe,letters,order,statements,sourceLine,scorecard}=pa?await import('./pa/edition.js'):v5;
  const {tr:t,signal}=context;
  const [files,bytes]=await Promise.all([sources(signal),asset('pairs.json',signal)]);
  if(signal.aborted)return;
  const data=JSON.parse(new TextDecoder().decode(bytes));
  const calib=JSON.parse(files['calib_sim.json'].text);
  const link=files['policy.py'].link;
  return view(context,{
    id:'novak-jepa',noteId:pa?'novak-pa':'novak-jepa',worker:new URL('../program-view/worker.js?v=pa9'+(pa?'&foam=pa':''),import.meta.url),
    style:new URL('style.css?v=pa9',import.meta.url),link,chunk:384,seekChunk:65,cycles:true,showInitial:true,
    followFiles:true,delay:17,...ui(t,letters),
    note:pa?t('Put the red P left of the yellow A. Seed 100 weakens the first grasp. Watch the jaw load and the next pick.',
      '把红 P 放在黄 A 左边。种子 100 会减弱首次夹持。观察夹爪负载和下一次抓点。'):t('The SO-101 sees the mat before and after each move. A slip can change the next grasp.','SO-101 在每次搬运前后看一眼垫子。滑脱后，下一次抓法可能改变。'),
    traceNote:t('Actual calls from the Python simulation. The trace stops at selected results. Counts cover entries since the previous stop. One motor command spans ten 2 ms physics steps. Select a row to inspect its source or revisit that operation in this cycle.',
      '按真实的 Python 调用顺序，在选定的计算结果处停下。计数覆盖上一个停点后的函数调用。每条电机指令下有十个 2 毫秒的物理步。点击一行可看原文或回到本周期的相应操作。'),
    loading:t('Loading the SO-101, MuJoCo 3.15, Python and OpenCV…','正在加载 SO-101、MuJoCo 3.15、Python 和 OpenCV…'),
    bind(api){
      const {$,all,bench}=api;
      const seed=$('.nf-seed'),jump=$('.nf-jump'),camera=$('.nf-camera'),next=$('.nf-next');
      let free=false,autoTop=false;
      const world=viewer($('.nf-world'),signal,()=>{free=true;api.pause()});
      function adjustCamera(atEnd){
        if(free||!world||autoTop===atEnd)return;
        autoTop=atEnd;
        camera.value=atEnd?'top':'arm';world.set(camera.value);
      }
      const input=lens(api,calib);
      const table=dashboard(api,data,choose,pa);
      $('.nf-foam').value=pa?'pa':'jepa';
      const u=new URLSearchParams(location.search);
      const n=Number(u.get('seed')),g=Number(u.get('attempt'));
      const cue=u.get('cue')||'',wanted=Number.isInteger(g)&&g>0&&g<=100?g:1;
      const first=Number.isInteger(n)&&n>=100&&n<120?n:100;
      seed.value=String(first);
      const pair=()=>data.rows.find(r=>r.seed===+seed.value);
      const split=new Option(t('First split','首次分歧'),'split');
      const fit=new Option(pa?t('Fit the P','匹配 P'):t('Compare E and P','比较 E 和 P'),'fit');
      jump.add(fit,2);jump.add(split,jump.options.length-1);
      const limits={...decisions,split:e=>splitAt(pair(),e),fit:e=>e.kind==='fit'&&e.letter==='P'};
      const lines=guide(t);
      const statementsByFile=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.text.split('\n')]));
      let frames=[],s=null,tab=world?'arm':'rgb',config;
      const locked=[seed,jump,next,$('.nf-record')];
      for(const b of locked)b.disabled=true;
      const cells=all('[data-l]').map(row=>[row,row.dataset.l,[...row.querySelectorAll('output')]]);
      function choose(n){
        table(false);seed.value=String(n);jump.value='';url(n,'');
        if(tab==='score')tab=world?'arm':'rgb';
        api.start({seed:n});
      }
      seed.onchange=()=>choose(+seed.value);
      jump.onchange=()=>{
        const cue=jump.value;jump.value='';
        if(!cue)return;
        api.seekTo(limits[cue]);
        url(config.seed,cue,1);
      };
      next.onclick=()=>{
        const after=s?.e.kind==='plan'||s?.stage||s?.decision||s?.e.mode==='after';
        const m=Math.max(1,(s?.e.move||0)+(after?1:0));
        api.forwardTo(looks);url(config.seed,'plan',m);
      };
      camera.onchange=camera.onpointerdown=()=>{free=true;world?.set(camera.value)};
      for(const b of all('[data-nf]')){
        if(b.dataset.nf==='arm'&&!world)b.disabled=true;
        b.onclick=()=>{
          if(tab===b.dataset.nf&&tab==='arm')world?.set(camera.value);
          tab=b.dataset.nf;paint();
        };
      }
      $('.nf-preview').onclick=()=>{tab=tab==='colors'?'rgb':s?.mask?'colors':'rgb';paint()};
      function paint(){
        const image=tab==='colors'||tab==='rgb',stats=tab==='axes'||tab==='score';
        for(const b of all('[data-nf]'))b.setAttribute('aria-pressed',String(b.dataset.nf===tab));
        $('.nf-world').hidden=tab!=='arm';$('.nf-image').hidden=!image;
        $('.nf-report').hidden=!stats;camera.hidden=tab!=='arm';
        if(tab==='arm')world?.paint(s);
        if(stats)report($('.nf-report'),tab,s,t,scorecard);
        input(s,tab);
        if(!s){
          $('.nf-time').textContent='—';$('.nf-move').textContent=t('Ready','就位');
          $('.nf-title').textContent=pa?t('P left · A right','P 左 A 右'):t('Spell JEPA','排出 JEPA');$('.nf-detail').textContent='SO-101';
        }else{
          const {e}=s,[name,description]=labels(s,t);
          $('.nf-title').textContent=name;$('.nf-detail').textContent=description;
          if(splitAt(pair(),e)){
            const [,,recorded]=pair().first,native=pair().first[1];
            const act=q=>q?q[0]+'#'+q[1]+(q[2]?t(' aside',' 暂放'):''):'—';
            $('.nf-detail').textContent=t('Recorded split · native ','对照分歧 · 原生 ')+act(native)+' · Chrome '+act(recorded);
          }
          $('.nf-title').dataset.status=e.last?(e.result.pass?'pass':'fail'):'';
          $('.nf-time').textContent=f(e.time??(e.kind==='model'?0:.4+e.tick*.02),2)+' s';
          $('.nf-move').textContent=e.last?t('Finished','结束'):e.mode==='rest'||e.mode==='verify'||(e.kind==='plan'&&!s.plan)?t('Check','验收'):e.move?t('Move ','搬运 ')+e.move:t('Set up','准备');
          bench.dataset.nfEvent=e.kind;bench.dataset.nfFrame=e.frame;bench.dataset.nfSeed=config.seed;
          bench.dataset.nfMove=e.move;bench.dataset.nfTime=e.tick;
          bench.dataset.nfVerdict=e.last?String(e.result.pass):'';
          bench.dataset.nfPlan=s.plan?.label||'';
        }
        next.disabled=!s||s.e.last||s.e.mode==='verify'||s.e.mode==='rest'||(s.e.kind==='plan'&&!s.plan);
        for(const [row,l,out] of cells){
          const d=s?.found?.[l];
          row.classList.toggle('selected',l===s?.plan?.label);
          out[0].textContent=f(d?.x,0);
          out[1].textContent=f(d?.y,0);
          out[2].textContent=f(d?.yaw);
        }
      }
      return {
        files:()=>files,
        ready(info){
          for(const b of locked)b.disabled=false;
          bench.dataset.nfLive=String(info.live);
          if(!info.live)api.note(t('Your browser first computes the run, then lets you review its camera frames and calls.','当前浏览器先计算整局，再逐步回看相机画面与调用。'));
          return {seed:first};
        },
        landmark(){
          if(Object.hasOwn(limits,cue)&&(cue!=='split'||pair()?.first))return e=>limits[cue](e)&&(wanted===1||e.move>=wanted);
          return matchMedia('(prefers-reduced-motion: reduce)').matches?looks:null;
        },
        program(c){
          split.disabled=!pair()?.first;
          config=c;frames=[];s=null;table(false);world?.clear();adjustCamera(false);
          return {file:'policy.py',size:pa?'21,827 B':'35,784 B',lines};
        },
        sourceLine,
        statement(pos,path){
          const [,from,to=from]=statements[order[pos-1]],list=statementsByFile[path];
          return list.slice(from-1,to).map(x=>x.trim()).join(' ');
        },
        value:e=>describe(e,t),
        received(e){
          if(frames.length!==e.idx)throw Error('Nonsequential SO-101 event');
          if(e.kind==='model')e.goals=calib.goal_poses_mm_deg;
          if(e.kind==='fit'&&e.pixels.length*8!==e.width*e.width*2)throw Error('SO-101 template dimensions');
          frames.push(frame(frames.at(-1),e));
          if(e.yieldFrame)e.delay=e.substeps?17:e.kind==='stage'?46:e.kind==='fit'?125:
            e.kind==='plan'||feedback(e)?560:e.kind==='model'?120:315;
        },
        paint(e){
          s=e?frames[e.idx]:null;
          adjustCamera(Boolean(e?.last||e?.mode==='verify'||e?.kind==='verify'));
          if(e?.last&&!api.playing())url(config.seed,'end');
          paint();
        }
      };
    }
  });
}
