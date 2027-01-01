import {mountFrame,tag} from '../program-view/view.js';
import {stage} from './stage.js';
import {program,release,number,sec,deg} from './program.js';

const motors=['free-pedal','free','bolted'];
const authors={astra:'Astra',fable:'Fable','1':'Opus 1','2':'Opus 2','3':'Opus 3'};
const pick=(map,key,first)=>Object.hasOwn(map,key)?key:first;
const insert=(select,key,text)=>select.add(new Option(text,key));
function testName(c,t){
  if(c.kind==='plain')return t('No disturbance','无扰动');
  const {shove_force:f,shove_at:s,friction:mu,backpack:kg}=c.params;
  return [f&&(f>0?t('Right ','向右 '):t('Left ','向左 '))+Math.abs(f)+' N · '+s+' s',kg&&kg+' kg',mu&&'μ '+mu].filter(Boolean).join(' + ');
}
function smallMap(canvas,gates,face,frames,index){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const X=x=>w*(.065+.87*x/40),Y=y=>h*(.50-y/13);
  ctx.clearRect(0,0,w,h);
  const line=(a,b,c,d)=>{ctx.beginPath();ctx.moveTo(X(a),Y(b));ctx.lineTo(X(c),Y(d));ctx.stroke()};
  ctx.lineCap='round';ctx.lineWidth=2;ctx.strokeStyle='#c7e8e442';
  line(0,0,40,0);
  const row=frames[index];
  ctx.lineWidth=4;
  gates.forEach(([x,y],i)=>{
    const [u,v]=face[i];
    ctx.strokeStyle=(i<row.gates||row.outcome.reached)?'#77e4cc':i===row.gates?'#ff8e5e':'#d8e4e3';
    line(x+v*1.5,y-u*1.5,x-v*1.5,y+u*1.5);
  });
  ctx.beginPath();ctx.strokeStyle='#8bdecd';ctx.lineWidth=3;
  for(let i=0;i<=index;i++){
    const pos=frames[i].pose.xyz;ctx.lineTo(X(pos[3]),Y(pos[4]));
  }
  ctx.stroke();const p=row.pose.xyz;
  ctx.fillStyle='#ff8655';ctx.beginPath();ctx.arc(X(p[3]),Y(p[4]),7,0,Math.PI*2);ctx.fill();
}
function parse(){
  const url=new URL(location.href);
  const mount=motors.includes(url.searchParams.get('bike'))?url.searchParams.get('bike'):motors[0];
  const author=pick(authors,url.searchParams.get('rider'),'astra');
  const key=url.searchParams.get('ride')||'';
  const test=/^(shove-(left|right)-(50N-at-5|(100|150|200|300)N-at-[25])s|backpack-(4|8|12|16)kg|grip-0\.[568]|all-(right|left)-200N-12kg-grip-0\.6)$/.test(key)?key:'plain';
  const cue=url.searchParams.get('bikeAt');
  return {mount,author,test,cue};
}
function share(info,cue){
  const u=new URL(location.href);
  for(const [k,v,base] of [['bike',info.mount,motors[0]],['rider',info.author,'astra'],['ride',info.test,'plain'],['bikeAt',cue,null]]){
    if(!v||v===base)u.searchParams.delete(k);
    else u.searchParams.set(k,v);
  }
  history.replaceState(history.state,'',u);
}
const rider=info=>'solid-'+info.mount+'-'+info.author;
export async function mount(context){
  const {panel,tr:t,signal,svg,onFrame}=context;
  const params=new URLSearchParams(location.search),init=parse(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $=q=>panel.querySelector(q);
  const opts=(key,label)=>'<select class="gb-'+key+'" aria-label="'+label+'"></select>';
  const title='<b class="gb-title">'+t('G1 · Cycling','G1 · 骑行')+'</b>';
  const html='<div class="gb-scene"><canvas class="gb-world" aria-label="'+t('G1 riding between the gates','G1 骑行穿过门柱')+'"></canvas>'+
    '<div class="gb-dash"><div><b class="gb-speed"></b><span class="gb-clock"></span><span class="gb-lean"></span></div><span class="gb-aim"></span></div>'+
    '<canvas class="gb-map" width="310" height="92" aria-label="'+t('Actual route','实际路径')+'"></canvas>'+
    '<div class="gb-hud"><span class="gb-state"></span><span class="gb-strike" hidden></span></div>'+
    '<div class="gb-cams" role="group" aria-label="'+t('View','视角')+'">'+
    [['side',t('Side','侧视')],['follow',t('Chase','跟车')],['track',t('Above','俯视')]].map(([key,label])=>'<button data-cam="'+key+'">'+label+'</button>').join('')+'</div></div>'+
    '<div class="gb-settings">'+opts('case',t('Ride condition','测试条件'))+opts('jump',t('Run to an event','运行到指定事件'))+'</div>';
  mountFrame(context,{id:'g1bike',style:new URL('./style.css',import.meta.url),link:release,
    top:title+opts('motor',t('Bicycle','自行车'))+opts('author',t('Rider program','骑行程序'))+'<span class="elapsed">0.00 s</span>',html});
  onFrame?.();
  const bench=$('.bench'),wait=$('.rv-wait'),run=$('.toggle'),step=$('.step'),seek=$('.rv-seek'),finish=$('.rv-end');
  const test=$('.gb-case'),mount=$('.gb-motor'),author=$('.gb-author'),jump=$('.gb-jump');
  const map=$('.gb-map'),speed=$('.speed select'),reset=$('.reset'),prev=$('.rv-prev'),expand=$('.enlarge');
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let scene;
  try{scene=stage($('.gb-world'),signal)}catch(e){
    worker.terminate();wait.textContent=t('WebGL is required for the G1 rider.','骑行场景需要 WebGL。');return;
  }
  const source=program(context,{pause,select});
  const types=[t('Pedal','脚踏'),t('E-bike','电动'),t('Bolted','固定骑姿')];
  motors.forEach((key,i)=>insert(mount,key,types[i]));
  for(const key of ['astra','fable','1','2','3'])insert(author,key,authors[key]);
  const marks={
    base:t('Jump to…','跳至…'),g1:t('Gate 1','第 1 道门'),g2:t('Gate 2','第 2 道门'),g3:t('Gate 3','第 3 道门'),
    push:t('First push','侧推'),post:t('Post contact','碰杆'),release:t('Grip or clip','脱把或脱锁'),end:t('Finish','结束')
  };
  for(const [key,label] of Object.entries(marks))insert(jump,key,label);
  const viewName=pick({side:1,follow:1,track:1},params.get('bikeCam'),'side');
  function camera(k){
    for(const b of panel.querySelectorAll('[data-cam]'))b.setAttribute('aria-pressed',String(k===b.dataset.cam));
    scene.camera(k);
  }
  for(const b of panel.querySelectorAll('[data-cam]'))b.onclick=()=>camera(b.dataset.cam);
  camera(viewName);
  let session=0,frames=[],idx=0,pc=-1,ready=false,failed=false,busy=false,play=false,model,first,config;
  let tests=null,raf=0,then=0,seekTo='',wantStep=false,notice='',progress=0;
  function atEnd(){return ready&&frames[idx].outcome.done&&pc<0}
  function controls(){
    const done=atEnd();
    const name=play?t('Pause','暂停'):done?t('Ride again','重新骑行'):t('Play','运行');
    const html=svg(play?'pause':'play')+'<span>'+name+'</span>';
    if(run.ariaLabel!==name){run.innerHTML=html;run.ariaLabel=name}
    run.disabled=!ready;step.disabled=!ready||done;prev.disabled=!ready||(idx<1&&pc<0);
    finish.disabled=!ready||done||seekTo==='end';seek.disabled=!ready||frames.length<2;
    seek.max=Math.max(0,frames.length-1);seek.value=Math.max(0,idx);
    step.querySelector('span').textContent=t('Step line','逐行');
    for(const e of [test,mount,author,jump])e.disabled=!ready;
    reset.disabled=(!ready&&!failed);
    const expandTitle=bench.classList.contains('expanded')?t('Exit full screen','退出全屏'):t('Full screen','全屏');
    expand.ariaLabel=expandTitle;
    $('.runstate').textContent=failed?t('Error','出错'):!ready?t('Loading','加载中'):seekTo?t('Seeking','推演中'):play?t('Riding','骑行中'):
      done?t('Finished','结束'):pc>=0?t('Step line','逐行'):idx<frames.length-1?t('Review','回看'):t('Paused','暂停');
    bench.classList.toggle('playing',play);
    Object.assign(bench.dataset,{done,ready,cursor:idx,ride:config.test,rider:config.author,bike:config.mount});
  }
  function paint(force=false){
    if(!ready)return;
    const frame=frames[idx],after=pc<0||pc>=frame.trace?.lines.length+2;
    const shown=after?idx:Math.max(0,idx-1);
    const r=frames[shown],o=r.outcome;
    scene.render(r.pose);
    smallMap(map,model.gates,model.facing,frames,shown);
    $('.gb-clock').textContent=$('.elapsed').textContent=sec(r.time);
    $('.gb-speed').textContent=number(r.speed)+' m/s';
    $('.gb-lean').textContent=t('Lean ','倾角 ')+deg(r.lean);
    $('.gb-aim').textContent=(r.gates<3?t('Gate ','门 ')+(r.gates+1):t('Finish','终点'))+' · '+number(r.distance,1)+' m';
    const p=r.physics||{};
    let status;
    if(o.reached)status=t('Finished','完赛')+' · '+sec(r.time);
    else if(o.fallen)status=(o.off_bike?t('Off the bike','离车'):t('Fell','摔倒'))+' · '+sec(r.time);
    else if(o.timed_out)status=t('Time limit','超时');
    else if(p.pushed)status=(p.force>0?'→ ':'← ')+Math.abs(p.force)+' N · '+p.pushed+' ms';
    else if(p.moves?.length){
      const [,side,part,on]=p.moves.at(-1);
      status=(side==='right'?t('Right ','右'):t('Left ','左'))+(part==='foot'?t('foot','脚'):t('hand','手'))+
        (on?t(' attached','重新接触'):t(' released','脱开'));
    }else status=config.mount==='free-pedal'?(r.cadence==null?t('Pedal drive','脚踏驱动'):number(r.cadence*30/Math.PI,0)+' rpm · '+number(p.torque??0,1)+' N·m'):
      t('Drive ','驱动 ')+number(r.throttle)+' m/s';
    if(!after)status=t('Input pose','输入姿态')+' · '+sec(r.time);
    const flag=$('.gb-state');
    flag.textContent=notice||status;flag.dataset.tone=o.reached?'ok':o.fallen||o.timed_out||p.pushed||notice?'alert':'';
    const pole=$('.gb-strike');pole.hidden=!o.hit_post;
    if(o.hit_post)pole.textContent=t('Post contact','碰杆');
    $('.rv-count').textContent=r.gates+'/3 '+t('gates','道门');
    source.draw(frame,pc,force);
    Object.assign(bench.dataset,{time:number(r.time),gates:r.gates,hit:o.hit_post,verdict:o.reached?'finish':o.fallen?'fall':o.timed_out?'timeout':'riding'});
    controls();
  }
  function pause(){
    play=false;wantStep=false;seekTo='';then=0;cancelAnimationFrame(raf);raf=0;controls();
  }
  function more(n=1){
    if(!ready||busy||frames.at(-1)?.outcome.done)return;
    busy=true;worker.postMessage({session,type:'run',n});
  }
  function select(n){
    if(!ready)return;
    pause();notice='';
    if(idx>0&&n<source.len()){pc=Math.max(0,n);paint(true);return}
    if(idx<frames.length-1){idx++;pc=0;paint(true)}
    else if(!frames[idx].outcome.done){wantStep=true;more()}
    else{pc=-1;paint(true)}
  }
  function matched(a,mark){
    if(/^g[123]$/.test(mark))return a.gates>=Number(mark[1]);
    if(mark==='push')return a.physics?.pushed;
    if(mark==='release')return a.physics?.moves?.length;
    if(mark==='post')return a.outcome.hit_post;
    return a.outcome.done;
  }
  function advanceCue(){
    const end=frames.at(-1);
    if(!seekTo||!ready)return;
    const found=frames.findIndex(f=>matched(f,seekTo));
    if(found>=0||end.outcome.done){
      if(found<0)notice=t('No such event · ','本局没有该事件 · ')+sec(end.time);
      idx=found>=0?found:frames.length-1;pc=-1;
      pause();paint(true);return;
    }
    idx=frames.length-1;paint();more(8);
  }
  function go(mark){
    if(!ready||!Object.hasOwn(marks,mark)||mark==='base')return;
    pause();source.trace();notice='';play=true;pc=-1;seekTo=mark;
    share(config,mark);advanceCue();
  }
  function loop(now){
    raf=0;
    if(!play||!ready||seekTo)return;
    if(document.hidden){then=0;raf=requestAnimationFrame(loop);return}
    if(!then)then=now;
    const period=50/Number(speed.value);
    let ticks=Math.min(5,Math.floor((now-then)/period),frames.length-1-idx);
    if(ticks>0){
      idx+=ticks;pc=-1;then+=ticks*period;
      if(now-then>period*3)then=now;
      if(frames[idx].outcome.done){pause();paint(true);return}
      paint();
    }
    if(frames.length-idx<4)more(3);
    raf=requestAnimationFrame(loop);
  }
  function resume(){
    if(!ready)return;
    if(atEnd()){open({...config,cue:null},true);return}
    pause();play=true;notice='';pc=-1;source.trace();paint(true);
    share(config,null);more(2);raf=requestAnimationFrame(loop);
  }
  function fail(text){
    failed=true;ready=false;pause();
    wait.hidden=false;wait.textContent=t('Ride unavailable','骑行加载失败');
    tag(wait,'small','',text);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function open(cfg,auto){
    if(failed){location.reload();return}
    config={...cfg,auto};mount.value=config.mount;author.value=config.author;
    ready=false;busy=false;notice='';frames=[];idx=0;pc=-1;progress=0;
    pause();session++;
    wait.hidden=false;wait.textContent=t('Loading the G1 and bicycle…','加载 G1 和自行车…');
    $('.elapsed').textContent='0.00 s';$('.gb-hud').hidden=$('.gb-dash').hidden=true;
    worker.postMessage({type:'reset',session,id:rider(config),test:config.test});
  }
  function change(){
    const newConfig={mount:mount.value,author:author.value,test:test.value,cue:null};
    share(newConfig,null);open(newConfig,!reduced);
  }
  mount.onchange=author.onchange=test.onchange=change;
  jump.onchange=()=>{const v=jump.value;jump.value='base';go(v)};
  run.onclick=()=>play?pause():resume();
  step.onclick=()=>{source.trace();select(pc<0?(idx?source.len():0):pc+1)};
  prev.onclick=()=>{pause();notice='';idx=Math.max(0,idx-1);pc=-1;paint(true)};
  reset.onclick=()=>{share(config,null);open({...config,cue:null},false)};
  finish.onclick=()=>go('end');
  seek.oninput=()=>{const target=Number(seek.value);pause();idx=Math.min(frames.length-1,target);pc=-1;notice='';paint(true)};
  expand.onclick=()=>{
    document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls();
  };
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))expand.click();
  },{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'g1bike'}));
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.session!==session)return;
    try{
      if(m.type==='error'){fail(m.text);return}
      if(m.type==='load'){
        const n=Math.round(m.n/m.total*100);
        if(n!==progress)wait.textContent=t('G1 bicycle model','G1 骑行模型')+' · '+n+'%  /  35.5 MiB';
        progress=n;return;
      }
      if(m.type==='setup'){wait.textContent=t('Starting Python and MuJoCo…','启动 Python 和 MuJoCo…');return}
      if(m.type==='model'){scene.init(m.spec);model={gates:m.spec.gates,facing:m.spec.facing};return}
      if(m.type==='start'){
        first=m.first;tests=m.tests;source.init(m,rider(config));
        test.replaceChildren();
        for(const [key,value] of Object.entries(tests))insert(test,key,testName(value,t));
        test.value=config.test;
        test.title=tests[config.test].inside?t('Within the practice range','练习范围内'):t('Beyond the practice range','练习范围外');
        scene.pack(m.params.backpack>0);
        frames=[{...first,gates:first.gates_passed,distance:first.waypoint_distance,pose:m.pose,cycle:0}];
        ready=true;busy=false;wait.hidden=true;
        $('.gb-hud').hidden=$('.gb-dash').hidden=false;
        $('.blurb').textContent=config.mount==='free-pedal'?
          t('The legs drive the rear wheel. The arms steer. Click a line to inspect the pose that triggered it.','双腿踩踏驱动后轮，双臂负责转向。点击代码行可查看作决定时的姿态。'):
          config.mount==='free'?t('The motor cuts out when the right hand loses its grip.','右手脱把后，电机停止驱动和制动。'):
          t('The pelvis is fixed to the bike. The arms steer it through three gates.','骨盆固定在车架上，双臂操纵车把穿过三道门。');
        paint(true);
        if(config.cue&&config.cue!=='base'&&Object.hasOwn(marks,config.cue))go(config.cue);
        else if(config.auto)resume();
        return;
      }
      if(m.type==='rows'){
        busy=false;frames.push(...m.rows);
        if(seekTo)advanceCue();
        else if(wantStep){wantStep=false;idx++;pc=0;paint(true)}
        else if(!play)controls();
      }
    }catch(e){fail(String(e))}
  };
  signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);source.dispose();worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  open(init,!reduced);
}