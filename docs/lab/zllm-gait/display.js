import {names} from './assets.js';
import {fmt,deg,txt} from './labels.js';

function options(pairs){
  return pairs.map(([key,name])=>`<option value="${key}">${name}</option>`).join('');
}
function select(cls,title,choices){
  return `<select class="zg-${cls}" title="${title}" aria-label="${title}">${Array.isArray(choices)?options(choices):choices}</select>`;
}
const groups=[
  ['Circuit · four stages','四段连续动作',[0,9,10]],
  ['Indoor and outdoor routes','自动走跑路线',[8,17,18,11]],
  ['Single actions','单项动作',[1,2,3,14,15,16]],
  ['Walk or run','步行与跑步',[31,4,5,6,7,12,13,19,20]],
  ['Field10 · regression inputs','Field10 · 回归开局',Array.from({length:10},(_,i)=>i+21)],
];

export function layout(t,labels){
  const trials=groups.map(([en,zh,ids])=>
    `<optgroup label="${t(en,zh)}">${options(ids.map(i=>[names[i],labels.title(i)]))}</optgroup>`).join('');
  const settings=t('Setup','设置');
  const top=`<strong class="zg-title">zLLM Gait</strong>
    ${select('trial',t('Course, task and seed','路线、任务与种子'),trials)}
    <button class="zg-setup" aria-controls="zg-config" aria-expanded="false">
      <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h3m4 0h7M2 13h8m4 0h2"/>
      <circle cx="7" cy="5" r="2"/><circle cx="12" cy="13" r="2"/></svg>${settings}</button>`;
  const flag=t('Camera and drive settings','相机与驱动设置');
  const rgb=t('Enlarge the actual head image','放大实际头部画面');
  const inspect=[
    ['input',t('Sensors','传感器')],['axes',t('22 axes','22 轴')],['bus',t('Motors','驱动')],
    ['score',t('Checks','判定')]
  ].map(([k,name])=>`<button data-monitor="${k}" aria-pressed="${k==='input'}">${name}</button>`).join('');
  const readouts=(id,n)=>`<div class="zg-tiles" data-tiles="${id}">${'<div><small></small><output></output></div>'.repeat(n)}</div>`;
  const html=`
    <div class="zg-viewport">
      <canvas class="zg-world" aria-label="${t('Berkeley Humanoid Lite. Drag to orbit, scroll to zoom.',
        'Berkeley Humanoid Lite，拖动旋转视角，滚动缩放。')}"></canvas>
      <div class="zg-heading">
        <b class="zg-action"></b><output class="zg-clock"></output><output class="zg-base"></output>
      </div>
      <button class="zg-eye" aria-pressed="false" title="${rgb}" aria-label="${rgb}">
        <canvas width="160" height="120"></canvas>
        <output></output><span></span>
      </button>
      <div class="zg-viewbar">
        ${select('angle',t('Observer camera','观察视角'),[
          ['follow',t('Follow','跟随')],['side',t('Side','侧面')],['front',t('Front','正面')],
          ['behind',t('Rear','背面')],['wide',t('Wide','全景')],['plan',t('Top','俯视')]])}
        <button class="zg-rays" aria-pressed="false" title="${t('Overlay the four latest ray hits','叠加最近采到的四束射线命中位置')}">${t('Rays','测距线')}</button>
        ${select('advance',t('Simulate until an event occurs','实算到指定事件'),[])}
      </div>
      <div class="zg-effect" hidden></div>
    </div>
    <div class="zg-monitor">
      <div class="zg-strip">${inspect}<button class="zg-table"></button></div>
      <div data-screen="input">${readouts('input',6)}</div>
      <div data-screen="axes" hidden>
        <div class="zg-jointbox">
          ${select('joint',t('Joint under inspection','查看关节'),Array.from({length:22},(_,i)=>[i,(i+1)+' · '+labels.joint(i)]))}
          <canvas class="zg-bars" width="308" height="64" title="${t('Choose a joint. White shows encoder angle and orange shows target.',
            '点击选择关节。白线为编码器角，橙线为目标角。')}"></canvas>
        </div>${readouts('axes',6)}
      </div>
      <div data-screen="bus" hidden>${readouts('bus',6)}</div>
      <div data-screen="score" hidden>${readouts('score',6)}</div>
    </div>
    <form id="zg-config" class="zg-config" hidden aria-label="${flag}">
      <div><h4>${flag}</h4><button class="zg-dismiss" type="button" aria-label="${t('Close','关闭')}">×</button></div>
      <p>${t('Run the same start with a different input or drive. Applying a change starts a fresh simulation.',
        '固定同一开局，改变输入或驱动。应用设置会从头计算。')}</p>
      <div class="zg-opts">
        <label>${t('Camera path','相机输入')}
          ${select('camera',t('Head image to policy','头部图像到控制器'),[
            ['assist',t('Assist · feed to C','辅助 · 输入控制器')],
            ['monitor',t('Monitor · log only','监看 · 仅记录')],['off',t('Off','关闭')]])}</label>
        <label>${t('Exposure rate','曝光频率')}
          ${select('frequency',t('Exposure rate','曝光频率'),[[25,'25 Hz'],[50,'50 Hz']])}</label>
        <label>${t('Joint drive','关节驱动')}
          ${select('plant',t('Drive model','驱动模型'),[['electric',t('Electrical','电气模型')],['ideal',t('Ideal','理想驱动')]])}</label>
        <label>${t('CAN slot','CAN 发送窗')}
          ${select('slot',t('CAN release phase','CAN 发送相位'),[[250,'250 µs'],[0,'0 µs']])}</label>
      </div>
      <p class="zg-conditions"></p>
      <div><button class="zg-default" type="button">${t('Preset values','预设参数')}</button>
        <button class="zg-apply" type="submit">${t('Apply and reset','应用并重置')}</button></div>
    </form>`;
  return {top,html};
}

