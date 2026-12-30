import {scripts,settings,experiment} from './engine.js';
import {arena} from './arena.js';
import {explain,labels} from './guide.js';
import {inspector} from './inspect.js';

function styleSheet(){
  const href=new URL('./style.css',import.meta.url).href;
  if(document.querySelector('link[href="'+href+'"]'))return;
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=href;document.head.append(css);
}
const write=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const pair=p=>p.map(v=>v.toFixed(3)).join(', ');

function status(task,t){
  const s=task.state;
  if(s.goal)return t('Goal','进球');
  if(s.timeout)return t('Time limit','时间到');
  if(s.wall)return t('Rail','触墙');
  if(task.live?.key==='touch'&&task.live.raw||s.touchAt){
    if(s.power!=null)return t('Launch','发射');
    return t('Contact','接触');
  }
  if(s.axis!=null)return t('Goal assist','球门辅助');
  if(!task.turn)return t('Ready','就绪');
  if(s.phase==='around')return t('Detour','绕行');
  if(s.phase==='near'||s.phase==='lined')return t('Wind-up','准备出击');
  if(s.kind==='random')return t('Sample','随机采样');
  return t('Approach','接近');
}

export async function load({view,zh,signal,restart,seekTo}){
  styleSheet();
  const t=(en,cn)=>zh?cn:en;
  const files=await scripts(signal);
  signal.throwIfAborted();
  const task=experiment(files,settings(new URL(location.href).searchParams));
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  bench.classList.add('ah-bench');
  const picks=document.createElement('div');
  picks.className='ah-pickers';
  (head.querySelector('strong')||head.firstElementChild).after(picks);
  const size=bench.querySelector('.program-size');
  size.textContent=t('JS port','JS 移植');
  size.title=t('A browser implementation of the released AirHockeyArm-v0 equations',
    '浏览器中按 AirHockeyArm-v0 公开方程编写的实现');
  bench.querySelector('.speed select').value='0.25';
  const screen=document.createElement('div');
  screen.className='ah-screen';
  screen.innerHTML='<div class="ah-controls"><button class="ah-touch"></button><button class="ah-launch"></button><button class="ah-frame"></button>'+
    '<button class="ah-end"></button><button class="ah-guides" aria-pressed="true"></button></div>'+
    '<div class="ah-board"><div class="ah-top"><span class="ah-position"></span><b class="ah-status"></b></div>'+
    '<div class="ah-art"><canvas role="img"></canvas></div>'+
    '<div class="ah-bottom"><span class="ah-forecast"></span><span class="ah-cross"></span>'+
    '<span class="ah-rate"></span><span class="ah-clock"></span></div></div>';
  view.append(screen);
  const q=sel=>screen.querySelector(sel),canvas=q('canvas');
  const end=q('.ah-end'),frame=q('.ah-frame'),touch=q('.ah-touch'),guides=q('.ah-guides');
  const launch=q('.ah-launch');
  const flag=q('.ah-status'),position=q('.ah-position'),rate=q('.ah-rate');
  const cross=q('.ah-cross'),forecast=q('.ah-forecast'),clock=q('.ah-clock');
  const stage=arena(canvas,task),inspect=inspector(task,files,t,signal);
  function pick(key,label,options,value){
    const el=document.createElement('select');
    el.title=el.ariaLabel=label;el.dataset.ah=key;
    for(const [v,name] of Object.entries(options))el.add(new Option(name,v));
    el.value=String(value);
    el.onchange=()=>{
      const url=new URL(location.href),p=url.searchParams;
      p.set('hockey',policy.value);p.set('hockeySeed',seed.value);
      p.delete('line');
      history.replaceState(null,'',url);
      task.configure(settings(p));
      configure();
      restart({preservePause:true});
    };
    picks.append(el);return el;
  }
  const policy=pick('hockey',t('Controller','控制器'),labels(t),task.options.kind);
  const seed=pick('hockeySeed',t('Development seed','开发集种子'),
    Array.from({length:20},(_,i)=>t('Seed ','种子 ')+i),task.options.seed);
  function configure(){
    task.guide=explain(task,t);
    launch.hidden=task.options.kind!=='improved';
    forecast.hidden=!show||task.options.kind!=='improved';
  }
  let show=true;
  touch.textContent=t('First contact','首次接触');
  touch.title=t('Restart and pause at the first overlap. With no contact, show the end.',
    '从头运行到首次接触并暂停。全程无接触时显示终局。');
  touch.onclick=()=>{
    task.reset();
    seekTo(()=>task.live?.key==='touch'&&task.live.raw);
  };
  launch.textContent=t('Launch','首次发射');
  launch.title=t('Restart and pause as the simulator applies the first assisted launch',
    '从头运行到仿真器首次辅助发射时暂停');
  launch.onclick=()=>{
    task.reset();
    seekTo(()=>task.live?.key==='launch');
  };
  frame.textContent=t('+1 frame','下一帧');
  frame.title=t('Complete one 1/30 s solver frame and pause','完成一帧 1/30 秒的仿真并暂停');
  frame.onclick=()=>{
    const stop=task.turn+Number(!task.live||task.live.key==='score');
    seekTo(()=>task.live?.key==='score'&&task.turn>=stop&&!task.state.goal&&!task.state.timeout,true);
  };
  end.textContent=t('Finish','终局');
  end.title=t('Compute the rest of the episode','计算这一局剩余步骤');
  end.onclick=()=>seekTo(()=>false,true);
  forecast.textContent=t('Forecast','预测球位');
  cross.textContent=t('Arm target','机械臂目标');
  guides.textContent=t('Guides','辅助线');
  guides.title=t('Show forecast, arm target and velocity direction','显示预测球位、机械臂目标和球速方向');
  guides.onclick=()=>{
    show=!show;
    guides.setAttribute('aria-pressed',String(show));
    cross.hidden=!show;forecast.hidden=!show||task.options.kind!=='improved';
    stage.show(show);
  };
  task.readout=()=>{
    const s=task.state;
    return [[t('Return','回报'),s.score.toFixed(4)],[t('Hits','触球'),s.hits],
      [t('Rail frames','触墙帧'),s.walls],[t('Strike','出击'),s.strike==null?'—':s.strike.toFixed(2)]];
  };
  task.originals=inspect.mount;
  task.draw=()=>{
    const s=task.state;
    write(position,t('Puck ','球 ')+pair(s.puck)+' m');
    write(rate,Math.hypot(...s.velocity).toFixed(2)+' m/s');
    write(clock,task.time());
    write(flag,status(task,t));
    const done=s.goal||s.timeout;
    const final=done&&task.live?.key==='score';
    flag.classList.toggle('ah-success',!!s.goal);
    flag.classList.toggle('ah-assisted',!done&&s.axis!=null);
    frame.disabled=end.disabled=!!final;
    const title=task.guide.title+' · '+task.time()+' · '+position.textContent+
      ' · '+t('Angles ','关节角 ')+pair(s.q)+' rad · '+flag.textContent;
    canvas.ariaLabel=title;
    stage.draw();inspect.paint();
  };
  task.destroy=()=>{stage.close();inspect.close()};
  configure();
  return task;
}
