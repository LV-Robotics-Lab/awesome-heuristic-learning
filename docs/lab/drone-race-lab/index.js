import {mountFrame} from '../program-view/view.js?v=line2';
import {createScene} from './scene.js';
import {program} from './program.js';
import {repo,sha} from './pins.js';

function lens(canvas){
  const ctx=canvas.getContext('2d',{alpha:false}),img=ctx.createImageData(352,352);
  const px=new Uint32Array(img.data.buffer);
  let cache;
  return (frame,ops,at)=>{
    if(!frame)return;
    const masked=frame.raw&&at===0,source=masked?frame.raw:frame.rgb;
    if(source!==cache){
      let i=0;
      for(const code of source){
        const j=i+(code>>>24);
        px.fill(code|0xff000000,i,j);i=j;
      }
      if(i!==px.length)throw Error('Truncated sensor frame');
      cache=source;
    }
    ctx.putImageData(img,0,0);
    for(let i=0;i<=at;i++){
      const [line,,x,y]=ops[i];
      if(line!==2052)continue;
      ctx.strokeStyle=i===at?'#ffba67':'#ffffff';
      ctx.lineWidth=i===at?2:1;
      ctx.beginPath();ctx.arc(x,y,i===at?9:5,0,Math.PI*2);ctx.stroke();
    }
  };
}
const f=(n,p=3)=>n.toFixed(p);
const labels=options=>options.map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
export function mount(context){
  const {panel,signal,svg,tr:t,pool,restore}=context;
  const $=s=>panel.querySelector(s);
  const params=new URLSearchParams(location.search);
  const modes=[['vision',t('Vision','视觉')],['mask',t('Blank + brake','黑屏制动')],['blind',t('Blank · no brake','黑屏无制动')]];
  const cameras=[['chase',t('Chase','跟随')],['side',t('Side','侧面')],['above',t('Above','俯视')],['orbit',t('Orbit','自由视角')]];
  const clocks=[...[7,8,9,10,11,12].map(n=>[n,n+' m/s']),['sprint','Sprint'],['matched',t('Matched','同速对照')]];
  const top=`${pool.selector}
    <select class="fx-track" aria-label="${t('Course and layout','赛道与布局')}"><option value="alpha">Alpha</option></select>
    <select class="fx-speed" aria-label="${t('Planner speed','规划速度')}">${labels(clocks)}</select>
    <select class="fx-mode" aria-label="${t('Camera input and braking','相机输入与制动')}">${labels(modes)}</select>`;
  const html=`<div class="fx-box">
    <canvas class="fx-view" aria-label="${t('Quadrotor in the simulated course','仿真赛道中的四旋翼')}"></canvas>
    <div class="fx-cluster"><time></time><output class="fx-status"></output></div>
    <select class="fx-viewpoint" aria-label="${t('Spectator camera','观察视角')}">${labels(cameras)}</select>
    <button class="fx-eye" aria-pressed="false" aria-label="${t('Enlarge the actual input and detections','放大相机输入与检测点')}">
      <canvas width="352" height="352"></canvas><span></span></button>
    <div class="fx-power" aria-label="${t('Thrust as a fraction of 9 newtons per motor','各电机推力与 9 牛顿的比值')}">
      ${[1,2,3,4].map(i=>`<div><output></output><b><i></i></b><small>M${i}</small></div>`).join('')}
    </div>
  </div>
  <div class="fx-stats">
    <div>${t('Gates','过门')}<output class="fx-pass"></output></div>
    <div>${t('Speed','速度')}<output class="fx-v"></output></div>
    <div>${t('Min gap','最小净距')}<output class="fx-gap"></output></div>
    <button class="fx-next" title="${t('Step to next 20 Hz camera input','前进到下一帧相机输入')}">${t('Next frame','下一帧')} ${svg('step')}</button>
  </div>`;
  mountFrame(context,{id:'drone-race-lab',top,html,
    link:'https://github.com/'+repo+'/blob/'+sha+'/src/vision/policy.js',style:new URL('./style.css',import.meta.url)});
  const track=$('.fx-track'),speed=$('.fx-speed'),mode=$('.fx-mode'),view=$('.fx-viewpoint');
  const bench=$('.bench'),big=$('.enlarge'),seek=$('.rv-seek'),end=$('.rv-end'),prev=$('.rv-prev');
  const eye=$('.fx-eye'),power=[...panel.querySelectorAll('.fx-power div')],next=$('.fx-next');
  const play=$('.toggle'),step=$('.step'),reset=$('.reset'),wait=$('.rv-wait'),rate=$('.speed select');
  for(const first of [1,101])for(const family of ['perturbed','s-turn']){
    const group=document.createElement('optgroup');
    group.label=(first===1?t('Development','开发'):t('Held out','留出'))+' · '+
      (family==='perturbed'?t('Shifted','扰动赛道'):t('S-turn','S 弯'));
    for(let i=first;i<first+12;i++)group.append(new Option((family==='perturbed'?'P':'S')+' · '+i,family+'_'+i));
    track.append(group);
  }
  function pick(select,key,def){
    const value=params.get(key);
    select.value=Array.from(select.options).some(x=>x.value===value)?value:def;
  }
  pick(track,'fishTrack','alpha');pick(mode,'fishMode','vision');pick(view,'fishView','chase');
  pick(speed,'fishSpeed',track.value==='alpha'?'10':'8');
  rate.add(new Option(t('By line','逐行慢放'),'line'),0);
  rate.value=restore?.speed||'1';
  const scope=document.createElement('select');
  scope.ariaLabel=t('Visible operations','显示哪些调用');
  scope.className='fx-scope';
  scope.add(new Option(t('Key steps','关键步骤'),'key'));
  scope.add(new Option(t('All steps','全部步骤'),'all'));
  $('.program-size').replaceWith(scope);
  scope.onchange=()=>{bench.dataset.scope=scope.value;if(data)visit([tick,cursor])};
  bench.dataset.scope='key';
  $('.blurb').textContent=t('The fisheye corrects the orange flight plan 20 times a second. Select a black frame to test braking. Tap the inset to inspect the pixels.',
    '鱼眼图像每秒修正橙色飞行计划 20 次。切到黑屏看它何时制动，点小窗放大实际输入。');
  const world=createScene($('.fx-view'),signal),draw=lens(eye.querySelector('canvas'));
  const viewer=program(context,index=>{
    const point=locations[index];pause();visit(point);save();
  },pause);
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let data,record,request=0,tick=0,cursor=0,locations=[],playing=false,animation,then=0,budget=0;
  const interval=i=>data.cycles[Math.floor(i/50)];
  const cameraCount=i=>i%50===0?interval(i).ops.length:0;
  const limit=i=>cameraCount(i)+data.ticks[i].length-1;
  const done=()=>data&&tick===data.ticks.length-1&&cursor===limit(tick);
  function save(){
    if(signal.aborted)return;
    const u=new URL(location.href);
    for(const [k,field] of Object.entries({fishMode:mode,fishTrack:track,fishSpeed:speed,fishView:view}))
      u.searchParams.set(k,field.value);
    if(playing||!data){u.searchParams.delete('fishMs');u.searchParams.delete('fishOp')}
    else{u.searchParams.set('fishMs',tick);u.searchParams.set('fishOp',cursor)}
    history.replaceState(history.state,'',u);
  }
  function controls(){
    const ready=!!data;
    play.disabled=reset.disabled=seek.disabled=!ready;
    prev.disabled=!ready||!(cursor||tick);
    step.disabled=end.disabled=!ready||done();
    next.disabled=!ready||tick-(tick%50)+50>=data.ticks.length;
    const name=playing?t('Pause','暂停'):done()?t('Replay','重播'):t('Play','播放');
    if(play.dataset.name!==name){
      play.dataset.name=name;play.setAttribute('aria-label',name);
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+name+'</span>';
    }
    $('.runstate').textContent=!ready?t('Computing','计算中'):done()?t('Complete','完成'):playing?t('Running','运行中'):t('Paused','已暂停');
    bench.classList.toggle('playing',playing);
    Object.assign(bench.dataset,{ready,done:!!done(),tick,op:cursor});
  }
  function status(pose,collision,started,stop){
    const s=$('.fx-status'),result=data.stats;
    let text=t('Flying','飞行中');
    if(!started)text=t('Camera','采样');
    if(stop)text=t('Braking','制动中');
    if(collision)text=t('Hit G','碰撞 G')+result.hit.gate+' · '+
      t(result.hit.part.replace('旋翼','Rotor').replace('机身','Body'),result.hit.part);
    else if(done()&&result.status==='finish')text=t('Finish','完赛')+' '+f(result.time)+' s';
    else if(done())text=result.braking!==null?t('Stopped','已刹停'):t('Miss','未通过');
    else if(pose.passed&&!stop)text='G'+pose.passed+' · '+f(result.passes[pose.passed-1].time)+' s';
    s.dataset.result=collision?'collision':done()?result.status:stop?'brake':'run';s.textContent=text;
  }
  // Each event is addressed by its original millisecond and ordinal within it.
  // The inspector keeps the active plan and the current 2 ms controller tick in scope.
  function visit([ms,k]){
    if(!data)return;
    tick=Math.max(0,Math.min(ms|0,data.ticks.length-1));
    cursor=k==null?limit(tick):Math.min(limit(tick),Math.max(k|0,0));
    const camera=interval(tick),base=tick-tick%50,vision=camera.ops;
    const internal=cursor-cameraCount(tick),physics=data.ticks[tick];
    const items=[...vision];
    locations=vision.map((_,i)=>[base,i]);
    if(tick%2){
      items.push(...data.ticks[tick-1]);
      locations.push(...data.ticks[tick-1].map((_,i)=>[tick-1,cameraCount(tick-1)+i]));
    }
    const index=items.length+internal;
    items.push(...physics);locations.push(...physics.map((_,i)=>[tick,cameraCount(tick)+i]));
    const lensAt=Math.min(index,vision.length-1),ops=items.slice(0,index+1),line=ops[index][0];
    const post=physics.findIndex(op=>op[0]===49)<=internal;
    const applied=physics.findIndex(op=>op[0]===48)<=internal;
    const checked=physics.findIndex(op=>op[0]===209)<=internal;
    const previous=tick?data.poses[tick-1]:data.initial,after=data.poses[tick];
    const passed=line===221||line===236?after.passed:previous.passed;
    const state={...(post?after:previous),motors:applied?after.motors:previous.motors,
      min:checked?after.min:previous.min,passed};
    const planReady=lensAt===vision.length-1;
    const plan=planReady?camera:data.cycles[Math.floor(tick/50)-1];
    const braking=data.stats.braking,stopped=braking!=null&&(camera.t>braking||camera.t===braking&&ops.some(o=>o[0]===1169));
    draw(camera,vision,lensAt);world.paint(tick+Number(post),view.value,plan?.refs||[],state);
    $('.fx-cluster time').textContent=f(state.t)+' s';
    $('.fx-eye span').textContent=(lensAt===0&&camera.raw?t('Raw','原图'):t('Eye','相机'))+' '+f(camera.t,2)+' s';
    $('.fx-v').textContent=f(state.v,2)+' m/s';
    $('.fx-gap').textContent=f(state.min*100,2)+' cm';
    $('.fx-pass').textContent=passed+' / '+data.gates.length;
    for(const [i,div] of power.entries()){
      const percent=Math.min(100,Math.max(0,Math.round(state.motors[i]*100)));
      div.querySelector('i').style.height=percent+'%';
      div.querySelector('output').textContent=percent;
    }
    status(state,line===215,planReady,stopped);
    bench.dataset.line=line;bench.dataset.passed=passed;bench.dataset.clock=f(state.t);bench.dataset.camera=f(camera.t,2);
    seek.value=tick;$('.rv-count').textContent=f(state.t)+' / '+f(data.poses.at(-1).t)+' s';
    // Condense only the visible listing. Calls keeps the full instrumented packet.
    const keyRows=[166,167,1160,1180,1169,1142,168,204,49,209,221,215,236];
    const visible=new Set(keyRows.map(line=>ops.findLastIndex(op=>op[0]===line)));
    viewer.paint({Ops:items,label:f(camera.t,2)+' s',visible,complete:false},index,base/50+1);
    controls();
  }

  function pause(){
    playing=false;cancelAnimationFrame(animation);controls();save();
  }
  function stepEvent(forward){
    if(forward)visit(cursor===limit(tick)?[tick+1,0]:[tick,cursor+1]);
    else visit(!cursor?[tick-1]:[tick,cursor-1]);
  }
  function animate(now){
    if(!playing||!data)return;
    const dt=Math.max(0,Math.min(120,now-then));then=now;
    if(rate.value==='line'){
      budget+=dt;
      if(budget>=230){budget-=230;stepEvent(true)}
    }else{
      budget+=dt*Number(rate.value);
      if(budget>=1){
        const n=Math.floor(budget);budget-=n;
        visit([tick+n]);
      }
    }
    if(done())pause();
    else animation=requestAnimationFrame(animate);
  }
  function start(){
    if(!data||playing)return;
    viewer.back();
    if(done())visit([0,0]);
    budget=0;then=performance.now();playing=true;controls();save();
    animation=requestAnimationFrame(animate);
  }
  function review(where){
    pause();viewer.back();visit(where);save();
  }
  rate.onchange=()=>{
    budget=0;then=performance.now();
    if(rate.value==='line'){scope.value='all';scope.onchange()}
  };
  play.onclick=()=>playing?pause():start();
  reset.onclick=()=>review([0,0]);
  end.onclick=()=>review([data.ticks.length-1]);
  next.onclick=()=>review([tick-tick%50+50,0]);
  prev.onclick=()=>{pause();viewer.back();stepEvent(false);save()};
  step.onclick=()=>{pause();viewer.back();scope.value='all';bench.dataset.scope='all';stepEvent(true);save()};
  seek.oninput=()=>review([Number(seek.value)]);
  eye.onclick=()=>eye.setAttribute('aria-pressed',String(eye.getAttribute('aria-pressed')!=='true'));
  view.onchange=()=>{if(data)visit([tick,cursor]);save()};
  big.setAttribute('aria-label',t('Fullscreen','全屏'));
  big.onclick=()=>document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(eye.getAttribute('aria-pressed')==='true')eye.click();
    else if(bench.classList.contains('expanded'))big.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(animation);worker.terminate();document.body.classList.remove('big-lab');
    data=record=null;locations=[];
  },{once:true});
  function launch(first=false){
    playing=false;cancelAnimationFrame(animation);
    viewer.clear();data=null;cursor=tick=0;controls();
    wait.hidden=false;wait.textContent=t('Preparing the course…','正在准备赛道…');
    const [family,index]=track.value.split('_');
    worker.postMessage({id:++request,config:{family,number:Number(index),speed:speed.value,mode:mode.value}});
    if(!first)save();
  }
  track.onchange=()=>{speed.value=track.value==='alpha'?'10':'8';launch()};
  speed.onchange=mode.onchange=()=>launch();
  function fail(detail){
    wait.hidden=false;wait.textContent=t('Could not run this flight.','本次飞行未能运行。');
    const msg=document.createElement('small');msg.textContent=detail;
    const b=document.createElement('button');b.textContent=t('Retry','重试');b.onclick=()=>location.reload();
    wait.append(msg,b);$('.runstate').textContent=t('Unavailable','未就绪');
  }
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data:d})=>{
    if(signal.aborted)return;
    if(d.files){record={files:d.files,sha:d.sha};return}
    if(d.id!==request)return;
    if(d.error){fail(d.error);return}
    if(d.n){wait.textContent=t('Checking source files ','核验源码 ')+d.n+' / '+d.total;return}
    if(d.running){wait.textContent=t('Flying in MuJoCo…','正在 MuJoCo 中试飞…');return}
    data=d.result;
    world.attach(data);
    viewer.setup(record);
    seek.max=data.ticks.length-1;wait.hidden=true;
    const restoreAt=d.id===1&&params.has('fishMs');
    const origin=restoreAt?Number(params.get('fishMs')):0;
    visit([origin,restoreAt?(params.has('fishOp')?Number(params.get('fishOp')):null):0]);
    if(!restoreAt&&!reduced)start();
    else if(restoreAt)save();
  };
  launch(true);
}
