import {mountFrame} from '../../program-view/view.js?v=hits1';
import {asset} from './trial.js';
import {createScene} from './scene.js';
import {editor} from './editor.js';
import {digits,status,leg} from './guide.js';
import {pin} from './pin.js';

const choices=['course','unitree','stock','stress'];
const seeds=[90031000,90031399,90031174];
const opt=(value,text)=>'<option value="'+value+'">'+text+'</option>';
const value=(node,v)=>{if(node.textContent!==v)node.textContent=v};
function layout(t,svg){
  const names=[t('Uneven lane','起伏路面'),t('Unitree XML','宇树模型'),t('Low friction','低摩擦'),t('Noise + delay','噪声与延迟')];
  return {
    id:'go2-hits',style:new URL('./style.css',import.meta.url),
    top:'<span class="go2-title"></span><select class="hit-world" aria-label="'+t('Physics condition','物理条件')+'">'+
      choices.map((c,i)=>opt(c,names[i])).join('')+'</select>'+
      '<select class="hit-seed" aria-label="'+t('Seed','种子')+'">'+
      Array.from({length:500},(_,i)=>opt(90031000+i,String(90031000+i))).join('')+'</select>'+
      '<output class="elapsed">0.000 s</output>',
    html:'<div class="hit-scene"><canvas aria-label="'+t('Go2 walking through three swinging weights','Go2 穿过三个摆锤')+'"></canvas>'+
      '<div class="hit-eyes"><button class="hit-info" aria-expanded="false" aria-controls="hit-setup"></button>'+
      '<select class="hit-camera" aria-label="'+t('Camera','视角')+'">'+opt('follow',t('Follow','跟随'))+
      opt('above',t('Top','俯视'))+opt('lane',t('Full lane','全程'))+'</select>'+
      '<button class="hit-center" aria-label="'+t('Reset camera','重置相机')+'">'+svg('target')+'</button></div>'+
      '<div class="hit-hud"><span class="hit-tag"></span><span class="hit-focus"></span></div>'+
      '<section id="hit-setup" hidden></section></div>'+
      '<div class="hit-meter">'+[1,2,3].map(i=>'<button class="hit-station" data-stop="'+i+'" aria-label="'+
         t('Run to impact ','运行至撞击 ')+i+'"><span>'+t('Hit ','撞击 ')+i+' '+svg('right')+'</span><b>—</b></button>').join('')+
      '<div class="hit-stat"><span>'+t('Offset','偏移')+'</span><b></b></div>'+
      '<div class="hit-stat"><span>'+t('Est. drift','估计侧移')+'</span><b></b></div></div>',
    link:'https://github.com/Chorispora/go2-three-hits/blob/'+pin.rev+'/policy.cpp'
  };
}

