import {kernels} from './car.js';
import {average,experiment,scripts,settings,split,tracks} from './engine.js';
import {arena} from './arena.js';
import {inspector} from './inspect.js?v=traffic1';
import {explain} from './guide.js';

function styleSheet(file){
  const href=new URL(file,import.meta.url).href;
  if(document.querySelector('link[href="'+href+'"]'))return;
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=href;document.head.append(css);
}
const write=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const num=n=>n==null?'—':String(Number(n.toFixed(1)));
function label(task,t){
  const s=task.state,a=task.action;
  if(s.done)return s.lap?t('Lap complete','完成一圈'):s.beyond?t('Out of bounds','越界'):t('Time limit','时间到');
  if(!a)return t('Ready','就绪');
  if(a.t<32)return t('Warm-up','起步');
  if(task.rows[task.live.line].fn==='tire'){
    const i=task.live.raw[0];
    return [t('Front left','左前轮'),t('Front right','右前轮'),t('Rear left','左后轮'),t('Rear right','右后轮')][i];
  }
  if(task.rows[task.live.line].fn==='trace')return t('Scan row ','扫描行 ')+a.rows.at(-1).y;
  if(!a.path.length&&a.rows.length)return t('Recovery','寻路');
  if(a.brake>0)return t('Braking','制动');
  if(a.gas>0)return t('Throttle','加速');
  return t('Coasting','滑行');
}

