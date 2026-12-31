import {view,tag} from '../program-view/view.js?v=bones1';
import {url} from './source.js';
import {motionBytes} from './motion.js';
import {stage} from './scene.js';
import {program,value,jointName,fixed} from './guide.js';

function layout(t){
  const modes=[['pair','Side by side','并排'],['overlay','Overlay','重叠'],['only','Robot only','只看仿真']];
  const name=t('Motion','参考动作'),cam=t('Reset camera','恢复视角');
  return {
    id:'boneseed',link:url,style:new URL('style.css',import.meta.url),
    cycles:true,delay:20,chunk:736,followFiles:true,bind,
    loading:t('Opening the G1 model and the original C controller…','正在载入 G1 和原始 C 控制器…'),
    note:t('Blue shows the goal. The silver G1 uses joint and inertial feedback to follow it. Drag to orbit. Open Inputs to inspect the current command.',
      '蓝色是给定动作，银色 G1 根据关节和惯性反馈追踪它。拖动可旋转视角，点「输入」查看本轮控制量。'),
    traceNote:t('Selected C calls from this control tick, with wrapper steps mapped to the matching Python lines. Select any visit to see its values. Each pair of servo and write rows controls one joint.',
      '本轮实际记录的 C 调用，以及网页输入输出与原版 Python 的对应行。点一次调用可回看当时的值。电机求解与关节写入每两行对应一个关节。'),
    top:'<strong class="bone-title">G1</strong><select class="bone-motion" aria-label="'+name+'" disabled>'+
      '<option value="example">'+t('Boxing · 6 s','拳击 · 6 秒')+'</option>'+
      '<option value="file">'+t('Open .npz…','打开 .npz…')+'</option></select>'+
      '<button class="bone-inputs" aria-expanded="false" disabled>'+t('Inputs','输入')+'</button>',
    html:`<div class="bone">
        <div class="bone-space" data-layout="pair">
          <canvas aria-label="${t('G1 target and physical motion','G1 目标动作和仿真运动')}"></canvas>
          <div class="bone-labels"><span>${t('Reference','参考')}</span><span>${t('Simulated','仿真')}</span></div>
          <output class="bone-time"></output>
          <div class="bone-tools">
            <select class="bone-layout" aria-label="${t('View','视图')}">${modes.map(([id,a,b])=>'<option value="'+id+'">'+t(a,b)+'</option>').join('')}</select>
            <button class="bone-home" title="${cam}" aria-label="${cam}">⟲</button>
          </div>
          <div class="bone-phase"></div>
        </div>
        <div class="bone-data">
          <div class="bone-pick">
            <select class="bone-joint" aria-label="${t('Inspect joint','选择关节')}" disabled></select>
            <button class="bone-servo" disabled>servo() ↗</button>
            <button class="bone-slow" aria-pressed="false">${t('By line','逐行播放')}</button>
          </div>
          <div class="bone-measures">
            <div>${t('Goal','目标角')}<output></output></div>
            <div>${t('Actual','实际角')}<output></output></div>
            <div>${t('PD target','电机指令')}<output></output></div>
            <div>${t('Joint RMS','累计均方根')}<output></output></div>
          </div>
        </div>
        <div class="bone-sheet" hidden>
          <div><strong></strong><button class="bone-close">${t('Back to G1','返回 G1')}</button></div>
          <section></section>
        </div>
        <input type="file" accept=".npz" hidden>
      </div>`
  };
}
function bind(api){
  const {$,all,t,signal}=api,space=$('.bone-space'),layout=$('.bone-layout'),joint=$('.bone-joint');
  const motion=$('.bone-motion'),file=$('.bone input[type=file]'),phase=$('.bone-phase');
  const inputs=$('.bone-inputs'),sheet=$('.bone-sheet'),slow=$('.bone-slow'),servo=$('.bone-servo');
  const clock=$('.bone-time'),measures=all('.bone-measures output');
  const deg=x=>x==null?'—':fixed(x*180/Math.PI,1)+'°';
  let world,info,custom,config,event,j=15,slowly=false,mark=false;
  const starts=new WeakMap();
  const args=new URLSearchParams(location.search);
  function landmark(){
    const n=Number(args.get('boneTick')),k=Number(args.get('boneJoint'));
    if(!Number.isInteger(n)||n<1||n>300)return;
    if(!args.has('boneJoint')||!Number.isInteger(k)||k<0||k>=29)return e=>e.cycle===n&&e.cycleEnd;
    j=k;mark=slowly=true;slow.setAttribute('aria-pressed','true');
    return e=>e.cycle===n&&e.pos===1808&&e.a===k;
  }

  function close(){
    sheet.hidden=true;inputs.setAttribute('aria-expanded','false');inputs.focus({preventScroll:true});
  }
  function open(title){
    api.pause();sheet.hidden=false;inputs.setAttribute('aria-expanded','true');
    $('.bone-sheet strong').textContent=title;
    const section=$('.bone-sheet section');section.replaceChildren();section.scrollTop=0;
    $('.bone-close').focus({preventScroll:true});
    return section;
  }
  function table(section,e){
    const state=e?.state||starts.get(config)||info.initial;
    const {indices,observation,targets}=e||{};
    const used=state.tick-(e?.pos===144||e?.pos===150?1:0);
    const text=(v,k=5)=>v?Array.from(v,a=>fixed(a,k)).join('  '):'—';
    tag(section,'p','',t('The browser runs g1.c and MuJoCo 3.5.0. It assembles the same inputs and checks as the Python wrapper in JavaScript. Joint and motor angles are in radians.',
      '浏览器运行原始 g1.c 与 MuJoCo 3.5.0，用 JavaScript 对应 Python 的输入处理和终止判断。角度单位为弧度。'));
    if(!observation){
      tag(section,'p','',t('Run to controller.py line 160 to see the packed observation.','执行到 controller.py 第 160 行即可查看整组输入。'));
    }else{
      tag(section,'h4','',t('Sensors at ','传感器读数 · ')+fixed(used*.02)+' s');
      tag(section,'pre','','ω  '+text(observation.slice(58,61))+' rad/s\ng  '+text(observation.slice(61,64)));
      const grid=tag(section,'table','');
      const header=tag(grid,'tr');
      for(const cell of [t('Joint','关节'),'q − q₀','dq','u₋₁','q*'])tag(header,'th','',cell);
      for(let k=0;k<29;k++){
        const row=tag(grid,'tr',k===j?'bone-chosen':'');
        tag(row,'td','',jointName(k,info.scene,t));
        for(const v of [observation[k],observation[k+29],observation[64+k],targets?.[k]])
          tag(row,'td','',v==null?'—':fixed(v,5));
      }
      tag(section,'p','',t('The first three columns hold measured joint offsets, rates and previous normalized commands. q* is the new output. Multiplying by the actuator gain and subtracting velocity damping turns an angle error into torque.',
        '前三列依次是相对中性角的偏移、角速度、上次归一化指令。q* 是本次输出。角度误差乘以位置增益再减去速度阻尼项，得到转矩。'));
      for(let n=0;n<10;n++){
        const i=93+67*n,detail=tag(section,'details');
        tag(detail,'summary','',t('Goal ','目标 ')+(n+1)+'  ·  '+fixed(indices[n]*.02)+' s  ·  x['+i+':'+(i+67)+']');
        const x=observation.subarray(i,i+67);
        tag(detail,'pre','','q    '+text(x.slice(0,29))+'\ndq   '+text(x.slice(29,58))+
          '\nΔ    '+text(x.slice(58,61))+'\nR    '+text(x.slice(61)));
      }
    }
    const s=tag(section,'details');
    tag(s,'summary','',t('Controller constants','控制器常量'));
    tag(s,'pre','','q₀   '+text(info.neutral,8)+'\nscale   '+text(info.scale,8));
    tag(section,'p','',t('The built-in motion has 300 control ticks. This is the author’s short example. The full BONES-SEED evaluation uses a separate motion collection.',
      '内置动作为作者的 300 拍短示例。完整 BONES-SEED 评测另需一套动作数据。'));
    const metrics=tag(section,'p','');
    if(state.tick)metrics.textContent=t('Maximum pelvis height error so far ','截至当前的骨盆最大高度差 ')+fixed(state.worst*1000,2)+' mm';
  }
  inputs.onclick=()=>{if(!sheet.hidden)return close();table(open(t('Controller · ','控制器 · ')+(event?.cycle??0)),event)};
  $('.bone-close').onclick=close;
  sheet.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close()}});
  function select(){
    const chosen=motion.value==='local';
    if(motion.value==='file'){
      motion.value=config?.motion?'local':'example';api.pause();file.value='';file.click();return;
    }
    if(!sheet.hidden)close();
    mark=false;api.start(chosen?{motion:custom}:{});
  }
  motion.onchange=select;
  file.onchange=async()=>{
    const selected=file.files[0];if(!selected)return;
    try{
      if(selected.size>4194304)throw Error('Too large');
      const q=await motionBytes(new Uint8Array(await selected.arrayBuffer()));
      if(signal.aborted)return;
      custom=q;let item=motion.querySelector('option[value=local]');
      if(!item){item=new Option('','local');motion.add(item,1)}
      item.textContent=selected.name;motion.value='local';select();
    }catch{
      tag(open(t('Motion format','动作格式')),'p','',t('Choose a local NumPy .npz file up to 4 MiB with qpos[T,36], 2 to 601 poses at 50 Hz. Use pelvis xyz in metres, a wxyz quaternion and the 29 joint angles in radians. The motion stays on this device.',
        '请选择本地 NumPy .npz 文件，最大 4 MiB，包含 50 Hz 的 qpos[T,36]，共 2 至 601 帧。依次是骨盆坐标（米）、四元数 wxyz 和 29 个关节角（弧度）。动作只在本机读取。'));
    }
  };
  $('.bone-home').onclick=()=>world?.home();
  layout.onchange=()=>render();
  slow.onclick=()=>{
    slowly=!slowly;slow.setAttribute('aria-pressed',String(slowly));
    if(slowly&&event?.cycleEnd)api.findVisit(e=>e.pos===139);
  };
  joint.onchange=()=>{
    mark=true;j=Number(joint.value);
    if(slowly&&(event?.pos===1808||event?.pos===1827)){
      if(api.findVisit(e=>e.pos===1808&&e.a===j))return;
      slowly=false;slow.setAttribute('aria-pressed','false');
    }
    render();
  };
  servo.onclick=()=>{
    mark=true;
    if(api.findVisit(e=>e.pos===1808&&e.a===j)){
      slowly=true;slow.setAttribute('aria-pressed','true');
    }
  };
  function render(){
    if(!info||!config)return;
    const e=event,state=e?.state||starts.get(config)||info.initial;
    const focus=e?.pos===1808||e?.pos===1827;
    if(focus&&slowly)j=e.a;
    joint.value=String(j);
    const {t:time,sim,ref,tick,reason}=state;
    const label=t('Motion','动作');
    const total=config.motion?config.motion.length/36-1:300;
    const caption=reason?t('Stop ','终止 ')+reason:config.motion?label:
      time<.62?t('Guard','防守'):time<1.6?t('Left punch','左拳'):time<2.65?t('Right punch','右拳'):
      time<3.69?t('Duck','下蹲'):time<5.66?t('Reach','举臂'):t('Stand','站立');
    clock.textContent=fixed(time,2)+' s';
    phase.textContent=caption+' · '+tick+' / '+total;
    space.dataset.layout=layout.value;
    world.update(state,j,mark||focus,layout.value);
    measures[0].textContent=deg(ref[7+j]);
    measures[1].textContent=deg(sim[7+j]);
    const updating=focus&&e.a===j;
    measures[2].parentElement.firstChild.textContent=updating?
      (e.pos===1808?t('Servo result','求解角'):t('Draft angle','临时目标')):t('PD target','电机指令');
    measures[2].textContent=deg(updating?(e.pos===1808?e.c:e.b):e?.targets?.[j]);
    measures[3].textContent=tick?fixed(state.rms,4)+' rad':'—';
    servo.disabled=!e?.targets&&!(focus&&e.a>=j);
  }
  return {
    files:data=>data.files,
    ready(data){
      info=data;world=stage($('.bone-space canvas'),info,signal);
      info.scene.joints.forEach((_,i)=>joint.add(new Option(jointName(i,info.scene,t),i)));
      joint.value=String(j);motion.disabled=joint.disabled=inputs.disabled=false;
      return {};
    },
    received(e,c){if(e.pos===139&&e.cycle===1)starts.set(c,e.state)},
    landmark,byLine:()=>slowly,delay:()=>slowly?345:20,
    program:()=>program(t),
    value:e=>value(e,info.scene,t),
    paint(e,c){
      if(!sheet.hidden&&e!==event)sheet.hidden=true;
      if(sheet.hidden)inputs.setAttribute('aria-expanded','false');
      config=c;event=e;render();
    }
  };
}
export function mount(options){return view(options,layout(options.tr))}
