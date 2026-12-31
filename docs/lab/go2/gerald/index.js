import {view} from '../../program-view/view.js?v=go2-rise';
import {verified} from '../../upstream.js';
import {prepare} from './scene.js';
import {project,landmarks,faultTests} from './state.js';
import {program,value,fmt,phases,modes,reason} from './guide.js';
import {about,actuators,sensors,score} from './inspect.js';
import {pin} from './pin.js';

const source='https://github.com/geraldpeng6/robot-homework/',root=source+'tree/'+pin.rev+'/walk/',
      code=source+'blob/'+pin.rev+'/walk/';
const labels=t=>({about:t('Setup','考场'),sensors:t('Sensors','观测'),motors:t('Motors','电机'),score:t('Score','判分')});
const drawers={about,sensors,motors:actuators,score};
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};
const f=fmt;
const valid=v=>Number.isInteger(v)&&v>=0&&v<=4294967295;
const phase=(s,t)=>s.phase==='起'&&!s.rise?t('Calibrate','校准'):phases(t)[s.phase];
const drop=(key,label,opts={})=>'<select class="gw-'+key+'" aria-label="'+label+'" disabled>'+
  Object.entries(opts).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>';

async function scores(signal){
  const hash=pin.assets['exam.bin'];
  const r=await fetch(new URL('exam.bin?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Scores '+r.status);
  const bytes=await verified(await r.arrayBuffer(),hash);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

function layout(t,bind){
  const tabs=Object.entries(labels(t)).map(([k,v])=>'<button data-gw="'+k+'" disabled>'+v+'</button>').join('');
  const views={track:t('Follow','跟随'),side:t('Side','侧面'),top:t('Above','俯视'),course:t('Course','全程')};
  const intro=t('Gerald · MuJoCo only. Jump to a decision, then use Step. The controller sees joint and IMU readings. Open Score to compare the published seed.',
    'Gerald · 仅 MuJoCo 仿真。跳到指定决策后可单步。程序只看关节和 IMU 等输入，在判分中对照原作记录。');
  return {
    id:'go2-gerald',noteId:'zou4',link:root,style:new URL('./style.css',import.meta.url),
    cycles:true,showInitial:true,chunk:1408,seekChunk:896,followFiles:true,bind,
    loading:t('Checking the original Go2 exam and loading MuJoCo…','核验 Go2 原始考场并加载 MuJoCo…'),
    note:intro,
    traceNote:t('Actual Python calls within the current decision. Pick a visit to see its state. Step stops after one marked statement. Play advances several ticks at a time.',
      '本次决策中实际发生的 Python 调用。点选可回看该步。单步执行一个标出的语句，播放时每次推进数个周期。'),
    top:'<strong class="go2-title">Go2</strong>'+
      drop('test',t('Go2 exam','Go2 考场'),modes(t))+drop('seed',t('Seed','种子'))+
      '<button class="gw-settings" title="'+t('Custom seed','自选种子')+'" aria-label="'+t('Custom seed','自选种子')+'" disabled>＋</button>',
    html:'<div class="gw-field">'+
      '<canvas class="gw-world" aria-label="'+t('Go2 from the simulated joint positions','按实际仿真关节姿态绘制 Go2')+'"></canvas>'+
      '<canvas class="gw-drift" width="192" height="192" hidden></canvas>'+
      '<div class="gw-top"><output class="gw-time">0.000 s</output><output class="gw-phase"></output>'+
        drop('angle',t('Camera','视角'),views)+'<button class="gw-home" aria-label="'+t('Reset camera','重置视角')+'" disabled>⌖</button></div>'+
      '<div class="gw-low"><button class="gw-status" disabled></button><div class="gw-go">'+drop('jump',t('Seek a decision','跳到决策'))+
      '<button class="gw-arrow" aria-label="'+t('Run to selected operation','运行到所选步骤')+'" disabled>↦</button></div></div></div>'+
      '<div class="gw-hud"><div class="gw-read">'+
      [t('Packet age','帧龄'),t('Est. speed','估计前速'),t('Travel now','当前前进'),t('Torque','力矩比')].map((name,i)=>
        '<button class="gw-val" data-m="'+i+'" disabled><small>'+name+'</small><b>—</b></button>').join('')+
      '</div><div class="gw-tabs">'+tabs+'</div></div>'+
      '<aside class="gw-panel" hidden><header><strong></strong><button class="gw-close" aria-label="'+t('Close','关闭')+'">×</button></header>'+
      '<div class="gw-main"></div></aside>'
  };
}

function driftPlot(canvas,s,t){
  canvas.hidden=!s?.stop;
  if(canvas.hidden)return;
  const g=canvas.getContext('2d'),[x,y,yaw]=s.stop,c=Math.cos(yaw),d=Math.sin(yaw);
  const dx=s.measure[1][0]-x,dy=s.measure[1][1]-y;
  // Stop-centred XY is rotated for display only. The distance and yaw
  // thresholds are evaluated independently by the original judge.
  const a=dx*c+dy*d,b=dy*c-dx*d;
  const radius=30*Math.min(1,.057/Math.max(.0001,s.drift));
  const u=48+radius*a/.05,v=39-radius*b/.05;
  const ink=s.drift>.05?'#ffa983':'#79ecc7';
  g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,96,96);
  g.lineWidth=1;g.strokeStyle='#6a8989';g.beginPath();g.moveTo(48,5);g.lineTo(48,73);g.moveTo(11,39);g.lineTo(85,39);g.stroke();
  g.strokeStyle='#f8fcfc';g.lineWidth=1.5;g.beginPath();g.arc(48,39,radius,0,Math.PI*2);g.stroke();
  g.lineWidth=1.6;g.strokeStyle=g.fillStyle=ink;g.beginPath();g.moveTo(48,39);g.lineTo(u,v);g.stroke();
  g.beginPath();g.arc(u,v,3.6,0,Math.PI*2);g.fill();
  g.font='600 12px system-ui';g.textAlign='center';g.fillStyle='#fff';g.fillText(t('5 cm limit','5 厘米上限'),48,87);
  canvas.title=t('Current stop displacement. Ring radius 5 cm.','相对停稳起点的当前位移。圆环半径 5 厘米。');
}
function bind(ui,make,archive){
  const {$,all,signal,t,bench}=ui;
  const test=$('.gw-test'),seed=$('.gw-seed'),jump=$('.gw-jump'),go=$('.gw-arrow'),angle=$('.gw-angle');
  const mode=$('.gw-phase'),time=$('.gw-time'),status=$('.gw-status'),reads=all('.gw-val');
  const detail=$('.gw-panel'),body=$('.gw-main'),drawerName=$('.gw-panel strong');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const names=modes(t);
  let renderer,c,shown,current,trail,marks,count,marksAt,lastFocus;
  function close(){
    if(!detail.hidden){detail.hidden=true;lastFocus?.focus({preventScroll:true})}
  }
  function load(k,n,play=!reduce){
    close();ui.start({test:k,seed:n},play);
  }
  function open(name){
    if(!c)return;
    ui.pause();lastFocus=document.activeElement;
    drawerName.textContent=labels(t)[name]+' · '+c.seed;
    body.innerHTML=drawers[name](shown,c,t,archive,code);
    detail.hidden=false;detail.scrollTop=0;
    const form=body.querySelector('form');
    if(form){
      const input=form.querySelector('input');
      form.onsubmit=e=>{
        e.preventDefault();const n=input.valueAsNumber;
        if(valid(n))load(c.test,n);
      };
    }
    $('.gw-close').focus({preventScroll:true});
  }
  $('.gw-close').onclick=close;
  $('.gw-settings').onclick=()=>{open('about');body.querySelector('input')?.focus({preventScroll:true})};
  for(const b of all('[data-gw]'))b.onclick=()=>open(b.dataset.gw);
  status.onclick=()=>open('score');
  reads.forEach((b,i)=>b.onclick=()=>open(['sensors','sensors','score','motors'][i]));
  document.addEventListener('keydown',e=>{
    if(!detail.hidden&&e.key==='Escape'){e.preventDefault();close()}
  },{signal});
  test.onchange=()=>load(test.value,c.seed);
  seed.onchange=()=>load(c.test,+seed.value);
  angle.onchange=()=>renderer.camera(angle.value);
  $('.gw-home').onclick=()=>renderer.camera(angle.value);
  go.onclick=()=>{
    close();const key=jump.value,index=marksAt.get(key);
    // Reuse the standard history control to revisit a computed landmark.
    // Otherwise advance the actual worker until the first matching operation.
    if(index!=null){
      const seek=$('.rv-seek');seek.value=index;seek.dispatchEvent(new Event('input'));
    }else ui.forwardTo(marks.find(([k])=>k===key)[2]);
  };
  // Small screens still show every digit. The wider picker also gives
  // the published row number. All mode and seed values stay identical.
  const head=$('.stage-head');
  const narrow={main:t('Main','主卷'),sensor_blink:t('Gaps','断帧'),
    official2:t('UT 2 ms','宇树 2 ms'),official5:t('UT 5 ms','宇树 5 ms')};
  function fitHeader(){
    const option=$('.walking-picker option[value="zou4"]');
    if(!option||!head.clientWidth||!seed.length)return;
    const tight=head.clientWidth<450;
    if(seed.dataset.tight===String(tight))return;
    option.label=tight?t('Go2 rise','Go2 起身'):option.text;
    for(const o of test.options)o.label=tight?narrow[o.value]||o.text:o.text;
    for(const o of seed.options)o.label=tight?o.value:o.text;
    seed.dataset.tight=tight;
  }
  const ro=new ResizeObserver(fitHeader);ro.observe(head);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  function config(x){
    close();c=x;
    const q=new URL(location.href);
    for(const k of ['version','sensor'])q.searchParams.delete(k);
    for(const [key,v] of Object.entries({walk:'gerald',...c}))q.searchParams.set(key,v);
    if(q.href!==location.href)history.replaceState(null,'',q);
    test.value=c.test;
    const allRows=archive.exam[c.test];
    const inRange=c.seed>=allRows[0][0]&&c.seed<=allRows.at(-1)[0];
    const checks=document.createElement('optgroup');checks.label=t('Self-check','原作自测');
    for(const s of [5000000,5000001])checks.append(new Option(t('Check · ','自测 · ')+s,s));
    const menu=[checks];
    if(!inRange&&![5000000,5000001].includes(c.seed)){
      const custom=document.createElement('optgroup');custom.label=t('Custom','自选');
      custom.append(new Option(t('Custom · ','自选 · ')+c.seed,c.seed));
      menu.unshift(custom);
    }
    const groups=new Map();
    for(let i=0;i<allRows.length;i++){
      const [s,pass,,why]=allRows[i],k=pass?'ok':why[0];
      if(!groups.has(k)){
        const group=document.createElement('optgroup');
        group.label=t('Published · ','原作 · ')+(pass?t('Pass','通过'):reason(k,t));
        groups.set(k,group);
      }
      groups.get(k).append(new Option('#'+(i+1)+' · '+s,s));
    }
    const success=groups.get('ok');groups.delete('ok');menu.push(...groups.values(),success);
    if(seed.dataset.test!==c.test||!seed.querySelector('option[value="'+c.seed+'"]')||seed.dataset.custom==='1'){
      seed.replaceChildren(...menu);delete seed.dataset.tight;seed.dataset.test=c.test;seed.dataset.custom=String(Number(!inRange&&![5000000,5000001].includes(c.seed)));
    }
    seed.value=c.seed;fitHeader();seed.title=t('Seed ','种子 ')+c.seed;
    trail=[];shown=current=null;marks=landmarks(c.test,t);count=0;marksAt=new Map();
    jump.replaceChildren(...marks.map(([k,v])=>new Option(v,k)));
    jump.value=c.test==='push'||c.test==='topple'?'force':c.test.startsWith('sensor_')?'gap':c.test==='slip'?'hold':'walk';
    bench.dataset.test=c.test;bench.dataset.seed=c.seed;
    for(const k of ['verdict','step','world','read','ctrl','stage','why'])delete bench.dataset[k];
  }
  function paint(e){
    shown=e?.state;
    $('.gw-world').style.visibility=shown?'visible':'hidden';
    driftPlot($('.gw-drift'),shown,t);
    if(!shown){
      text(mode,'Go2');text(time,'—');text(status,t('Drawing start…','开局中…'));
      status.dataset.ok='';for(const b of reads){text(b.lastElementChild,'—');b.dataset.hot='false'}
      return;
    }
    const s=shown,v=s.result,a=s.age,fast=faultTests.includes(c.test),p=s.phase;
    renderer.render(s,trail,c.test);
    text(mode,phase(s,t));
    text(time,f(s.phase==='settle'?s.time:s.trial)+' s');
    const arr=[a==null?'—':Math.round(1000*a)+' ms',
      s.estimate?f(s.estimate[0],2)+' m/s':'—',s.forward==null?'—':f(s.forward,2)+' m',
      s.ratio==null?'—':f(100*s.ratio,1)+'%'];
    reads.forEach((b,j)=>{
      text(b.lastElementChild,arr[j]);
      b.dataset.hot=String(j===0?s.stale:j===3?s.ratio>1:false);
    });
    const advance=f(100*(s.drift||0),2)+' cm';
    const note=v?(v.passed?t('Pass','通过')+' · '+(fast?(v.safety_delay_s==null?'—':f(v.safety_delay_s*1000,0)+' ms'):t('10 s ','十秒 ')+f(v.forward_m)+' m'):
      t('Fail · ','未过 · ')+v.reasons.map(k=>reason(k,t)).join(', ')):
      s.pad.some(Boolean)?(s.pad[3]||s.pad[4]||s.pad[5]?t('Twist · 60 N·m','扭转 · 60 N·m'):t('Push · ','推力 · ')+f(Math.hypot(...s.pad),1)+' N'):
      s.stale?t('Held · ','冻结 · ')+f(a*1000,0)+' ms':
      p==='settle'?t('One-second settle','落定一秒'):
      p==='起'&&!s.rise?t('Gyro · ','陀螺仪 · ')+(s.bias?.[0]||0)+' / 500':
      p==='起'?t('Rise · ','起身 · ')+f(100*s.rise,0)+'%':
      p==='站'&&s.begin==null?t('Weigh · ','估重 · ')+(s.scale?.[0]||0)+' / 250':
      p==='软'?t('Tilt · ','倾角 · ')+f(s.tilt,1)+'°':
      s.stop?t('Drift · ','停后漂移 · ')+advance:
      s.walkTime!=null?t('Walk · ','行走 · ')+f(s.walkTime,2)+' s':'P.step';
    text(status,note);status.title=note;status.dataset.ok=v?String(v.passed):'';
    mode.dataset.warning=String(!!s.limp);
    bench.dataset.step=e.op;bench.dataset.world=f(s.time,4);bench.dataset.stage=p;
    bench.dataset.read=String(s.lastRead??'');bench.dataset.ctrl=f(s.ctrl?.[0],6);
    if(v){bench.dataset.verdict=v.passed;bench.dataset.why=v.reasons.join(',')}
    else{delete bench.dataset.verdict;delete bench.dataset.why}
  }
  return {
    ready(info){
      renderer=make(info);
      for(const n of all(':is(.gw-field,.gw-hud,.stage-head) :is(button,select)'))n.disabled=false;
      if($('.gw-world').dataset.engine==='kinematics'){
        angle.hidden=$('.gw-home').hidden=true;
        ui.note(t('No WebGL 2. The side projection uses actual simulated joints. Simulation only.',
          '当前环境没有 WebGL 2。侧视投影使用仿真中的真实关节位姿。仅仿真。'));
      }
      const q=new URLSearchParams(location.search),k=q.get('test'),s=Number(q.get('seed'));
      return {test:Object.hasOwn(names,k)?k:'main',seed:q.get('seed')&&valid(s)?s:5000000};
    },
    files(info){
      return Object.fromEntries(Object.entries(info.src).map(([k,v])=>[k,{text:v,link:code+k}]));
    },
    program(x){config(x);return program(x.test,t)},
    value(e){return value(e,t)},
    received(e){
      e.state=current=project(current,e,c.test);
      if(e.op==='physics')trail.push(current.q);
      for(const [k,,check] of marks)if(!marksAt.has(k)&&check(e))marksAt.set(k,count);
      count++;
    },
    delay(){
      if(!shown)return 1;
      if(shown.op==='start')return 350;
      if(shown.lastRead===1&&shown.op!=='contact')return 128;
      if(['standing','walk','begin','braked','protect','motion','safe','limits','still','travel'].includes(shown.op))return 295;
      if(shown.op==='shove'||shown.op==='twist'||shown.op==='lost'||shown.op==='limp')return 240;
      return 8;
    },
    resume:close,
    paint(e,x){if(x)paint(e)}
  };
}

export async function mount(options){
  const canvas=document.createElement('canvas');
  const [show,data]=await Promise.all([prepare(canvas,options.signal),scores(options.signal)]);
  if(options.signal.aborted)return;
  const make=info=>{
    const el=options.panel.querySelector('.gw-world');
    canvas.className=el.className;canvas.setAttribute('aria-label',el.getAttribute('aria-label'));
    el.replaceWith(canvas);return show(info);
  };
  return view(options,layout(options.tr,ui=>bind(ui,make,data)));
}
