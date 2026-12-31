
import {view} from '../program-view/view.js?v=go2';
import {upstream,pinned} from './pin.js';
import {initial,update} from './state.js';
import {prepare} from './scene.js';
import {fmt,plus,label,conditions,distance,program,value,failure} from './guide.js';

const source='https://github.com/'+pinned.repo+'/tree/'+pinned.sha;
const tests={
  main:{versions:[0,2,3],sensors:['clean'],default:3},
  stress:{versions:[0,2,3],sensors:['clean'],default:3},
  exploratory:{versions:[3],sensors:['no_push','ahead_10cm','ahead_15cm'],default:3},
  offset:{versions:[3,4],sensors:['plus15','clean','minus15','drift'],default:4},
  dev:{versions:[0,1,2,3],sensors:['clean'],default:1}
};
function layout(t,draw){
  const option=(key,en,cn)=>'<option value="'+key+'">'+t(en,cn)+'</option>';
  const select=(key,en,cn,items)=>'<select disabled class="g2-'+key+'" aria-label="'+t(en,cn)+'">'+items+'</select>';
  const testsMenu=option('main','Main','主测')+option('stress','Strong push','强推')+option('offset','X offset','X 偏差')+
    option('exploratory','Probes','探索')+option('dev','Development','开发集');
  const camera=option('track','Follow','跟随')+option('wide','Course','全场')+option('top','Top','俯视');
  const rows=[t('True X','真实 X'),t('Sensor X','传感器 X'),t('Policy X','控制输入 X')];
  const samples=rows.map((r,i)=>'<button class="g2-reading" data-sample="'+i+'"><small>'+r+'</small><b>—</b></button>').join('');
  const detail=[t('Height','高度'),t('Tilt','倾角'),t('Distance','距离'),t('Yaw','偏航'),t('Speed','速度')];
  return {id:'go2',link:source,style:new URL('./style.css',import.meta.url),
    bind:ui=>bind(ui,draw),cycles:true,followFiles:true,chunk:512,
    loading:t('Verifying the source and loading Go2 in MuJoCo…','核验原始程序，在 MuJoCo 中载入 Go2…'),
    note:t('Angrycain · Simulation only. Drag to orbit. Try V2 and V3 on the same push, then compare V3 and V4 with an X offset.',
      'Angrycain · 仅仿真。拖动旋转。用同一横推对照 V2 和 V3，再切换 X 偏差，比较 V3 与 V4。'),
    traceNote:t('The trace shows this 4 ms tick. Step through the sensor, steering and force writes. The slider returns to earlier computed states.',
      '这里显示当前 4 毫秒内的实测调用。可单步查看读数、转向和推力写入，滑块可回看之前算出的状态。'),
    top:'<strong class="go2-title">Go2</strong>'+select('test','Experiment','实验',testsMenu)+
      '<div class="g2-pol" role="group" aria-label="'+t('Controller version','控制器版本')+'"></div>'+
      select('seed','Release seed','开局种子',''),
    html:'<div class="g2-field">'+
      '<canvas class="g2-world" aria-label="'+t('Simulated Unitree Go2 walking toward a 15 cm goal circle','模拟宇树 Go2 走向半径 15 厘米的目标圈')+'"></canvas>'+
      '<div class="g2-upper"><output class="g2-clock">0.000 s</output>'+select('sensor','X observation','X 观测','')+
      select('angle','Camera','视角',camera)+'<button class="g2-home" type="button" title="'+t('Reset camera','重置视角')+'">⌖</button></div>'+
      '<div class="g2-status"><output class="g2-to"></output><output class="g2-pulse"></output></div>'+
      '<button class="g2-jump" disabled>'+t('To push','到横推')+' ↦</button></div>'+
      '<div class="g2-hud"><div class="g2-draw"><canvas class="g2-map"></canvas>'+
      '<output class="g2-map-note"></output></div>'+
      '<div class="g2-readings">'+samples+'<button class="g2-more" type="button">'+t('Details','详情')+' ↗</button></div></div>'+
      '<aside class="g2-inspector" hidden><header><strong></strong><button class="g2-close" aria-label="'+t('Close details','关闭详情')+'">×</button></header>'+
      '<p class="g2-stats"></p><div class="g2-stages"></div>'+
      '<div class="g2-act"><div class="g2-limits"></div><div class="g2-joints"></div></div>'+
      '<section class="g2-metrics" hidden>'+detail.map(n=>'<div><small>'+n+'</small><b>—</b><span></span></div>').join('')+'</section>'+
      '<p class="g2-bottom"></p></aside>'
  };
}
const show=(n,v)=>{if(n.textContent!==String(v))n.textContent=v};
const meters=(x,n=3)=>x==null?'—':fmt(x,n)+' m';
function bind(ui,make){
  const {$,all,t,signal,bench}=ui;
  const test=$('.g2-test'),pol=$('.g2-pol'),seed=$('.g2-seed'),sensor=$('.g2-sensor'),angle=$('.g2-angle');
  const home=$('.g2-home'),jump=$('.g2-jump'),time=$('.g2-clock'),force=$('.g2-pulse'),to=$('.g2-to');
  const readings=all('.g2-reading'),detail=$('.g2-inspector'),more=$('.g2-more'),close=$('.g2-close');
  const stats=$('.g2-stats'),map=$('.g2-map'),note=$('.g2-map-note');
  const chart=map.getContext('2d'),explain=$('.g2-bottom');
  const labels=conditions(t),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hidden=t('Timed','定时');
  more.disabled=true;
  let info,current,state,shown,render,trail=[],locations,pending=false;
  const pretty=()=>label(current.version,t);
  function config(test,version,seed,sensor){
    if(!Object.hasOwn(tests,test))test='main';
    const entry=tests[test],ids=info.starts[test];
    return {test,seed:ids.includes(seed)?seed:ids[0],
      version:entry.versions.includes(version)?version:entry.default,
      sensor:entry.sensors.includes(sensor)?sensor:entry.sensors[0]};
  }
  function fromURL(){
    const q=new URLSearchParams(location.search),ver=q.get('version')?.replace(/^V/i,'');
    return config(q.get('test'),ver==null?null:Number(ver),Number(q.get('seed')),q.get('sensor'));
  }
  function change(patch){
    closePanel();pending=false;
    const c={...current,...patch};
    ui.start(config(c.test,c.version,c.seed,c.sensor),!reduced);
  }
  function configure(c){
    current=c;const entry=tests[c.test],url=new URL(location.href);
    for(const [k,v] of Object.entries(c))url.searchParams.set(k,v);
    if(url.href!==location.href)history.replaceState(null,'',url);
    test.value=c.test;
    pol.replaceChildren();
    for(const v of entry.versions){
      const b=document.createElement('button');
      b.type='button';b.textContent='V'+v;b.title=label(v,t);b.dataset.v=v;
      b.setAttribute('aria-pressed',String(c.version===v));
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>{if(v!==current.version)change({version:v})};
      pol.append(b);
    }
    sensor.replaceChildren(...entry.sensors.map(k=>new Option(labels[k],k)));
    sensor.value=c.sensor;sensor.hidden=entry.sensors.length===1;
    seed.replaceChildren(...info.starts[c.test].map((n,i)=>new Option('#'+(i+1)+' · '+n,n)));
    seed.value=String(c.seed);
    jump.hidden=c.sensor==='no_push';jump.disabled=false;
    seed.title=t('Seed ','种子 ')+c.seed;
    state=initial(info.releases[c.seed]);trail=[];shown=null;
    locations=new Map();
    bench.dataset.sensor=c.sensor;bench.dataset.test=c.test;bench.dataset.policy='V'+c.version;
    closePanel();
  }
  test.onchange=()=>change({test:test.value,version:tests[test.value].default,sensor:null});
  sensor.onchange=()=>change({sensor:sensor.value});seed.onchange=()=>change({seed:Number(seed.value)});
  angle.onchange=()=>render.camera(angle.value);
  home.onclick=()=>render?.camera(angle.value);
  jump.onclick=()=>{pending=true;ui.start(current,true)};
  for(const b of all('.toggle,.step,.reset,.rv-prev,.rv-end,.rv-seek,.g2-reading,.listing,.exec-list')){
    b.addEventListener('click',()=>{pending=false;closePanel()},{capture:true});
  }
  $('.rv-seek').addEventListener('input',()=>{pending=false},{capture:true});
  function closePanel(){detail.hidden=true}
  close.onclick=()=>{closePanel();more.focus({preventScroll:true})};
  detail.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close.click()}});
  more.onclick=()=>{
    ui.pause();pending=false;detail.hidden=false;panel(shown);close.focus({preventScroll:true});
  };
  readings.forEach((button,j)=>{
    button.onclick=()=>{
      const op=j===0?'read':j===1?(['offset','exploratory'].includes(current.test)?'inject':'read'):
        shown.used!=null?'heading':'subtract';
      ui.findVisit(e=>e.op===op);
    };
  });
  const joints=$('.g2-joints');
  const jointNames=t(['Abduction','Hip','Knee'],['外展','髋','膝']);
  for(const part of ['FL','FR','RL','RR']){
    for(const name of jointNames){
      const bar=document.createElement('div');
      bar.innerHTML='<span>'+part+' · '+name+'</span><i></i><b></b>';joints.append(bar);
    }
  }
  const controls=all('.g2-joints>div');
  function panel(s){
    show($('.g2-inspector header strong'),pretty()+' · '+current.seed);
    const live=s.result||s.bounds;
    show(stats,'μ '+fmt(s.mu)+'  ·  t '+fmt(s.time)+' s  ·  '+t('Y force ','Y 推力 ')+plus(s.force,2)+' N');
    show($('.g2-stages'),t('First X ','首帧 X ')+meters(s.anchor,4)+'  ·  '+t('Brake ','停车 ')+(s.stop==null?'—':fmt(s.stop)+' s'));
    const legs=$('.g2-act'),checks=$('.g2-metrics');
    checks.hidden=!live;legs.hidden=!!live;
    if(live){
      const values=[100*live.z_min,live.tilt_max,100*live.hold_dist,live.hold_yaw,100*live.hold_speed];
      const limits=[18,40,15,12,10],units=[' cm','°',' cm','°',' cm/s'];
      all('.g2-metrics>div').forEach((r,i)=>{
        show(r.querySelector('b'),fmt(values[i],2)+units[i]);
        show(r.querySelector('span'),(i?'≤ ':'≥ ')+limits[i]+units[i]);
        r.dataset.ok=String(!i?values[i]>=limits[i]:values[i]<=limits[i]);
      });
      show(explain,t('Height and tilt use all 2,501 states. The other limits apply at all 251 samples from 9 to 10 s.',
        '高度与倾角取全部 2,501 帧。其余三项要求在最后一秒的 251 帧中逐帧满足。'));
    }else{
      const vector=s.command||s.raw||s.target;
      const mode=s.command?t('Limited torque','限幅后力矩'):s.raw?t('Requested torque','请求力矩'):t('Joint target','关节目标');
      show($('.g2-limits'),mode+' · '+(s.command||s.raw?'N·m':'rad'));
      controls.forEach((bar,j)=>{
        const x=vector?.[j],limit=s.command||s.raw?(j%3===2?45.43:23.7):3;
        const percent=Math.min(1,Math.abs(x||0)/limit)*50;
        const strip=bar.querySelector('i');
        strip.style.setProperty('--w',percent+'%');strip.style.setProperty('--l',(x<0?50-percent:50)+'%');
        show(bar.querySelector('b'),x==null?'—':plus(x,2));
      });
      show(explain,t('The first letter marks front or rear, the second left or right. Each joint holds its command for 4 ms.',
        'FL、FR、RL、RR 分别是左前、右前、左后、右后腿。每拍保持指令 4 毫秒。'));
    }
  }
  function drawMap(s){
    const w=map.clientWidth,h=map.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    if(map.width!==Math.round(w*ratio)||map.height!==Math.round(h*ratio)){
      map.width=Math.round(w*ratio);map.height=Math.round(h*ratio);
    }
    chart.setTransform(ratio,0,0,ratio,0,0);
    chart.clearRect(0,0,w,h);
    const x=n=>6+(w-12)*(n+.23)/2.67,mid=h/2;
    chart.lineCap='round';chart.strokeStyle='#53625b';chart.lineWidth=1;
    chart.beginPath();chart.moveTo(x(-.22),mid);chart.lineTo(x(2.42),mid);chart.stroke();
    const left=x(1.85),right=x(2.15);
    chart.fillStyle='#1c4c41';chart.fillRect(left,mid-8,right-left,16);
    chart.strokeStyle='#81b5a3';
    for(const v of [0,1,2]){
      chart.beginPath();chart.moveTo(x(v),mid-5);chart.lineTo(x(v),mid+5);chart.stroke();
    }
    const truth=s.truth??s.xyz[0];
    if(s.sensor!=null){
      chart.strokeStyle='#8a9e96';chart.lineWidth=1.5;
      for(const n of [s.sensor,s.used??s.corrected]){
        if(n==null)continue;
        chart.beginPath();chart.moveTo(x(truth),mid);chart.lineTo(x(n),mid);chart.stroke();
      }
    }
    const values=[truth,s.sensor,s.used??s.corrected];
    for(const [i,n] of values.entries()){
      if(n==null)continue;
      const color=['#9edaed','#ffb375','#b4e7a4'][i],y=mid+[-.265,0,.265][i]*h;
      chart.beginPath();chart.fillStyle=color;chart.arc(x(n),y,3.5,0,Math.PI*2);chart.fill();
    }
  }
  function paint(e,c){
    const s=e?.state||initial(info.releases[c.seed]);shown=s;
    render.render(s,trail);drawMap(s);
    const inWindow=s.time>=9-1e-8;
    const cm=fmt(100*distance(s.xyz),s.result?2:1);
    show(time,fmt(s.time)+' s');
    const verdict=s.result?s.result.ok?t('Pass','通过'):t('Fail · ','未通过 · ')+failure(s.result.failure,t):null;
    show(to,(verdict?verdict+' · ':t('Goal ','距目标 '))+cm+' cm');
    to.dataset.ok=s.result?String(s.result.ok):'';
    let pulse='μ '+fmt(s.mu);
    if(s.force)pulse='Y '+plus(s.force,1)+' N';
    else if(s.phase==='save')pulse=t('Saved ','存入 ')+'x₀ '+meters(s.anchor,4);
    else if(s.phase==='subtract')pulse='x − x₀ = '+meters(s.corrected,4);
    else if(s.phase==='plan')pulse='vₓ '+plus(s.vx)+' m/s';
    else if(s.phase==='steer')pulse=t('Turn ','转速 ')+plus(s.turn)+' rad/s';
    else if(s.phase==='target')pulse='FL · '+fmt(s.target[2],2)+' rad';
    else if(s.phase==='velocity')pulse='max '+fmt(s.dq,2)+' rad/s';
    else if(s.phase==='ramp'||s.phase==='fade')pulse=t('Gait ','步幅 ')+fmt(100*s.blend,1)+'%';
    else if(s.phase==='torque'||s.phase==='bounded'){
      const v=s.command||s.raw;
      pulse=(s.command?t('Applied ','限幅后 '):t('Request ','请求 '))+fmt(Math.max(...v.map(Math.abs)),2)+' N·m';
    }
    else if(s.bounds)pulse=t('Max ','最远 ')+fmt(100*s.bounds.hold_dist,2)+' cm';
    else if(inWindow)pulse=t('Samples ','采样 ')+Math.min(251,Math.round((s.time-9)/.004)+1)+' / 251';
    else if(s.stop!=null)pulse=t('Braking','停车')+' '+fmt(s.stop)+' s';
    show(force,pulse);force.classList.toggle('active',!!s.force);
    const used=s.used??s.corrected;
    const values=[s.truth,s.sensor,used];
    show(readings[2].querySelector('small'),s.corrected!=null&&s.used==null?t('Relative X','校正 X'):t('Policy X','控制输入 X'));
    bench.dataset.phase=s.phase;
    if(s.sample!=null)bench.dataset.sample=String(s.sample);else delete bench.dataset.sample;
    for(const [i,b] of readings.entries()){
      const v=values[i],text=i===2&&c.version<3?hidden:meters(v,4);
      show(b.querySelector('b'),text);b.disabled=v==null;
      b.classList.toggle('now',i===0&&s.phase==='read'||i===1&&s.phase==='inject'||i===2&&['subtract','heading'].includes(s.phase));
    }
    show(note,(s.sample==null?t('Release','开局'):t('X at ','X 采样 ')+fmt(s.sample)+' s'));
    show(more,s.result?t('Score ↗','判定 ↗'):t('Details ↗','详情 ↗'));
    if(s.result)pending=false;
    if(pending&&s.phase==='force'&&s.force){
      pending=false;ui.pause();
    }
    if(!detail.hidden)panel(s);
  }
  const ro=new ResizeObserver(()=>{if(shown)drawMap(shown)});ro.observe(map);signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return {
    files(data){return Object.fromEntries(Object.entries(data.src).map(([k,text])=>[k,{text,link:upstream+k}]))},
    ready(data){
      info=data;
      render=make(info);
      for(const x of [test,seed,sensor,angle,jump,more])x.disabled=false;
      if($('.g2-world').dataset.engine==='kinematics'){
        angle.hidden=home.hidden=true;
        ui.note(t('WebGL 2 is unavailable. The side view projects the computed Go2 joint transforms. Simulation only.',
          '当前环境没有 WebGL 2，侧视图按 Go2 实际关节位姿投影。仅仿真。'));
      }
      return fromURL();
    },
    program(c){
      configure(c);const spec=program(c,t);
      for(const [p,,,file='policy.py'] of spec.lines)locations.set(p,file);
      return spec;
    },
    value(e,c){return value(e,c,t)},
    received(e,c){
      if(!locations.has(e.pos))throw Error('Unknown source stop '+e.pos);
      e.state=state=update(state,e,c);
      if(e.op==='advance'||e.op==='reset')trail.push(state.xyz);
    },
    delay(){
      if(pending)return 1;
      if(shown.k===0&&shown.phase!=='advance')return 235;
      if(shown.phase==='force'||shown.phase==='brake')return 320;
      if(shown.phase==='steer'||shown.phase==='hold')return 115;
      return 10;
    },
    resume:closePanel,
    paint(e,c){if(c)paint(e,c)}
  };
}
export async function mount(options){
  const canvas=document.createElement('canvas');
  const prepareView=await prepare(canvas,options.signal);
  if(options.signal.aborted)return;
  const screen=layout(options.tr,create);
  function create(info){
    const placeholder=options.panel.querySelector('.g2-world');
    canvas.className='g2-world';canvas.setAttribute('aria-label',placeholder.getAttribute('aria-label'));
    placeholder.replaceWith(canvas);
    return prepareView(info);
  }
  return view(options,screen);
}