function telemetry($,all,t){
  const info=$('.hit-info'),box=$('#hit-setup'),buttons=all('.hit-station');
  const [trueY,drift]=all('.hit-stat b'),tag=$('.hit-tag'),focus=$('.hit-focus');
  const label=$('.elapsed'),distance=$('.rv-count');
  function setup(cfg){
    const stress=cfg.group==='stress';
    value(info,'μ '+digits(cfg.friction,2)+' · '+t('Setup','设置'));
    box.innerHTML='<div><b>'+t('Inputs','输入')+'</b><span>'+t('IMU, 12 joint angles and speeds, four sole loads','惯导、12 个关节的角度和速度、四足载荷')+'</span></div>'+
      '<div><b>'+t('Pendulums','摆锤')+'</b><span>'+cfg.masses.map(m=>digits(m,2)).join(' / ')+' kg</span></div>'+
      '<div><b>'+t('Heights','台阶高度')+'</b><span>0–'+digits(Math.max(...cfg.heights)*1000,1)+' mm</span></div>'+
      (stress?'<div><b>'+t('Payload','载荷')+'</b><span>'+digits(cfg.payload,2)+' kg · '+t('delay ','延迟 ')+cfg.lag*2+' ms</span></div>':'')+
      '<p>'+t('Cross 6.4 m in 12.5 s. Stay inside the lane, take three impacts of at least 0.5 N·s each and finish in the green 60 cm gate.','12.5 秒内跑过 6.4 米。中途不出界，承受三次至少 0.5 牛秒的撞击，在绿色 60 厘米门内过线。')+'</p>'+
      '<div class="hit-links"><button data-case="0">'+t('Standard','标准局')+'</button><button data-case="1">'+t('Tilt limit','倾角超限')+'</button><button data-case="2">'+t('Off centre','终点偏离')+'</button></div>';
  }
  function draw(s,frame,op,live){
    const atEnd=frame===s&&s.done;
    value(label,digits((s.k-(frame===s?0:1))*.002)+' s');
    value(distance,digits(frame.q[0],2)+' / 6.4 m');
    value(trueY,digits(100*frame.q[1],1)+' cm');
    value(drift,digits(100*frame.state[3],1)+' cm');
    const hold=frame.state[1];
    const marker=s.contacts.findIndex(n=>n>0);
    tag.dataset.tone=atEnd?s.report.ok?'ok':'fail':hold>0||marker>=0?'hit':'calm';
    value(tag,atEnd?status(s.report.reason,t):marker>=0&&frame===s?
      t('Contact ','接触 ')+(marker+1)+' · '+Math.round(s.contacts[marker])+' N':
      hold>0?t('IMU only · ','惯导 · ')+Math.round(hold*1000)+' ms':
      s.k===0?t('Ready','就绪'):t('IMU + feet','惯导 + 足部'));
    const note=live||!op?'':(op.i<0?'':leg[op.i]+' · ')+op.value;
    value(focus,note);focus.hidden=!note;
    buttons.forEach((b,i)=>{
      const J=frame.impulse[i],entered=frame===s&&s.contacts[i]>0;
      value(b.querySelector('b'),(J>0?digits(J,1):'—')+' N·s');
      b.dataset.hit=entered?'contact':J>=.5?'done':s.release[i]>=0?'moving':'wait';
      b.title=(s.first[i]>=0?digits(s.first[i])+' s · ':'')+t('Run to first contact','运行至首次接触');
    });
  }
  return {setup,draw,buttons};
}