export async function load({view,zh,signal,restart,seekTo}){
  styleSheet('./style.css');
  styleSheet('./traffic/style.css');
  const t=(en,cn)=>zh?cn:en;
  const params=new URL(location.href).searchParams;
  const kind=params.get('traffic');
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  bench.classList.add('dr-bench');
  const pickers=document.createElement('div');
  pickers.className='dr-pickers';
  head.querySelector('strong').replaceWith(pickers);
  const family=document.createElement('select');
  family.dataset.dr='task';
  family.title=family.ariaLabel=t('Driving task','驾驶任务');
  family.add(new Option(t('CarRacing','赛道'),'car'));
  family.add(new Option(t('Highway','高速路'),'highway'));
  family.add(new Option(t('Roundabout','环岛'),'roundabout'));
  family.add(new Option(t('Line follower','小车循迹'),'line'));
  family.value=['highway','roundabout'].includes(kind)?kind:'car';
  pickers.append(family);
  family.onchange=()=>{
    const url=new URL(location.href);
    for(const p of ['traffic','track','scenario','line'])url.searchParams.delete(p);
    if(family.value!=='car')url.searchParams.set('traffic',family.value);
    location.assign(url);
  };
  if(family.value!=='car'){
    const traffic=await import('./traffic/index.js');
    signal.throwIfAborted();
    return traffic.load({view,t,signal,restart,seekTo,pickers,params});
  }
  const [api,files]=await Promise.all([kernels(signal),scripts(signal)]);
  signal.throwIfAborted();
  const task=experiment(api,files,settings(params));
  const size=bench.querySelector('.program-size');
  size.textContent=t('996 B → JS','996 B → JS');
  size.title=t('996 bytes of Python in the release. The browser runs a JavaScript implementation.',
    '原版 Python 长 996 字节。浏览器执行独立编写的 JavaScript 实现。');
  const screen=document.createElement('div');
  screen.className='dr-screen';
  screen.innerHTML='<div class="dr-controls"><button class="dr-split"></button><button class="dr-brake"></button>'+
    '<button class="dr-frame"></button><button class="dr-end"></button><button class="dr-map" aria-pressed="false"></button>'+
    '<button class="dr-guides" aria-pressed="true"></button></div>'+
    '<div class="dr-board"><div class="dr-road"><canvas role="img"></canvas>'+
    '<div class="dr-phase"><span></span><b></b></div></div>'+
    '<div class="dr-side"><div class="dr-optics"><div class="dr-caption"><b></b><span></span></div>'+
    '<div class="dr-field"><canvas role="img"></canvas></div>'+
    '<div class="dr-points"><span class="dr-path"></span><span class="dr-mean"></span></div></div>'+
    '<div class="dr-command"><div class="dr-caption"><b></b><span></span></div></div></div></div>';
  view.append(screen);
  const q=sel=>screen.querySelector(sel);
  const road=q('.dr-road canvas'),eye=q('.dr-field canvas'),phase=q('.dr-phase span'),clock=q('.dr-phase b');
  const end=q('.dr-end'),frame=q('.dr-frame'),brake=q('.dr-brake'),lanes=q('.dr-split');
  const guides=q('.dr-guides'),map=q('.dr-map'),command=q('.dr-command');
  const sensor=q('.dr-optics .dr-caption b'),rowLabel=q('.dr-optics .dr-caption span');
  const selected=q('.dr-path'),mean=q('.dr-mean'),commandLabel=q('.dr-command .dr-caption b');
  const commandStep=q('.dr-command .dr-caption span');
  const stage=arena(road,eye,task),inspect=inspector(task,files,t,signal);
  const gauges=[t('Steer','转向'),t('Gas','油门'),t('Brake','刹车')].map((text,i)=>{
    const row=document.createElement('div');
    row.className='dr-bar dr-c'+i;
    row.innerHTML='<span></span><b></b><div><i></i></div>';
    row.firstChild.textContent=text;command.append(row);
    return [row.querySelector('b'),row.querySelector('i')];
  });

  function select(key,title){
    const input=document.createElement('select');
    input.title=input.ariaLabel=title;input.dataset.dr=key;
    pickers.append(input);return input;
  }
  const dataset=select('set',t('Tracks','赛道组')),seed=select('track',t('Track seed','赛道种子'));
  dataset.add(new Option(t('Dev · 16','开发 · 16'),'dev'));
  dataset.add(new Option(t('Test · 100','留出 · 100'),'test'));
  function setSeeds(n){
    const dev=n<1000;
    dataset.value=dev?'dev':'test';
    seed.replaceChildren();
    for(const k of tracks)if((k<1000)===dev)seed.add(new Option(t('Track ','赛道 ')+k,k));
    seed.value=String(n);
  }
  function configure(){
    const url=new URL(location.href);
    url.searchParams.set('track',seed.value);url.searchParams.delete('line');
    history.replaceState(null,'',url);
    task.configure(settings(url.searchParams));
    task.guide=explain(task,t);
    restart({preservePause:true});
  }
  setSeeds(task.options.seed);
  seed.onchange=configure;
  dataset.onchange=()=>{setSeeds(dataset.value==='dev'?2:1001);configure()};
  task.guide=explain(task,t);
  lanes.textContent=t('Split lanes','双路面');
  lanes.title=t('Restart. Pause once nine whole-row means miss the chosen strip by y = 26, otherwise show the end.',
    '从头运行。扫到 y = 26 时或之前，整行均值已在九行偏离所选路段时暂停。若未出现则停在终点。');
  lanes.onclick=()=>{
    task.reset();
    seekTo(()=>{
      if(task.live?.key!=='center')return false;
      const rows=task.action.rows,r=rows.at(-1);
      return split(r)&&r.y>=26&&rows.filter(split).length>=9;
    });
  };
  brake.textContent=t('Brake','刹车');
  brake.title=t('Restart and pause at the first positive brake decision','从头运行到首次决定刹车时暂停');
  brake.onclick=()=>{
    task.reset();
    seekTo(()=>['brake','caution'].includes(task.live?.key)&&task.live.raw>0);
  };
  frame.textContent=t('+1 frame','下一帧');
  frame.title=t('Complete one 20 ms physics frame','完成一帧 20 毫秒的物理仿真');
  frame.onclick=()=>{
    const stop=task.turn+Number(!task.live||task.live.key==='return');
    seekTo(()=>task.live?.key==='return'&&task.turn>=stop&&!task.state.done,true);
  };
  end.textContent=t('Finish','终局');
  end.title=t('Run the remaining steps and show the final score','运行剩余步骤，显示最终回报');
  end.onclick=()=>seekTo(()=>false,true);
  map.textContent=t('Map','全图');
  map.title=t('Switch between following the car and viewing the full circuit','切换跟车视角和整条赛道');
  guides.textContent=t('Trace','轨迹');
  guides.title=t('Show selected road strips and the whole-row mean where it misses the chosen strip',
    '标出所选路面，并在整行均值明显偏离所选路段时显示均值');
  let overview=false,overlay=true;
  map.onclick=()=>{overview=!overview;map.setAttribute('aria-pressed',overview);stage.map(overview)};
  guides.onclick=()=>{
    overlay=!overlay;guides.setAttribute('aria-pressed',overlay);stage.overlay(overlay);
    screen.classList.toggle('dr-raw',!overlay);
  };
  task.readout=()=>{
    const s=task.state,v=s.state;
    const estimate=task.action?.next?.[0]??s.memory[0];
    return [[t('Return','回报'),s.score.toFixed(2)],[t('Tiles','路块'),v[46]+'/'+s.map.n],
      [t('Speed','车速'),Math.hypot(v[3],v[4]).toFixed(1)],[t('Estimate','估计'),estimate.toFixed(1)]];
  };
  task.lostRoad=()=>{
    setSeeds(1052);configure();
    bench.querySelector('.version button[data-version=trace]').click();
    seekTo(()=>task.live?.key==='search');
  };
  task.originals=inspect.mount;
  task.draw=()=>{
    const s=task.state,a=task.action;
    write(phase,label(task,t));write(clock,task.time());
    frame.disabled=end.disabled=!!s.done;
    const scan=task.rows[task.live?.line]?.fn==='trace';
    const row=scan?a.rows.at(-1):a?.rows.find(split)??a?.rows.at(0);
    const current=a?.pixels?a.t:s.t;
    write(sensor,(a?.pixels?t('Input ','输入 '):t('View ','预览 '))+current);
    write(rowLabel,row?'y '+row.y:'19 × 48');
    write(selected,t('Path ','连通 ')+num(row?.mid));
    write(mean,t('Mean ','均值 ')+num(average(row)));
    const details=t('Green samples · frame ','绿通道采样 · 帧 ')+current+' · '+rowLabel.textContent+
      ' · '+selected.textContent+' · '+mean.textContent;
    eye.ariaLabel=details;
    const pending=!!a&&!a.control&&[a.gas,a.steer,a.brake].some(v=>v!=null);
    const output=a?.control&&task.live.key==='output';
    const cmd=pending?[a.steer,a.gas,a.brake]:output?a.control:s.command;
    write(commandLabel,pending?t('Planning','计算中'):output?t('Output','输出'):t('Applied','已施加'));
    const n=pending||output?a.t:a?.control?a.t:(a?.t??0)-1;
    write(commandStep,n<0?'—':'t '+n);
    gauges.forEach(([number,bar],i)=>{
      const v=cmd[i];
      write(number,v==null?'—':(Math.abs(v)<.005?0:v).toFixed(2));
      const x=v??0;
      bar.style.left=(i?0:50+50*Math.min(0,x))+'%';
      bar.style.width=Math.abs(x)*(i?100:50)+'%';
    });
    road.ariaLabel=task.guide.title+' · '+task.time()+' · '+phase.textContent+' · '+s.state[46]+'/'+s.map.n;
    stage.draw();inspect.paint();
  };
  const release=task.destroy;
  task.destroy=()=>{stage.close();inspect.close();release()};
  return task;
}
