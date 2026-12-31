import {view} from '../program-view/view.js?v=step6';
import {stage} from './scene.js';
import {sha,base} from './pin.js';
import {names,program,value,flip,deg,round,duration,faults} from './guide.js';

const params=['trick','slope','speed','friction','region','method'];
const same=(a,b)=>params.every(k=>a[k]===b[k]);
const family='g1-snowboard';
const source=base+'/tree/'+sha;
const unit=(n,k)=>round(n,k)+'°';
const meters=n=>round(n,2)+' m';

function layout(t){
  const choose=t('Course and calibration','坡道与标定');
  const pair=t('Compare the same trick at 38°','同一动作在 38° 下对比');
  return {
    id:family,link:source,style:new URL('style.css',import.meta.url),
    bind,chunk:48,followFiles:true,
    loading:t('Checking the original programs, loading G1 and compiling the course…',
      '正在核验原作程序、载入 G1 并编译坡道…'),
    note:t('kk-wjl · Drag to orbit. Compare the two 38° runs below. Linear calibration uses the true slope once before launch. The controller reads time and joint state. The scenery is for viewing only.',
      'kk-wjl · 拖动可旋转视角。试试下方两种 38° 设置。插值版出发前接收一次真实坡度，控制器运行中读取时间与关节状态。远景仅供观看。'),
    top:'<strong class="snow-title">'+t('G1 snowboard','G1 单板')+'</strong>'+
      '<select class="snow-trick" disabled aria-label="'+t('Trick','选择动作')+'"></select>'+
      '<button class="snow-course" disabled title="'+choose+'" aria-label="'+choose+'">'+t('Course','坡道')+'</button>',
    html:'<div class="snow-live">'+
      '<div class="snow-space"><canvas class="snow-canvas" aria-label="'+t('G1 and snowboard. Drag to orbit.','G1 与单板。拖动可旋转视角。')+'"></canvas>'+
        '<div class="snow-clock"><b></b><span></span></div>'+
        '<div class="snow-setup" hidden></div>'+
        '<select class="snow-angle" aria-label="'+t('Camera','视角')+'">'+
          '<option value="track">'+t('Follow','跟随')+'</option><option value="side">'+t('Side','侧面')+'</option>'+
          '<option value="along">'+t('Chase','追随')+'</option><option value="wide">'+t('Course','全景')+'</option></select>'+
        '<button class="snow-home" aria-label="'+t('Reset view','恢复视角')+'" title="'+t('Reset view','恢复视角')+'">↺</button>'+
        '<output class="snow-hint"></output>'+
        '<div class="snow-telemetry"><span class="snow-rotation"></span><span class="snow-travel"></span><span class="snow-force"></span></div>'+
        '<button class="snow-verdict" hidden><b></b><span></span><strong>↗</strong></button></div>'+
      '<div class="snow-meter"><select class="snow-joint" aria-label="'+t('Select one of 29 joints','选择关节，共 29 个')+'"></select>'+
        '<div class="snow-read"><div class="snow-angle-line"><i></i><b></b></div><div class="snow-state"></div></div>'+
        '<div class="snow-drive"><div class="snow-bar"><i></i></div><div class="snow-effort"></div></div></div>'+
      '<div class="snow-presets" role="group" aria-label="'+pair+'">'+
        '<button data-choice="0">'+t('Nominal','标准')+'</button>'+
        '<button data-choice="1">'+t('38° fixed','38° 固定参数')+'</button>'+
        '<button data-choice="2">'+t('38° linear','38° 线性插值')+'</button></div></div>'+
      '<form class="snow-form" hidden><header><strong>'+choose+'</strong><button type="button" aria-label="'+t('Close','关闭')+'">×</button></header>'+
        '<label>'+t('Slope (°)','斜坡角度 (°)')+'<input required name="slope" type="number" min="34" max="43" step="any"></label>'+
        '<label>'+t('Speed (m/s)','初速度 (米/秒)')+'<input required name="speed" type="number" min="15.2" max="16.8" step="any"></label>'+
        '<label>'+t('Friction multiplier','摩擦倍率')+'<input required name="friction" type="number" min="0.75" max="1.25" step="any"></label>'+
        '<label>'+t('Apply friction to','调整摩擦的区域')+'<select name="region"><option value="both">'+t('Both surfaces','全部')+
          '</option><option value="lip">'+t('Launch','起跳台')+'</option><option value="runout">'+t('Landing','着陆坡面')+'</option></select></label>'+
        '<label>'+t('Calibration','坡度标定')+'<select name="method"><option value="fixed">'+t('Fixed','固定')+
          '</option><option value="linear">'+t('Linear','线性插值')+'</option><option value="closest">'+t('Nearest','最近邻')+'</option></select></label>'+
        '<p>'+t('The four steep profiles allow calibration from 38° to 40°. Custom runs do not count toward the original benchmark.','四种陡坡动作在 38° 到 40° 内可以标定。自选试验不计入原作标准成绩。')+'</p>'+
        '<button type="submit">'+t('Start run','开始本局')+' →</button></form>'+
      '<div class="snow-report" hidden><header><strong></strong><button aria-label="'+t('Close','关闭')+'">×</button></header><dl></dl><p></p></div>'
  };
}