export async function mount(args){
  const {panel,signal,tr:t,svg}=args;
  mountFrame(args,layout(t,svg));
  const $=q=>panel.querySelector(q),all=q=>Array.from(panel.querySelectorAll(q));
  const bench=$('.bench'),wait=$('.rv-wait'),play=$('.toggle'),reset=$('.reset'),step=$('.step'),end=$('.rv-end');
  const world=$('.hit-world'),seedsUI=$('.hit-seed'),camera=$('.hit-camera'),home=$('.hit-center'),info=$('.hit-info');
  const seek=$('.rv-seek'),prev=$('.rv-prev'),speed=$('.speed select'),large=$('.enlarge'),dialog=$('#hit-setup');
  const qs=new URLSearchParams(location.search),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stats=telemetry($,all,t);
  const worker=new Worker(new URL('worker.js',import.meta.url),{type:'module'});
  let ready=false,playing=false,busy=false,fault=false,id=0,pendingAction='',timer=0,clock=0,steps=0;
  let config,state,ops=[],pos=-1,scene,code;
  const final=()=>!!state?.done&&pos===ops.length-1;
  const message=(en,zh)=>{wait.hidden=false;value(wait,t(en,zh))};
  message('Loading Go2 and the C++ controller…','正在加载 Go2 和 C++ 控制器…');
  value($('.program-size'),'4,195 B');
  value($('.blurb'),t('Choose a hit to pause at first contact. The controller estimates sideways drift using its feet and IMU. Only the judge sees the true offset.',
    '点选一次撞击，在首次接触时暂停。策略用足部和惯导估算侧移，真实偏移只供判分。'));
  seek.setAttribute('aria-label',t('Simulate to time','仿真至指定时刻'));
  seek.min=0;seek.max=6250;seek.step=1;
  prev.title=t('Previous 2 ms tick','回到上一轮 2 毫秒');prev.setAttribute('aria-label',prev.title);
  step.setAttribute('aria-label',t('Step line','逐行'));reset.setAttribute('aria-label',t('Reset','重置'));
  value($('.step span'),t('Step line','逐行'));
  const tickButton=document.createElement('button');
  tickButton.className='hit-tick';tickButton.textContent='+2 ms';
  tickButton.title=t('Next complete control tick','下一个完整控制周期');step.after(tickButton);
  world.value=choices.includes(qs.get('test'))?qs.get('test'):'course';
  const initial=Number(qs.get('seed'));
  seedsUI.value=String(Number.isInteger(initial)&&initial>=90031000&&initial<=90031499?initial:seeds[0]);
  function controls(){
    const locked=!ready||fault,done=final();
    const text=playing?t('Pause','暂停'):done?t('Replay','再来一次'):t('Run','运行');
    if(play.getAttribute('aria-label')!==text){
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+text+'</span>';
      play.setAttribute('aria-label',text);
    }
    play.disabled=reset.disabled=locked;
    end.disabled=locked||done;
    step.disabled=tickButton.disabled=locked||done;
    seek.disabled=locked;
    prev.disabled=locked||!state?.k;
    for(const x of [world,seedsUI,camera,home,info,...stats.buttons])x.disabled=locked;
    const expanded=bench.classList.contains('expanded');
    large.setAttribute('aria-label',expanded?t('Collapse','收起'):t('Expand','放大'));
    bench.classList.toggle('playing',playing);
    bench.dataset.ready=String(ready);bench.dataset.done=String(done);
    value($('.runstate'),fault?t('Error','出错'):!ready?t('Loading','加载中'):playing?t('Running','运行中'):
      done?t('Finished','已结束'):busy?t('Computing','计算中'):state?.k?t('Paused','已暂停'):t('Ready','就绪'));
  }
  function halt(){
    if(!ready)return;
    id++;busy=false;playing=false;cancelAnimationFrame(timer);pendingAction='';controls();
  }
  function send(type,extra={},action=''){
    busy=true;pendingAction=action;
    worker.postMessage({id:++id,type,...extra});controls();
  }
  function fail(error){
    if(signal.aborted)return;
    halt();fault=true;ready=false;
    message('Could not run the trial. Reload to retry.','本局未能运行，请刷新重试。');
    const small=document.createElement('small');small.textContent=String(error);wait.append(small);controls();
    console.error(error);
  }
  function showConfig(show){
    dialog.hidden=!show;info.setAttribute('aria-expanded',String(show));if(show)halt();
  }
  function load(auto){
    halt();showConfig(false);ready=false;controls();
    const group=world.value,seed=+seedsUI.value;
    const u=new URL(location.href);
    u.searchParams.set('walk','hits');u.searchParams.set('test',group);u.searchParams.set('seed',String(seed));
    history.replaceState(null,'',u);
    if(group==='stress')message('Generating sensor noise in NumPy…','用 NumPy 生成传感器噪声…');
    else message('Building the uneven lane…','正在生成起伏跑道…');
    send('reset',{group,seed},auto?'run':'');
  }
  function draw(manual=false){
    const op=ops[pos],live=pos===ops.length-1;
    const before=op&&!op.applied;
    const frame=before?{...state,...state.previous,contacts:[0,0,0]}:state;
    if(before&&pos>=0){
      const m=frame.state.slice();
      for(let i=0;i<=pos;i++){
        const e=ops[i];
        if(e.sourceLine===39)m[3]=e.a;
        if(e.sourceLine===35)m[1]=e.a;
        if(e.sourceLine===36)m[1]=e.b;
      }
      frame.state=m;
    }
    bench.dataset.tick=state.k;bench.dataset.visit=pos;bench.dataset.line=op?.sourceLine||0;
    bench.dataset.reason=live?state.report.reason:'';
    scene.draw(frame,!live&&op?op.i:-1,!live&&op?op.k:-1);
    stats.draw(state,frame,op,live);
    code.select(pos,manual);seek.value=String(state.k-(before?1:0));
    seek.setAttribute('aria-valuetext',digits(+seek.value*.002)+' s');
    controls();
  }
  function focus(i){halt();pos=i;draw(true)}
  function next(now){
    if(!playing||busy||signal.aborted||document.hidden)return;
    const lag=Math.max(0,Math.min(now-clock,100));clock=now;
    steps+=lag*Number(speed.value)*.5;
    if(steps<1){timer=requestAnimationFrame(next);return}
    const n=Math.floor(steps);steps-=n;
    send('advance',{from:state.k,n});
  }
  function resume(){
    if(signal.aborted)return;
    showConfig(false);playing=true;clock=performance.now();steps=0;code.run();
    if(pos!==ops.length-1){pos=ops.length-1;draw()}
    controls();timer=requestAnimationFrame(next);
  }
  controls();
  signal.addEventListener('abort',()=>{
    id++;worker.terminate();cancelAnimationFrame(timer);document.body.classList.remove('big-lab');
  },{once:true});
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data})=>{
    if(signal.aborted||data.id!==id)return;
    if(data.error)return fail(data.error);
    try{
      const action=pendingAction;pendingAction='';busy=false;
      if(data.config){
        config=data.config;scene.setup(config);stats.setup(config);
        ready=true;wait.hidden=true;
      }
      state=data.state;ops=code.packet(state);pos=action==='step'?0:ops.length-1;
      if(final())playing=false;
      draw(action==='step');
      if(action==='run'&&!state.done)resume();
      else if(playing&&!document.hidden)timer=requestAnimationFrame(next);
    }catch(e){fail(e.message)}
  };
  play.onclick=()=>{
    if(playing){halt();return}
    halt();if(final())send('rewind',{},'run');else resume();
  };
  step.onclick=()=>{
    halt();showConfig(false);
    if(pos<ops.length-1)focus(pos+1);else send('advance',{from:state.k},'step');
  };
  tickButton.onclick=()=>{
    halt();showConfig(false);
    if(pos<ops.length-1){pos=ops.length-1;draw()}
    else send('advance',{from:state.k});
  };
  end.onclick=()=>{halt();showConfig(false);send('advance',{from:state.k,n:6250})};
  prev.onclick=()=>{halt();showConfig(false);send('seek',{n:Math.max(0,state.k-1)})};
  reset.onclick=()=>{halt();showConfig(false);send('rewind')};
  seek.oninput=()=>{
    halt();showConfig(false);send('seek',{n:Number(seek.value)});
  };
  stats.buttons.forEach((b,i)=>b.onclick=()=>{
    halt();showConfig(false);send('advance',{from:state.k,n:6250,hit:i});
  });
  world.onchange=seedsUI.onchange=()=>load(!reduce);
  info.onclick=()=>showConfig(dialog.hidden);
  dialog.onclick=e=>{
    const index=e.target.closest('[data-case]')?.dataset.case;
    if(index!==undefined){
      world.value=choices[[0,2,3][index]];seedsUI.value=String(seeds[index]);load(!reduce);
    }
  };
  camera.onchange=()=>scene.camera(camera.value);
  home.onclick=()=>{camera.value='follow';scene.camera('follow')};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'go2-hits'}));
  large.onclick=()=>{
    const on=bench.classList.toggle('expanded');document.body.classList.toggle('big-lab',on);controls();
  };
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.key!=='Escape')return;
    if(!dialog.hidden)showConfig(false);else if(bench.classList.contains('expanded'))large.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(timer);
    if(playing&&!document.hidden&&!busy){clock=performance.now();timer=requestAnimationFrame(next)}
  },{signal});
  try{
    const decoder=new TextDecoder();
    const [renderer,cpp,sim]=await Promise.all([
      createScene($('.hit-scene canvas'),signal),
      asset('policy.cpp.txt',signal),asset('sim.py.txt',signal)
    ]);
    if(signal.aborted)return;
    scene=renderer;
    code=editor(args,{'policy.cpp':decoder.decode(cpp),'sim.py':decoder.decode(sim)},focus,halt);
    load(!reduce&&code.mode==='trace'&&qs.get('calls')!=='1');
  }catch(e){fail(e.message)}
}
