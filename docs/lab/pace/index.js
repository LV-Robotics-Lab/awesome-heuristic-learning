import {mountFrame,tag} from '../program-view/view.js?v=notes1';
import {local,osc} from './load.js';
import {versions,lanes,modes,seeds} from './physics.js';
import {stage} from './scene.js';
import {program,outcome} from './program.js';

const cameras=['follow','feet','side','front','course'];
const variant=name=>name==='pace24'?'Pace24':'Pace17';
const txt=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const bool=(el,on)=>el.setAttribute('aria-pressed',String(on));
const fmt=(n,d=2)=>n.toFixed(d);
const options=[
  ['pacePolicy','controller',versions],['paceLane','lane',lanes],['paceMode','mode',modes],
  ['paceSeed','seed',seeds],['paceCam','camera',cameras]
];
const defaults={controller:'pace24',lane:'stairs',mode:'push',seed:5,camera:'follow'};
function parse() {
  const query=new URLSearchParams(location.search),config={...defaults};
  for(const [key,field,allowed] of options){
    const v=query.get(key);
    const choice=allowed.find(x=>String(x)===v||field==='controller'&&x==='pace'+v);
    if(choice!==undefined)config[field]=choice;
  }
  const num=key=>/^\d{1,6}$/.test(query.get(key))?Number(query.get(key)):null;
  const v=query.get('pacePair');
  const pair=v==='1'||modes.includes(v)&&v!==config.mode?v:'';
  const cell=num('paceCell'),motor=num('paceMotor');
  return {config,pair,at:num('paceTick'),op:num('paceOp'),sub:num('paceSub'),
    cell:cell!==null&&cell<98?cell:-1,motor:motor!==null&&motor<29?motor:3};
}
function spec(t){
  const select=(name,label)=>'<select class="pc-'+name+'" aria-label="'+label+'" title="'+label+'"></select>';
  const btn=(name,caption,title=caption)=>'<button type="button" class="pc-'+name+'" aria-label="'+title+'" title="'+title+'">'+caption+'</button>';
  return {
    id:'pace17',style:local('style.css'),link:osc,
    top:'<strong class="pc-title">G1</strong>'+select('controller',t('Controller','控制器'))+
        select('lane',t('Terrain','场地'))+select('mode',t('Disturbance','扰动'))+select('seed',t('Seed','种子')),
    html:'<div class="pc-body">'+
      '<div class="pc-world"><canvas class="pc-canvas" aria-label="'+t('G1 stepping on the MuJoCo terrain. Drag to orbit.','MuJoCo 中 G1 穿越地形。拖动旋转视角。')+'"></canvas>'+
        '<div class="pc-hud">'+
          '<div class="pc-time"><output></output><small></small></div>'+
          '<div class="pc-cams">'+select('camera',t('View','视角'))+btn('center','◎',t('Recenter','恢复视角'))+'</div>'+
        '</div>'+
        '<div class="pc-kick" hidden></div>'+
        '<div class="pc-base">'+
        btn('dots','<i></i>'+t('Landing','落脚')+' <i></i>'+t('Sweep','前扫'),t('Toggle both ground scans','开关地面采样点'))+
        btn('jump',t('Next push ↦','下一次扰动 ↦'),t('Pause at a base velocity change','在改变基座速度时暂停'))+
        '</div>'+
        '<div class="pc-result" hidden></div><output class="pc-reading" hidden></output>'+
      '</div>'+
      '<div class="pc-pairbar" hidden>'+btn('swap','',t('Inspect the second run at the same time','查看对照组在同一时刻的逐行执行'))+'<output></output></div>'+
      '<div class="pc-data">'+
        '<div class="pc-force"><div><span>'+t('Requested support','期望支撑力')+'</span><output></output></div><div class="pc-meter"><i></i></div></div>'+
        btn('motors',t('Motors','电机'),t('Inspect all 29 joint commands','查看 29 个电机指令'))+
        select('pair',t('Compare on the same terrain and seed','在相同场地和种子下对照'))+
      '</div>'+
      '<section class="pc-board" hidden>'+
        '<header><strong>'+t('Motor commands','电机指令')+'</strong>'+btn('settings',t('Settings','参数'))+btn('dismiss','×',t('Close','关闭'))+'</header>'+
        '<p>'+t('Select a joint to follow its angle and torque in the trace.','点击关节，在逐行视图中追踪目标角和指令力矩。')+'</p>'+
        '<div class="pc-values"></div>'+
      '</section>'+
    '</div>'
  };
}
function labels(t){
  return {
    controller:['Pace24','Pace17'],
    lane:[t('Stairs','台阶'),t('Stepping stones','踏石'),t('Gaps','沟槽'),t('Blocks','方块'),
      t('Ramp','斜坡'),t('Tilted plates','倾斜踏板'),t('Obstacles','障碍物'),t('Waves','波浪地面')],
    mode:[t('Calm','无扰动'),t('Push','推扰'),t('Noise','噪声'),t('Push + noise','推扰加噪声')],
    seed:seeds.map(x=>t('Seed ','种子 ')+x),
    camera:[t('Follow','跟随'),t('Feet','脚部'),t('Side','侧面'),t('Front','正面'),t('Course','全景')]
  };
}