export function landmarks(t,cfg){
  const list=[['',t('Run until…','运行到…')],['range',t('Range report','读入测距')]];
  if(cfg.camera!=='off')list.push(['image',t('Next RGB readout','下一次图像读出')]);
  if([6,8].includes(cfg.index))list.push(['plan',t('Hurdle decision','跨栏决策')]);
  if(cfg.index===4||cfg.index===8)list.push(['run',t('Run mode','进入跑步')]);
  if(cfg.points.some(a=>a[1]!==0))list.push(['slope',t('Grade over 0.03 rad','坡角超 0.03 rad')]);
  if(cfg.cameraSeed!=null)list.push(['loss',t('Stale image','图像过期')]);
  if([5,8].includes(cfg.index))list.push(['jump',t('Jump · FLOAT','起跳 · FLOAT')]);
  if([7,8].includes(cfg.index))list.push(['roll',t('Roll · INVERT','后滚 · INVERT')],['crest',t('Inverted pose','翻至倒置')]);
  return options(list);
}

const substeps=t=>[
  [0,t('Call','调用')],[1,t('Cycle','控制拍')],[25,'0.1 s'],[250,'1 s']
];
export function steps(t){return select('stepBy',t('Step unit','单步单位'),substeps(t))}

function bars(canvas,f,idx){
  const ctx=canvas.getContext('2d');
  const w=canvas.width/22,h=canvas.height;
  ctx.clearRect(0,0,canvas.width,h);
  ctx.fillStyle='#424841';ctx.fillRect(0,h/2,canvas.width,2);
  ctx.fillStyle='#455c55';ctx.fillRect(w*idx,0,w,h);
  for(let i=0;i<22;i++){
    const m=v=>Math.max(-.5,Math.min(.5,v/4))*h;
    ctx.fillStyle='#f0f8ef';ctx.fillRect(w*i+2,h/2-1,4,-m(f.obs[i]));
    ctx.fillStyle='#ff9968';ctx.fillRect(w*i+7,h/2-1,4,-m(f.request[i]));
  }
}
function eye(el,t,f){
  const cam=f.camera,canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d');
  if(cam.pixels){
    const image=ctx.createImageData(160,120),rgba=image.data;
    for(let i=0,j=0;i<cam.pixels.length;){
      rgba[j++]=cam.pixels[i++];rgba[j++]=cam.pixels[i++];rgba[j++]=cam.pixels[i++];rgba[j++]=255;
    }
    ctx.putImageData(image,0,0);
  }else ctx.clearRect(0,0,160,120);
  const view=cam.arrived?cam.view:cam.held;
  const stamp=cam.raw?cam.shot*4000:view[1];
  const age=cam.key?Math.round((f.now*1e6-stamp)/1000):null;
  el.dataset.stale=String(age>120);
  txt(el.querySelector('output'),cam.key?'RGB '+cam.key+' · '+age+'\u00a0ms':t('Await RGB','等待首帧'));
  txt(el.querySelector('span'),cam.raw?t('Exposing','曝光'):cam.arrived?t('For next tick','下拍可用'):
    cam.key?t('Held frame','当前持有'):t('160 × 120','160 × 120'));
}
const shown=(v,unit,n=2)=>Number.isFinite(v)?fmt(v,n)+(unit?' '+unit:''):'—';
function tilts(a,round=false){
  const [w,x,y,z]=a.slice(66,70);
  return [Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y)),
    Math.asin(Math.max(-1,Math.min(1,2*(w*y-z*x)))),
    Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))].map(a=>fmt(deg(a),round?0:1)).join(' ');
}
export function dashboard($,t,l){
  const meters={};
  let compact=false;
  for(const g of $('.zg-monitor').querySelectorAll('[data-tiles]'))
    meters[g.dataset.tiles]=[...g.children].map(n=>[n.firstElementChild,n.lastElementChild]);
  function render(cfg,f,tab,reference){
    const state=f.status,idx=+$('.zg-joint').value,[action,detail]=l.action(f);
    const read=f.stamp.decode!=null;const act=f.stamp.control!=null;
    const e=cfg.plant==='electric',joint=a=>shown(a,'',3);
    const pass=v=>v===true?t('Pass','通过'):v===false?t('Fail','失败'):'—';
    const outcome=f.result?.metrics;
    txt($('.zg-action'),action+' · '+detail);
    txt($('.zg-clock'),fmt(f.now,4)+' s');
    txt($('.zg-base'),'x '+fmt(f.q[0],3)+' m');
    if(cfg.camera!=='off')eye($('.zg-eye'),t,f);
    const active=tab==='axes'?t('Joint data','关节数据'):tab==='score'?t('All checks','完整判定'):
      tab==='bus'?t('CAN words','CAN 字段'):t('Inputs','输入详情');
    txt($('.zg-table'),active+' ↗');
    let values;
    if(tab==='input'){
      const load=f.loads.length?f.loads:f.pads.map(x=>Math.max(0,x-32)*.25);
      const total=(a,b)=>load.slice(a,b).reduce((x,y)=>x+y,0);
      const forces=[total(0,2),total(2,4),total(4,8)].map(x=>fmt(x,0)).join(compact?'/':' / ');
      const nav=(cfg.index===8&&[0,1].includes(f.nav[3]))||cfg.index===4;
      values=[
        [t('Range · mm','测距 · mm'),read?f.rays.map(x=>x||'–').join(' '):'—'],
        [t('IMU R P Y · °','惯导横俯偏 · °'),read?tilts(f.obs,compact):'—',read?tilts(f.obs):'—'],
        [t('L / R / arms · N','左 / 右 / 臂 · N'),act?forces:'—'],
        [t('Odometry','里程估计'),act?shown(state[12],'m',3):'—'],
        [nav?t('Width · filtered','通道宽 · 滤波'):t('Grade','坡度估计'),
          nav&&f.nav[1]>0?f.nav[1]+' mm':nav?'—':act?shown(deg(state[6]),'°',1):'—'],
        [cfg.camera==='assist'?t('To controller','控制器读入'):t('Frame input','图像输入'),
          cfg.camera==='off'?t('Off','关闭'):cfg.camera==='monitor'?t('Log only','仅记录'):
            f.use[0]?'RGB '+f.use[0]:'—']
      ];
    }else if(tab==='axes'){
      const moved=f.stamp.motor!=null;
      bars($('.zg-bars'),f,idx);
      values=[
        [t('Encoder','编码器'),read?joint(f.obs[idx]):'—'],
        [t('C target','C 目标'),act?joint(f.request[idx]):'—'],
        [t('World · rad','实姿 · rad'),joint(f.q[7+cfg.idx[idx]])],
        [t('Feed · N·m','前馈 · N·m'),act?fmt(f.request[44+idx]):'—'],
        [t('Drive · N·m','驱动 · N·m'),moved?fmt(f.power[idx]):'—'],
        [t('Net · N·m','实出 · N·m'),moved?fmt(f.power[22+idx]):'—']
      ];
    }else if(tab==='bus'){
      const cam=f.camera;
      values=[
        [t('Bus · V','母线 · V'),e&&f.stamp.motor!=null?fmt(f.power[88],3):'—'],
        [t('Electrical · W','电功率 · W'),e&&f.stamp.motor!=null?fmt(f.power[89],1):'—'],
        [t('Peak · °C','最高温 · °C'),e&&f.stamp.motor!=null?fmt(Math.max(...f.power.slice(66,88))):'—'],
        [t('Drive release','驱动发送'),fmt((cfg.delay+cfg.phase)*1e-3,0)+' µs'],
        [t('IMU sample','惯导采样'),shown(state[30]/1000,'ms',0)],
        [t(compact?'Lost / shots':'Images lost / shot','丢帧 / 曝光'),cfg.camera==='off'?'—':cam.lost+' / '+cam.count]
      ];
    }else{
      const truth=reference?.native,final=outcome??{};
      values=[
        [t('Here · browser','此处 · 浏览器'),outcome?pass(outcome.success):t('Pending','待判定')],
        [t('Distance','位移'),shown(final.distance_m,'m',3)],
        [t('Cycles','已算控制拍'),f.i+(compact?'/':' / ')+cfg.frames],
        [t(compact?'Native result':'Native reference','本机原生复测'),truth?pass(truth.pass):t('Unpaired','未对照')],
        [t('Native distance','原生位移'),shown(truth?.x,'m',3)],
        [t('Physics steps','物理步'),Math.round(state[1])]
      ];
    }
    for(const [i,[a,b]] of meters[tab].entries()){
      txt(a,values[i][0]);txt(b,values[i][1]);b.title=String(values[i][2]??b.textContent);
    }
  }
  return {render,setWidth(w){compact=w<433}};
}