function bind(ui){
  const {$,all,t,signal,bench}=ui;
  const trick=$('.snow-trick'),course=$('.snow-course'),canvas=$('.snow-canvas'),angle=$('.snow-angle'),home=$('.snow-home');
  const clock=$('.snow-clock b'),phase=$('.snow-clock span'),hint=$('.snow-hint');
  const joint=$('.snow-joint'),dial=$('.snow-angle-line'),drive=$('.snow-bar i'),mode=$('.snow-effort');
  const presets=all('.snow-presets button'),form=$('.snow-form'),fields=form.elements;
  const verdict=$('.snow-verdict'),report=$('.snow-report');
  const labels=names(t);
  let current,shown,render,nominal,steep,limits,trail=[];
  const ready=[trick,course,angle,home,joint,...presets];
  ready.forEach(b=>b.disabled=true);
  function initial(){
    const search=new URLSearchParams(location.search);
    const key=search.get('trick')?.replaceAll(' ','+');
    const ref=nominal.get(key)||nominal.get('double_front');
    const c={...ref};
    for(const [name,param,lo,hi] of [['slope','slope',34,43],['speed','velocity',15.2,16.8],['friction','snowGrip',.75,1.25]]){
      const n=Number(search.get(param));
      if(n>=lo&&n<=hi)c[name]=n;
    }
    if(['lip','runout'].includes(search.get('surface')))c.region=search.get('surface');
    const method=search.get('calibration');
    if(['linear','closest'].includes(method)&&allow(c))c.method=method;
    return c;
  }
  function allow(c){return steep.has(c.trick)&&c.slope>=38&&c.slope<=40}
  function cases(c){
    const original=nominal.get(c.trick);
    const sameTerrain={...nominal.get(steep.has(c.trick)?c.trick:'double_front'),slope:38};
    return [original,sameTerrain,{...sameTerrain,method:'linear'}];
  }
  function close(){
    if(!form.hidden){form.hidden=true;course.focus({preventScroll:true})}
    if(!report.hidden){report.hidden=true;verdict.focus({preventScroll:true})}
  }
  function calibration(){
    fields.method.disabled=!allow({trick:current.trick,slope:fields.slope.valueAsNumber});
    if(fields.method.disabled)fields.method.value='fixed';
  }
  function set(c){
    close();
    ui.start(c);
  }
  presets.forEach((b,i)=>b.onclick=()=>set(cases(current)[i]));
  trick.onchange=()=>set(nominal.get(trick.value));
  form.querySelector('header button').onclick=report.querySelector('header button').onclick=close;
  fields.slope.oninput=calibration;
  course.onclick=()=>{
    if(!form.hidden)return close();
    close();ui.pause();
    for(const k of params.slice(1))fields[k].value=current[k];
    calibration();form.hidden=false;fields.slope.focus({preventScroll:true});fields.slope.select();
  };
  form.onsubmit=event=>{
    event.preventDefault();
    const c={...current};
    for(const k of ['slope','speed','friction'])c[k]=fields[k].valueAsNumber;
    c.region=fields.region.value;
    c.method=fields.method.value;
    set(c);
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(!form.hidden||!report.hidden)){e.preventDefault();close()}
  },{signal});
  angle.onchange=()=>render.camera(angle.value);
  home.onclick=()=>{angle.value='track';render.camera(angle.value)};
  function configure(c){
    current=c;shown=null;trail=[];
    form.hidden=report.hidden=true;
    trick.value=c.trick;
    const mark=[unit(c.slope,2),round(c.speed,2)+' m/s'];
    if(c.friction!==1)mark.push('×'+round(c.friction,3)+' '+c.region);
    if(c.method!=='fixed')mark.push(c.method);
    course.textContent=mark[0]+' ▾';
    course.title=mark.join(' · ');
    const custom=$('.snow-setup');
    custom.hidden=cases(c).some(test=>same(c,test));
    const translation={fixed:t('fixed','固定'),linear:t('linear','插值'),closest:t('nearest','最近邻'),
      both:t('both','全程'),lip:t('launch','跳台'),runout:t('runout','坡面')};
    custom.textContent=round(c.speed,2)+' m/s · '+translation[c.method]+
      (c.friction!==1?' · '+translation[c.region]+' ×'+round(c.friction,4):'');
    bench.dataset.trick=c.trick;bench.dataset.calibration=c.method;bench.dataset.slope=c.slope;
    for(const [i,s] of cases(c).entries()){
      const b=presets[i];
      b.setAttribute('aria-pressed',String(same(c,s)));
      b.title=labels[s.trick]+' · '+unit(s.slope,2)+' · '+s.method+' · 16 m/s';
      if(i===0)b.textContent=t('Nominal','标准')+' '+unit(s.slope,2);
      if(i>0){
        const key=steep.has(c.trick)?'':t('2× front ','双前翻 ');
        b.textContent=key+(i===1?t('38° fixed','38° 固定'):t('38° linear','38° 插值'));
      }
    }
  }
  function meter(e){
    const i=+joint.value;
    const state=$('.snow-state'),observed=dial.querySelector('i'),desired=dial.querySelector('b');
    const pending=!e||e.kind==='reset'||e.kind==='target'||e.kind==='flip_target';
    const range=r=>50+50*Math.max(-1,Math.min(1,r));
    const measured=e?.q[7+i],goal=e?.target[i];
    observed.hidden=desired.hidden=!e;
    if(e){
      observed.style.left=range(measured/Math.PI)+'%';
      desired.style.left=range(goal/Math.PI)+'%';
    }
    state.textContent=e?unit(deg(measured),1)+' → '+unit(deg(goal),1):t('Angle → target','实测 → 目标角');
    state.title=t('Measured → target · −180° to +180°','实测 → 目标角 · 范围 ±180°');
    const torque=pending?0:e.ctrl[i],limit=limits[2*i+(torque>=0?1:0)];
    const fill=range(torque/Math.abs(limit));
    drive.style.left=Math.min(50,fill)+'%';drive.style.width=Math.abs(fill-50)+'%';
    drive.classList.toggle('clipped',Math.abs(torque)>Math.abs(limit));
    mode.textContent=pending?t('τ pending','待算力矩'):'τ '+round(torque,1)+' N·m';
    mode.title=t('Requested torque before the motor limit','电机限幅前的请求力矩')+' · '+limits[2*i]+' … '+limits[2*i+1]+' N·m';
    bench.dataset.joint=i;
  }
  joint.onchange=()=>meter(shown);
  function result(e){
    const r=e.result;
    const ok=r.passed?t('Pass','通过'):t('Fail','未通过');
    verdict.querySelector('b').textContent=ok;
    verdict.querySelector('span').textContent=r.passed?
      t('Ride out ','滑出 ')+meters(r.ride_y)+(r.long_exit===null?'':r.long_exit?t(' · stable',' · 稳定'):t(' · unstable',' · 未保持稳定')):faults(t,r);
    report.querySelector('strong').textContent=labels[r.trick]+' · '+ok;
    report.querySelector('p').textContent=r.passed?
      t('The original verifier accepts this run. A result applies only to the selected course and initial conditions.',
        '原作判定本次通过，仅对所选坡道与初始条件有效。'):
      t('Failed checks · ','未通过的检查 · ')+faults(t,r);
    const dl=report.querySelector('dl');
    dl.replaceChildren();
    function row(label,text){
      const a=document.createElement('dt'),b=document.createElement('dd');
      a.textContent=label;b.textContent=text;dl.append(a,b);
    }
    row(t('Setup','设置'),unit(r.slope,3)+' · '+round(r.speed,2)+' m/s · '+r.method);
    row(t('Takeoff / landing','起跳 / 着陆'),duration(e.lift||0)+' / '+(r.land==null?'—':duration(e.land)));
    row(t('Landing / final heading','着陆 / 终点朝向'),unit(r.heading,2)+' / '+unit(r.final,2));
    if(r.flip_deg!=null)row(t('Landing flip','着陆时翻转角'),unit(r.flip_deg,2));
    row(t('Left / right grip','左手 / 右手抓板'),round(r.left_s,3)+' / '+round(r.right_s,3)+' s');
    row(t('Peak body force','身体接触力峰值'),round(r.body_N,1)+' N');
    row(t('Ride out (Δy)','滑出 (Δy)'),meters(r.ride_y));
    if(r.long_exit!=null)row(t('Long exit','长距离稳定性'),r.long_exit?t('Pass','通过'):t('Fail','未通过'));
  }
  verdict.onclick=()=>{
    if(!shown?.last)return;
    ui.pause();report.hidden=false;report.querySelector('button').focus({preventScroll:true});
  };
  function display(e,c){
    shown=e;
    render.render(e,c,trail);meter(e);
    bench.dataset.phase=e?.kind||'';bench.dataset.tick=e?.tick||0;
    bench.dataset.outcome=e?.last?e.result.passed?'pass':'miss':'';
    verdict.hidden=!e?.last;
    if(!e?.last)report.hidden=true;
    clock.textContent=e?duration(e.tick):'—';
    hint.textContent=e?'':t('Press Play or Step to begin','点击运行或单步开始');
    phase.textContent=!e?'':e.land!=null?t('Runout','着陆段'):e.lift!=null&&e.tick-e.lift>3&&e.q[37]>-.9?t('In flight','腾空'):t('Launch','起跳台');
    const axis=flip(c.trick);
    $('.snow-rotation').textContent=!e?'':(axis?t('Flip ','翻转 '):t('Turn ','转向 '))+unit(deg(axis?e.flip:e.yaw),0);
    $('.snow-travel').textContent=e?'y '+meters(e.q[37]):'';
    if(e){
      const a=e.kind==='integrate'?e.peak:e.force,big=Math.max(...a);
      const key=big<=.1?t('No contact','无接触'):[t('L hand','左手'),t('R hand','右手'),t('Lip','起跳台'),t('Slope','坡面'),t('Body','身体')][a.indexOf(big)];
      const press=$('.snow-force');
      press.textContent=key+(big>.1?' '+round(big,big<1?1:0)+' N':'');
      press.title=(e.kind==='integrate'?t('Peak since previous motion stop','上个运动停点以来的峰值'):t('Last measured force','最近一次采样的接触力'))+' · '+a.map(n=>round(n,2)).join('/')+' N';
      if(e.last)result(e);
    }else $('.snow-force').textContent='';
  }
  return {
    files(info){return Object.fromEntries(Object.entries(info.src).map(([k,text])=>[k,{text,link:base+'/blob/'+sha+'/'+k}]))},
    ready(info){
      nominal=new Map(info.nominal.map(c=>[c.trick,c]));
      steep=new Set(info.flips);limits=info.geometry.limits;
      for(const [label,s] of [[t('Standard · 34.99°','标准坡 · 34.99°'),false],[t('Steep · 40°','陡坡 · 40°'),true]]){
        const list=document.createElement('optgroup');list.label=label;trick.add(list);
        for(const key of nominal.keys())if(steep.has(key)===s)list.append(new Option(labels[key],key));
      }
      const cn={left:'左',right:'右',knee:'膝',waist:'腰',hip:'髋',ankle:'踝',shoulder:'肩',elbow:'肘',wrist:'腕',pitch:'俯仰',yaw:'偏航',roll:'横滚'};
      info.geometry.joints.forEach((name,i)=>{
        const parts=name.split('_').filter(k=>k!=='joint');
        const en=parts.map(k=>k==='left'?'L':k==='right'?'R':k).join(' ');
        const option=new Option(t(en,parts.map(k=>cn[k]||k).join('')),i);
        option.title=name;joint.add(option);
      });
      joint.value='3';
      render=stage(canvas,info.geometry,signal);
      ready.forEach(b=>b.disabled=false);
      const notes=[];
      if(canvas.dataset.engine==='kinematics'){
        angle.hidden=home.hidden=true;
        notes.push(t('WebGL 2 is unavailable. The side view projects the measured body positions and board orientation.',
          '当前设备缺少 WebGL 2，侧视图展示实测的身体关节位置和板面方向。'));
      }
      if(!info.jspi)notes.push(t('This browser recomputes each prefix to reach a stop. Run to end groups the requests.',
        '该浏览器从头重算到每个停点，运行到结束可以合并计算请求。'));
      if(notes.length)ui.note(notes.join(' '));
      return initial();
    },
    program(c){configure(c);return program(c,t)},
    value(e,c){return value(e,c,t)},
    received(e){
      if(e.kind==='reset'||e.kind==='integrate')trail.push([e.tick,...e.q.slice(36,39)]);
      const row=$('.rv-row[data-pos="'+e.pos+'"]');
      if(!row||row.dataset.source!==e.file)throw Error('Unknown source location '+e.file+' L'+e.pos);
    },
    paint(e,c){if(c)display(e,c)},
    resume(){if(!report.hidden||!form.hidden)close()}
  };
}
export function mount(options){return view(options,layout(options.tr))}