export function mount(context){
  const {panel,tr:t,signal,svg}=context;
  mountFrame(context,spec(t));
  const $=s=>panel.querySelector(s),pick=n=>$('.pc-'+n),bench=$('.bench'),wait=$('.rv-wait');
  const play=$('.toggle'),step=$('.step'),reset=$('.reset'),end=$('.rv-end'),prev=$('.rv-prev');
  const seek=$('.rv-seek'),speed=$('.speed select'),big=$('.enlarge'),total=$('.rv-count');
  const top=pick('time'),meter=pick('meter'),ask=pick('force'),pairbar=pick('pairbar');
  const board=pick('board'),matrix=pick('values'),result=pick('result'),jump=pick('jump'),echo=pick('pair');
  const config=parse(),input=config.config,names=labels(t);
  let paired=config.pair,goal=config.at!==null?config:null,seq=0,worker,data,world,alternate;
  let frames=[],count=0,frame=-1,event=-1,finished=false,waiting=false,failed=false;
  let run='',timer=0,previous=null,ms=0,joint=config.motor,dots=true,byLine=false,ready=false;
  const motorRows=[],reading=pick('reading');
  let selected=-1;
  const trace=program(context,pause,at=>{pause();visit(frame,at,true)});
  const actions=tag($('.tools'),'button','pc-by',t('By line','逐行'));
  $('.tools').insertBefore(actions,reset);
  actions.title=t('Play each recorded operation in order','按实际调用顺序逐步播放');
  bool(actions,false);
  for(const [key,field,choices] of options){
    const select=pick(field);
    choices.forEach((v,i)=>select.add(new Option(names[field][i],String(v))));
    select.value=String(input[field]);
    select.onchange=()=>{
      input[field]=choices[select.selectedIndex];
      if(field==='camera'){world?.camera(input.camera);paint();url(!run);return}
      goal=null;start('play');url(false);
    };
  }
  function url(include){
    const u=new URL(location.href);
    for(const [key,field] of options){
      const val=input[field];
      if(val===defaults[field])u.searchParams.delete(key);
      else u.searchParams.set(key,field==='controller'?val.slice(-2):String(val));
    }
    if(paired)u.searchParams.set('pacePair',paired);else u.searchParams.delete('pacePair');
    for(const key of ['paceTick','paceOp','paceSub','paceMotor','paceCell'])u.searchParams.delete(key);
    if(include&&frames[frame]){
      const [line,sub]=frames[frame].events[event];
      u.searchParams.set('paceTick',frame);u.searchParams.set('paceOp',line);
      if(sub>=0)u.searchParams.set('paceSub',sub);
      if(joint!==3)u.searchParams.set('paceMotor',joint);
      if(selected>=0&&dots)u.searchParams.set('paceCell',selected);
    }
    history.replaceState(null,'',u);
  }
  function status(message=''){
    wait.hidden=!message;
    if(message)txt(wait,message);
  }
  function issue(reason){
    cancelAnimationFrame(timer);run='';waiting=false;failed=true;
    status(t('Execution stopped before the next verified operation.','执行已中止，无法继续核对下一步。'));
    tag(wait,'small','',reason);const retry=tag(wait,'button','',t('Retry','重试'));
    retry.onclick=()=>{worker?.terminate();boot();start('play')};
    controls();
  }
  function controls(){
    const active=!!run,done=atEnd(),locked=failed||!ready||!frames.length;
    bench.classList.toggle('playing',active);
    bench.dataset.cursor=String(frame<0?-1:frames[frame].offset+event);
    bench.dataset.ready=String(!locked);bench.dataset.done=String(done);
    bench.dataset.tick=String(frame);bench.dataset.line=String(frames[frame]?.events[event]?.[0]||'');
    const name=active?t('Pause','暂停'):done?t('Rerun','重跑'):t('Play','播放');
    if(play.getAttribute('aria-label')!==name){
      play.innerHTML=svg(active?'pause':'play')+'<span>'+name+'</span>';
      play.setAttribute('aria-label',name);
    }
    play.disabled=reset.disabled=locked;step.disabled=locked||done;prev.disabled=locked||frame<=0&&event<=0;
    end.disabled=locked||done||run==='end';
    actions.disabled=locked;seek.disabled=locked||count<2;
    seek.max=Math.max(0,count-1);
    const n=frame<0?0:frames[frame].offset+event;
    seek.value=Math.max(0,n);txt(total,(count?n+1:0)+' / '+count);
    const label=failed?t('Error','出错'):locked?t('Loading','加载中'):done?t('Complete','已完成'):
      run==='end'||run==='seek'?t('Computing','计算中'):active?t('Running','运行中'):t('Paused','暂停');
    txt($('.runstate'),label);
    jump.hidden=!['push','stress'].includes(input.mode);
    jump.disabled=locked||done||finished&&nextPush()===null;
    echo.disabled=pick('swap').disabled=pick('motors').disabled=pick('dots').disabled=locked;
    pick('camera').disabled=pick('center').disabled=locked;
    big.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function atEnd(){return finished&&frame===frames.length-1&&event===frames[frame].events.length-1}
  function pause(){
    run='';goal=null;previous=null;cancelAnimationFrame(timer);
    if(!signal.aborted){controls();if(frame>=0)url(true)}
  }
  function nextPush(){
    for(let i=Math.max(0,frame);i<frames.length;i++){
      const f=frames[i];
      if(!f.push)continue;
      const n=f.events.findIndex(([line])=>line===140);
      if(i>frame||event<n)return {at:i,op:140};
    }
    return null;
  }
  function fields(scene) {
    matrix.replaceChildren();motorRows.length=0;
    const table=tag(matrix,'table'),header=tag(tag(table,'thead'),'tr');
    for(const col of [t('Joint','关节'),'q (rad)','kp','kd','ff (N·m)','τ (N·m)'])tag(header,'th','',col);
    const body=tag(table,'tbody');
    scene.joints.forEach((name,i)=>{
      const tr=tag(body,'tr'),pick=tag(tag(tr,'td'),'button','',i+'  '+name.replace('_joint',''));
      pick.onclick=()=>{joint=i;closeBoard();paint();url(!run)};
      motorRows.push({tr,fields:Array.from({length:5},()=>tag(tr,'td'))});
    });
  }
  function closeBoard(){board.hidden=true;bool(pick('motors'),false)}
  function values(f,idx,sub){
    const got=f.events.slice(0,idx+1).some(([line])=>line===132);
    for(let i=0;i<29;i++){
      const row=motorRows[i];
      row.tr.classList.toggle('pc-selected',i===joint);
      for(let j=0;j<4;j++)txt(row.fields[j],got?fmt(f.order[29*j+i],j===0?3:2):'—');
      txt(row.fields[4],sub>=0?fmt(f.motor[87*sub+58+i],2):'—');
    }
  }
  function paint(){
    if(frame<0||!world||!frames[frame])return;
    const f=frames[frame],[line,sub]=f.events[event],tick=sub>=0?sub+(line===142?1:0):line>=117&&line<=126?f.ticks:0;
    const phys=frame?frame*10-1+tick:tick;
    const have=at=>f.events.slice(0,event+1).some(([k])=>k===at);
    const motor=have(141)?line===140?sub-1:sub<0?f.ticks-1:sub:-1;
    const support=have(132),time=f.clock+tick*.002;
    const recent=frames[frame-(frame%200)],elapsed=recent?.push?time-recent.clock-.002:-1;
    const pushing=elapsed>=-1e-9&&elapsed<=.36&&(frame!==recent.n||have(140));
    const visible=alternate&&phys<=alternate.tick?alternate:null;
    world.paint(f,tick,dots&&have(81),visible,phys,pushing?recent.push:null,selected);
    reading.hidden=selected<0||!dots||!have(81);
    if(!reading.hidden){
      const i=selected%49,start=selected<49?i:147+i;
      const name=selected<49?t('Landing','落脚'):t('Sweep','前扫');
      txt(reading,name+' ['+Math.floor(i/7)+', '+(i%7)+'] · z = '+fmt(f.points[3*selected+2],3)+' m\n'+
        'x '+fmt(f.packed[start])+'  y '+fmt(f.packed[start+49])+'  h '+(have(131)?fmt(f.packed[start+98],3):'—')+' m');
    }
    txt(top.firstChild,fmt(time,3)+' s');
    const i=tick*217+3,a=data.lane.heading*Math.PI/180;
    const progress=Math.cos(a)*f.poses[i]+Math.sin(a)*f.poses[i+1];
    txt(top.lastChild,fmt(progress,2)+' / '+fmt(data.lane.u1,2)+' m');
    const kick=pick('kick');kick.hidden=!pushing||atEnd();
    if(pushing)txt(kick,'Δv  '+fmt(Math.hypot(...recent.push.slice(0,3)))+' m/s');
    const [share,height]=[f.log[35],f.log[41]];
    txt(ask.querySelector('output'),support?t('L ','左 ')+fmt(share*height,0)+' N  '+t('R ','右 ')+fmt((1-share)*height,0)+' N':'—');
    meter.firstChild.style.width=(support?Math.max(0,Math.min(100,share*100)):0)+'%';
    meter.style.opacity=support?'1':'.18';
    if(alternate) {
      const a=alternate.summary;
      txt(pairbar.firstChild,variant(a.controller)+' · '+names.mode[modes.indexOf(a.mode)]);
      const load=alternate.forces[2*frame];
      const value=visible&&frame<a.updates?(support?t('L ','左 ')+fmt(load,0)+' N  '+t('R ','右 ')+fmt(alternate.forces[2*frame+1],0)+' N':'—'):
        outcome(t,a.result)+' · '+fmt(a.seconds,3)+' s';
      txt(pairbar.lastChild,atEnd()?outcome(t,a.result)+' · '+fmt(a.seconds,3)+' s':value);
    }
    result.hidden=!atEnd();
    if(atEnd()){
      result.classList.toggle('pc-pass',f.finished.result==='crossed line');
      txt(result,outcome(t,f.finished.result)+' · '+fmt(f.finished.distance,2)+' m');
      result.title=t('Distance from the starting pose','相对初始姿态的行进距离');
    }
    if(!board.hidden)values(f,event,motor);
    trace.paint(f,event,joint,dots?selected:-1);
    controls();
  }
  function visit(index,op,record=false){
    const f=frames[index];if(!f)return;
    frame=index;event=Math.max(0,Math.min(f.events.length-1,op));
    paint();
    if(record)url(true);
  }
  function move(dir){
    const f=frames[frame];if(!f)return;
    if(event+dir>=0&&event+dir<f.events.length)visit(frame,event+dir);
    else if(dir>0)visit(frame+1,0);
    else if(frame>0)visit(frame-1,frames[frame-1].events.length-1);
  }
  function locate(){
    if(!frames.length)return;
    if(run==='end'&&finished){run='';visit(frames.length-1,Infinity,true);return}
    if(run!=='seek'||!goal)return;
    if(frames.length<=goal.at&&!finished)return;
    const n=Math.min(goal.at,frames.length-1),f=frames[n];
    const idx=goal.at===n?f.events.findIndex(([line,tick])=>line===goal.op&&(goal.sub==null||goal.sub===tick)):-1;
    run='';goal=null;
    visit(n,idx<0?Infinity:idx,true);
  }
  function timeline(now){
    if(signal.aborted||run!=='play'||document.hidden)return;
    if(previous===null)previous=now;
    const span=byLine?230:20;
    ms+=Math.min(150,now-previous)*Number(speed.value);previous=now;
    if(ms>=span&&frames.length) {
      if(byLine){
        move(1);ms=ms%span;
      }else{
        const f=frames[frame];
        const delta=Math.floor(ms/span)-(f&&event<f.events.length-1?1:0);
        const next=Math.min(frames.length-1,frame+delta);
        if(next!==frame||f&&event<f.events.length-1)visit(next,Infinity);
        ms=ms%span;
      }
    }
    if(atEnd()){run='';controls();return}
    timer=requestAnimationFrame(timeline);
  }
  function playNow(){
    if(!frames.length)return;
    trace.close();closeBoard();
    run='play';previous=null;ms=0;url(false);controls();
    cancelAnimationFrame(timer);timer=requestAnimationFrame(timeline);
  }
  function note(){
    const v=input.controller==='pace24';
    txt($('.blurb'),(v?t('Pace24 · Live demo controller.','Pace24 · 作者在线演示版。'):
      t('Pace17 · Article controller.','Pace17 · 作者文章版。'))+
      t(' G1 scans two patches every 20 ms. Both versions follow the lane automatically. The first Pace17 build downloads 38 MiB.',
        ' G1 每 20 毫秒探测两块地面。两版均自动沿赛道前进。首次编译 Pace17 会下载 38 MiB。'));
  }
  function start(action){
    if(!worker||signal.aborted)return;
    seq++;run=action;previous=null;cancelAnimationFrame(timer);waiting=true;ready=failed=finished=false;
    frame=event=-1;frames=[];count=0;alternate=null;
    trace.close();closeBoard();result.hidden=pairbar.hidden=reading.hidden=true;selected=goal?.cell??-1;
    const other=input.controller==='pace24'?'Pace17':'Pace24';
    if(paired===input.mode)paired='';
    echo.replaceChildren(new Option(t('Overlay','叠加对照'),''));
    echo.add(new Option(other,'1'));
    modes.forEach((m,i)=>{if(m!==input.mode)echo.add(new Option(names.mode[i],m))});
    echo.value=paired;echo.dataset.on=String(!!paired);
    echo.title=t('Compare the other controller or change the disturbance for this controller. Same terrain and seed.',
      '对照另一版控制器，或只改变当前版本的扰动。场地和种子不变。')+(other==='Pace17'?' Pace17 · 38 MiB':'');
    status(t('Loading G1 and checking the course…','正在载入 G1 并核对场地…'));
    if(data)trace.build(data,input);
    controls();note();worker.postMessage({seq,input,paired});
  }
  function update({data:msg}){
    if(signal.aborted)return;
    try{
      if(msg.type==='scene'){
        data=msg;
        if(!world)world=stage(pick('canvas'),data.scene,signal,idx=>{
          if(frame<0||idx<0&&selected<0)return;
          if(idx>=0)pause();
          selected=selected===idx?-1:idx;
          paint();url(!run);
        });
        fields(data.scene);
        trace.build(data,input);
        $('.original-link').href=osc+'/tree/'+data.rev;
      }
      if(msg.seq!==seq)return;
      if(msg.stage){
        const states={
          source:t('Checking Pace17 source…','核对 Pace17 源码…'),
          compiler:t('Downloading the C++ compiler · ','下载 C++ 编译器 · ')+fmt(msg.n/1048576,1)+' / 38.0 MiB',
          compile:t('Compiling Pace17 locally…','在本机编译 Pace17…'),
          pair:t('Running the second G1 on the same course…','第二台 G1 正在同一场地运行…')
        };
        status(states[msg.stage]);return;
      }
      if(msg.type==='failed'){issue(msg.message);return}
      if(msg.type==='pair'){alternate=msg.pair;pairbar.hidden=false}
      if(msg.type==='begin'){
        data.lane=msg.laneInfo;
        world.lane(data.lane);world.camera(input.camera);
        return;
      }
      if(msg.type!=='frames')return;
      for(const f of msg.part){f.offset=count;count+=f.events.length;frames.push(f)}
      finished=!!frames.at(-1)?.finished;
      if(waiting){
        ready=true;waiting=false;status();
        visit(0,run==='play'&&!byLine?Infinity:0);
        if(run==='play')playNow();
      }
      if(run==='seek'||run==='end')locate();
      if(!run||finished)controls();
    }catch(err){issue(err.message);console.error(err)}
  }
  function boot(){
    worker=new Worker(local('worker.js'),{type:'module'});
    worker.onmessage=update;worker.onerror=err=>issue(err.message||'Worker failed');
  }
  play.onclick=()=>{
    if(run){pause();return}
    if(atEnd()){start('play');return}
    playNow();
  };
  big.onclick=()=>{
    const big=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);controls();
  };
  prev.setAttribute('aria-label',prev.title);
  step.setAttribute('aria-label',t('Step one operation','前进一步'));
  reset.setAttribute('aria-label',t('Reset','重置'));
  step.onclick=()=>{pause();move(1);url(true)};
  prev.onclick=()=>{pause();move(-1);url(true)};
  reset.onclick=()=>{pause();start('');url(false)};
  actions.onclick=()=>{
    byLine=!byLine;bool(actions,byLine);ms=0;
    if(byLine&&atEnd()){start('play');return}
    if(!run)playNow();
  };
  end.onclick=()=>{pause();run='end';controls();locate()};
  jump.onclick=()=>{
    pause();goal=nextPush()||{at:200*(Math.floor(frame/200)+1),op:140};
    run='seek';controls();locate();
  };
  seek.oninput=()=>{
    const wanted=Number(seek.value);pause();
    const n=frames.findLastIndex(f=>f.offset<=wanted);
    if(n>=0)visit(n,wanted-frames[n].offset,true);
  };
  pick('center').onclick=()=>{world?.camera(input.camera);paint()};
  pick('motors').onclick=()=>{pause();board.hidden=false;bool(pick('motors'),true);paint()};
  pick('dismiss').onclick=closeBoard;
  pick('settings').onclick=()=>{closeBoard();trace.settings()};
  pick('dots').onclick=()=>{dots=!dots;bool(pick('dots'),dots);paint();url(!run)};
  bool(pick('dots'),true);
  pick('swap').onclick=()=>{
    if(!alternate||frame<0)return;
    pause();
    const [op,sub]=frames[frame].events[event];
    // A quiet comparison has no push operation. Stop at the next torque computation,
    // which sees the same integration time. Preserve the motor substep when possible.
    goal={at:frame,op:op===140&&paired!=='1'?141:op,sub,cell:selected};
    if(paired==='1'){
      input.controller=alternate.summary.controller;
      pick('controller').value=input.controller;
    }else{
      const old=input.mode;
      input.mode=alternate.summary.mode;paired=old;
      pick('mode').value=input.mode;
    }
    start('seek');url(false);
  };
  echo.onchange=()=>{paired=echo.value;goal=null;start('play');url(false)};
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&run==='play'&&ready){previous=null;cancelAnimationFrame(timer);timer=requestAnimationFrame(timeline)}
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!board.hidden){closeBoard();e.preventDefault()}
    else if(bench.classList.contains('expanded'))big.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    run='';worker?.terminate();cancelAnimationFrame(timer);frames=[];alternate=null;document.body.classList.remove('big-lab');
  },{once:true});
  boot();start(goal?'seek':matchMedia('(prefers-reduced-motion: reduce)').matches?'':'play');
}
