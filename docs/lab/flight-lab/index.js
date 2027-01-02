import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {sha,families,load} from './core.mjs?v=wind1';
import {layout,options} from './layout.js?v=wind2';
import {Flight} from './tape.js?v=wind1';
import {failure,status} from './events.js?v=wind1';
import {editor} from './editor.js?v=wind1';
import {windView,testBoth} from './wind-view.js?v=wind1';
import {createScene} from './scene.js?v=wind1';

const text=(n,s)=>{if(n.textContent!==s)n.textContent=s};
const speed=s=>3.6*Math.hypot(s[9],s[10],s[11]);
const seconds=k=>(k*.01).toFixed(2)+' s';
const choice=(sel,v)=>{if([...sel.options].some(o=>o.value===v))sel.value=v};
const enable=(el,on)=>el.setAttribute('aria-pressed',String(on));
const number=(v,max=999999)=>Math.min(max,Math.max(0,Math.round(Number(v))||0));
const address=values=>{
  const url=new URL(location.href);
  for(const [k,v] of Object.entries(values)){
    if(v==null||v==='')url.searchParams.delete(k);else url.searchParams.set(k,v);
  }
  history.replaceState(null,'',url);
};
export function mount(args){
  const {panel,signal,tr:t,svg,pool}=args;
  mountFrame(args,layout(t,pool,svg,sha));
  const $=s=>panel.querySelector(s),all=s=>Array.from(panel.querySelectorAll(s));
  const param=new URLSearchParams(location.search);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bench=$('.bench'),run=$('.toggle'),step=$('.step'),restart=$('.reset'),rate=$('.speed select');
  const prev=$('.rv-prev'),finish=$('.rv-end'),seek=$('.rv-seek'),expand=$('.enlarge'),wait=$('.rv-wait');
  const policy=$('.ar-pilot'),course=$('.ar-course'),seed=$('.ar-seed'),custom=$('.ar-custom'),drift=$('.ar-drift');
  const jump=$('.ar-next'),plan=$('.ar-plan'),camera=$('.ar-camera'),home=$('.ar-home'),compare=$('.ar-compare');
  const dialog=$('.ar-dialog'),close=$('.ar-close'),info=$('.ar-info'),sense=$('.ar-observe');
  const note=$('.ar-chip span'),detail=$('.ar-chip output'),lap=$('.ar-lap'),gate=$('.ar-gate'),time=$('.ar-clock');
  const speedo=$('.ar-speed'),alt=$('.ar-alt'),board=$('.ar-steps'),caption=$('.blurb');
  const motors=all('[data-m]').map(el=>({el,value:el.querySelector('output'),bar:el.querySelector('i'),spin:el.querySelector('small')}));
  const tick=document.createElement('button');
  tick.className='ar-tick';tick.textContent='+10 ms';step.after(tick);
  const twin=windView($,t),gust=twin.level;
  choice(gust,param.get('airGust'));
  let copying=gust.value!==''&&param.get('airSide')==='tape';
  const controls=[gust,twin.tape,twin.pilot,policy,course,custom,seed,drift,run,step,tick,prev,restart,finish,seek,jump,plan,camera,
    home,compare,sense,rate];
  tag(info,'p','ar-frame-note',t(
    'Target gate frame · +x forward, +z down. Position is aircraft minus target. Next gate is the following centre minus target. Yaw change compares the two gates.',
    '以当前目标门为原点，+x 朝前，+z 朝下。位置是机体相对门心的偏移。后一道门是两门中心之差，偏航差也是两门之间的角度。'));
  info.prepend(info.lastChild);
  const infoRows=[
    [0,3,t('Position','位置'),'m'],[3,3,t('Velocity','速度'),'m/s'],
    [6,3,t('Attitude','姿态'),'rad'],[9,3,t('Body rates','角速度'),'rad/s'],
    [12,4,t('Motor state','电机'),'ω/1500 − 1'],[16,3,t('Next gate','后一道门'),'m'],
    [19,1,t('Yaw change','偏航差'),'rad']
  ].map(([start,n,label,unit])=>{
    const row=tag($('.ar-data'),'div');
    tag(row,'span','',label);const value=tag(row,'code');tag(row,'small','',unit);
    return {start,n,value};
  });
  let ready=false,failed=false,playing=false,clock=0,timer=0,budget=0,worker,world,code,race,frame,pauseUntil=0;
  let stress=param.get('airStress')==='1',config,buttons=[],other,serial=0;
  const isGenerated=()=>families.includes(course.value);
  const lapIndex=f=>Math.floor(Math.min(f.count,f.total-1)/f.result[4]);
  const atLink=()=>({flyAt:race.at,flyOp:race.complete?null:race.index+1});

  choice(policy,param.get('flight'));choice(course,param.get('course'));choice(camera,param.get('flyCam'));
  rate.innerHTML=options([['guide',t('Guided','导览')],['line',t('Line','逐行')],...[.1,.25,.5,1,2,4].map(r=>[r,r+'×'])]);rate.value='guide';
  for(const [el,s] of [[step,t('Step line','逐行')],[tick,t('Complete 10 ms','完成 10 毫秒')],[restart,t('Reset','重置')],
    [seek,t('Integrate to time','积分至指定时刻')],[prev,t('Previous operation','上一步')]]){
    el.setAttribute('aria-label',s);el.title=s;
  }
  text($('.step span'),t('Step line','逐行'));
  function sync(){
    const ended=!!race?.done,modal=!dialog.hidden;
    const title=playing?t('Pause','暂停'):ended?t('Rerun','重跑'):t('Run','运行');
    if(run.ariaLabel!==title){
      run.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';
      run.setAttribute('aria-label',title);
    }
    bench.dataset.ready=String(ready);bench.dataset.done=String(ended);
    bench.classList.toggle('playing',playing);
    for(const n of controls)n.disabled=!ready||modal;
    step.disabled=tick.disabled=finish.disabled=jump.disabled=plan.disabled=!ready||modal||ended;
    if(ready&&!modal&&race?.pair)plan.disabled=false;
    prev.disabled=!ready||modal||!race?.at;
    text($('.runstate'),failed?t('Error','出错'):!ready?t('Loading','加载中'):ended?t('Complete','已结束'):
      playing?t('Running','运行中'):race?.at?t('Paused','暂停'):t('Ready','就绪'));
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    for(const n of buttons)n.disabled=!ready||modal;
  }
  function pause(write=true){
    playing=false;cancelAnimationFrame(timer);sync();
    if(ready&&write)address(atLink());
  }
  function bad(e){
    if(failed||signal.aborted)return;
    failed=true;ready=false;pause(false);
    wait.hidden=false;text(wait,t('Could not load the flight.','无法开始试飞。'));
    tag(wait,'small','',e.message||String(e));
    tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function observations(){
    if(info.hidden||race.pair?.copying)return;
    const s=frame.result;
    const measured=frame.events.some(e=>e.op===1036);
    for(const {start,n,value} of infoRows)text(value,measured?Array.from(s.subarray(30+start,30+start+n),x=>x.toFixed(3)).join(' '):'—');
  }
  function forecastText(f){
    const n=f.trials.length;
    if(!n)return '';
    return n+t(n===1?' forecast':' forecasts',' 次预演')+' · '+f.trials.reduce((a,v)=>a+v.length/3,0)+t(' steps',' 步');
  }
  function metrics(f){
    const {result:s,state,count,total,passed,judged,trials}=f;
    const n=s[4],lapN=lapIndex(f);
    text(time,seconds(f.time));
    text(lap,t('Lap ','圈 ')+(lapN+1)+' / '+s[3]);
    text(gate,t('Gate ','门 ')+(f.gate+1)+' / '+n);
    text(speedo,speed(state).toFixed(1));
    text(alt,Math.max(0,-state[8]).toFixed(2)+' m '+t('up','高'));
    const done=race.done;
    let decision='',number='';
    if(judged&&s[55]){
      decision=failure(s[55],t);number=t('Gate ','门 ')+(f.goal+1);
    }else if(done&&!s[2]){
      decision=t('End of tape','指令耗尽');number=count+' / '+total;
    }else if(done){
      decision=status(s[2],t);number=count+' / '+total;
    }else if(passed||judged&&s[54]){
      decision=t('Clear · G','通过 · 门')+(f.goal+1);number=(s[56]*100).toFixed(1)+' cm';
    }else if(f.op===2008){
      decision=t('Wind · world','世界系风速');number=s[15].toFixed(1)+' '+s[16].toFixed(1)+' m/s';
    }else if(f.op===2001){
      decision=t('Recorded controls','已记录指令');number='#'+f.at;
    }else if(f.op===1036){
      decision=t('Gate offset','相对门心');number=Math.hypot(...s.subarray(30,33)).toFixed(2)+' m';
    }else if(f.op===220||f.op===78){
      decision=t('Rotor response','转速响应');number=(100*f.events.at(-1).values[0]).toFixed(1)+'%';
    }else if(f.op===118||f.op===49){
      decision=t('Leg pairs','分段用时组合');number=String(s[64]);
    }else if(f.op===1037){
      decision=t('Four throttles','四路油门');
    }else if(f.rotor>=0){
      decision='M'+(f.rotor+1);number='u = '+f.orders[f.rotor].toFixed(4);
    }else if(trials.length&&!f.peek){
      decision=forecastText(f);
    }else if(f.peek){
      decision=t('Proposed position','候选点');
      number=t('G','门')+(f.goal+1);
    }else {
      const g=race.gates[f.gate];
      decision=t('To gate','距门心');
      number=Math.hypot(g[0]-state[6],g[1]-state[7],g[2]-state[8]).toFixed(2)+' m';
    }
    if(f.peer?.a&&f.orders.some(v=>v!=null)&&!judged&&!f.peek&&f.op!==2008){
      let delta=0;
      for(const [i,u]of f.orders.entries())if(u!=null)delta=Math.max(delta,Math.abs(u-f.peer.a[50+i])*50);
      decision=t('Max throttle Δ','最大油门差');number=delta.toFixed(3)+t(' pp',' 个百分点');
    }
    text(note,decision);text(detail,number);
    $('.ar-chip').dataset.flag=judged&&s[55]?'fail':passed?'pass':'';
    for(const [i,{el,bar,value,spin}] of motors.entries()){
      const u=f.orders[i],amount=u==null?0:(1+u)*50;
      text(value,u==null?'—':Math.round(amount)+'%');
      bar.style.width=amount+'%';
      text(spin,String(Math.round((1+state[22+i])*1500)));
      el.classList.toggle('active',f.rotor===i);
      el.title=u==null?t('Waiting for this command','待计算'):'u = '+u.toFixed(6);
    }
    if(race.pair)twin.hud(f,race.pair,motors);
    buttons.forEach((b,i)=>{
      const k=lapN*n+i;
      const state=k<count?'clear':i===f.gate?s[55]&&judged?'fail':'active':'';
      if(b.dataset.state!==state)b.dataset.state=state;
      b.setAttribute('aria-label',t('Lap ','第 ')+(lapN+1)+t(' · gate ',' 圈，第 ')+(i+1)+t('',' 门'));
    });
    seek.max=race.frames[race.last].state[2]?race.last:race.max;
    seek.value=f.at;
    seek.setAttribute('aria-valuetext',seconds(f.time));
    text($('.rv-count'),count+' / '+total);
    text(plan,race.pair?(race.pair.air.value?t('First Δ','首次修正'):t('To 1 s','到 1 秒')):policy.value==='compact'?t('Next plan','下次规划'):t('Forecast','预演'));
    text(jump,t('Next gate','下一道门'));
    observations();
  }
  function draw(manual=false){
    frame=race.inspect();
    if(race.done)playing=false;
    Object.assign(bench.dataset,{tick:race.at,time:frame.time,op:frame.op,visit:race.index+1,
      gates:frame.count,seed:config.seed,policy:policy.value,course:course.value,forecasts:frame.trials.length,
      committed:frame.committed,status:race.done?frame.result[2]:0,error:frame.judged?frame.result[55]:0});
    metrics(frame);world.draw(race,frame);code.draw(frame,manual);sync();
  }
  function review(fn){
    pause(false);code.live();fn();draw(true);address(atLink());
  }
  function skipTo(k){
    review(()=>race.to(k));
  }
  function seekGate(i){
    const goal=lapIndex(frame)*race.gates.length+i;
    let lo=0,hi=race.last;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(race.frames[m].state[1]>goal)hi=m;
      else lo=m+1;
    }
    review(()=>{
      race.to(lo);
      while(race.current.state[1]<=goal&&!race.done)race.nextGate();
    });
  }
  function forecast(){
    const compact=race.policy==='compact',marker=compact?49:259;
    review(()=>{
      do{
        const tape=race.current.trace;
        for(let n=race.index+1;n<tape.length/6;n++)
          if(tape[6*n]===marker){race.index=n;return}
        if(race.current.state[2]){race.to(race.at);return}
        race.to(race.at+1);
        race.index=-1;
      }while(true);
    });
  }


  function newSeeds(preferred){
    const customMode=isGenerated(),i=families.indexOf(course.value);
    custom.hidden=drift.hidden=!customMode;seed.hidden=customMode;
    if(customMode){
      const defaultSeed=910000+i*8;
      custom.value=String(preferred==null?defaultSeed:number(preferred));
      enable(drift,stress);
    }else{
      const items=worker.tracks[course.value];
      seed.innerHTML=options(items.map(row=>[row.seed,'#'+row.seed]));
      const slot=preferred!=null&&items.some(row=>String(row.seed)===String(preferred));
      if(!slot&&(course.value==='official'||course.value==='stress'))seed.value='43010';
      else choice(seed,String(preferred));
    }
  }
  function updateCourse(auto=false,at=0,visit=Infinity,link=true){
    if(!ready)return;
    serial++;pause(false);
    try{
      const generated=isGenerated();
      if(generated){
        custom.value=number(custom.value);
        config={family:course.value,seed:Number(custom.value),stress:Number(stress)};
      }else config=worker.tracks[course.value].find(d=>d.seed===Number(seed.value));
      race=new Flight(worker.rig,config,policy.value,gust.value===''?null:Number(gust.value),copying);
      twin.setup(race.pair);
      args.raceChecks?.(race.pair?'gust':'normal');
      world.setCourse(race.gates);world.camera(camera.value);
      code.change(race);
      text($('.program-size'),copying?t('Fixed · 100 Hz','固定 · 100 Hz'):policy.value==='perf'?'11,537 B':'3,617 B');
      if(race.pair)text(caption,t(
        'Wind test · Both aircraft face the same 0.20 s pulse. Feedback reads the new state. Fixed repeats the original throttles. Select either row to inspect its code.',
        '侧风实验 · 两架飞机承受相同的 0.20 秒阵风。闭环端根据新状态重算油门，固定端照放原指令。点闭环或固定可切换视角和代码。'));
      else text(caption,t('Xijie Huang · The quad reads its state and two gates at 100 Hz. Drag to orbit. Pause to inspect the four commands or fly both policies from this start.',
        'Xijie Huang · 飞机每秒读取 100 次自身状态和两道门的信息。拖动旋转视角，暂停可逐行查看四个电机的指令，也能在同一起点对跑。'));
      sense.setAttribute('aria-expanded','false');info.hidden=true;
      board.replaceChildren();buttons=race.gates.map((_,i)=>{
        const b=tag(board,'button','',String(i+1));
        b.onclick=()=>seekGate(i);return b;
      });
      race.to(at,visit);draw(at>0);
      if(link)address({airGust:gust.value,airSide:copying?'tape':null,flight:policy.value,course:course.value,airSeed:config.seed,airStress:generated&&stress?1:null,
        view:null,calls:null,...(auto?{flyAt:null,flyOp:null}:atLink())});
      if(auto)start();
    }catch(e){bad(e)}
  }
  // Stretch a few actual stops when a race starts. There is no separate
  // line-counter animation. On a virtual rollout even the clock stays put.
  function guided(count){
    const until=race.at+count-(race.complete?0:1);
    while(!race.done&&race.at<=until){
      if(race.complete){
        if(race.at===until)return 0;
        race.to(race.at+1);
        race.index=-1;
      }
      const {trace,state}=race.current;
      const first=race.at===1,changed=state[1]===1&&state[64]>0;
      for(let i=race.index+1;i<trace.length/6;i++){
        const k=6*i,n=trace[k];
        let stop=0;
        if(first&&(n===1036||n===118||n===49||n===1037))stop=495;
        if(n===220||n===78)stop=450;
        if(n===1046&&state[1]<=2)stop=375;
        if(changed){
          if(n===118||n===49)stop=460;
          if(n===259&&(trace[k+1]===1||trace[k+1]===state[62]))stop=630;
          if(n===237||n===96)stop=190;
          if(n===1037)stop=360;
        }
        if(race.pair){
          stop=0;
          if(n===2008)stop=440;
          if(race.pair.air.value&&race.at===102&&(n===1037||n===2001))stop=720;
          if(n===1051&&race.at===race.pair.other.end[0])stop=1250;
          else if(n===1051&&race.at===120)stop=320;
        }
        if(stop){race.index=i;return stop}
      }
      race.to(race.at);
    }
    return 0;
  }
  function loop(now){
    if(!playing||signal.aborted||document.hidden)return;
    if(now<pauseUntil){clock=now;timer=requestAnimationFrame(loop);return}
    const stepMode=rate.value==='line',guide=rate.value==='guide';
    const delay=stepMode?215:guide?20:10/Number(rate.value);
    budget+=Math.max(0,Math.min(88,now-clock));clock=now;
    if(budget>=delay){
      const steps=Math.floor(budget/delay);budget%=delay;
      try{
        if(stepMode)race.nextLine();
        else if(guide)pauseUntil=now+guided(steps);
        else race.to(race.at+steps-(race.complete?0:1));
        draw(stepMode||!race.complete);
      }catch(e){bad(e);return}
    }
    if(playing)timer=requestAnimationFrame(loop);
    else if(ready)address(atLink());
  }
  function start(){
    if(!ready||playing)return;
    if(race.done)updateCourse(false,0,Infinity,false);
    code.live();
    address({flyAt:null,flyOp:null,view:null,calls:null});
    playing=true;budget=pauseUntil=0;clock=performance.now();sync();timer=requestAnimationFrame(loop);
  }
  async function compareBoth(){
    pause();
    const round=++serial;
    dialog.hidden=false;sync();close.focus({preventScroll:true});
    text($('#ar-title'),race.pair?t('Wind test','侧风实验')+' · '+policy.value+' · '+gust.value+' m/s':t('Same start','同一起点')+'  ·  #'+config.seed);
    const table=$('.ar-table'),desc=$('.ar-dialog p');
    table.replaceChildren();text(desc,t('Flying both controllers…','两套飞控正在从同一起点起飞…'));
    try{
      other=other||await worker.fork();
      if(signal.aborted||round!==serial)return;
      const fields=[t('Pilot','策略'),t('Gates','过门'),t('Peak','峰值'),t('Time','时间')];
      for(const field of fields)tag(table,'small','',field);
      const rows=[];
      if(race.pair){
        for(const r of testBoth(other,config,policy.value,race.pair)){
          rows.push({...r,pilot:r.copy?'tape':'pilot',exit:failure(r.cause,t)||(r.statusCode?status(r.statusCode,t):t('End of tape','指令耗尽'))});
        }
      }else for(const pilot of ['perf','compact']){
        const {state}=other.begin(config,pilot);
        let peak=0;
        const gates=[];
        while(true){
          const verdict=other.tick(),s=other.raw();
          peak=Math.max(peak,speed(s));
          if(s[54])gates.push(s[0]);
          if(verdict){
            const elapsed=s[0],statusCode=s[2];
            const exit=failure(s[55],t)||status(statusCode,t);
            rows.push({pilot,elapsed,statusCode,peak,exit,gates,total:state[3]*state[4]});
            break;
          }
        }
      }
      if(race.pair)text(desc,t(
        'Both flights use the same aircraft and start. The wind changes at 1.00 s and returns to its original value at 1.20 s. Choose a row for its last step.',
        '两次飞行的机体和初始状态相同。1.00 秒时风速改变，1.20 秒时恢复原值。选择任一行查看最后一步。'));
      else text(desc,t('Both policies ran here with the same aircraft, course and wind. Pick a row to review the finish or the last gate attempt.',
        '两套策略在当前浏览器中使用相同飞机、赛道和风速。点击任一行查看冲线或最后一次尝试。'));
      for(const {pilot,elapsed,statusCode,peak,exit,gates,total} of rows){
        const b=tag(table,'button');b.dataset.pilot=pilot;
        tag(b,'b','',race.pair?twin.side(pilot==='tape'):pilot==='perf'?'Perf':'Compact');
        tag(b,'span','',gates.length+' / '+total);
        tag(b,'span','',peak.toFixed(1)+' km/h');
        tag(b,'span','',seconds(elapsed));
        const note=tag(b,'small','',exit);note.dataset.won=String(statusCode===1);
        b.onclick=()=>{dialog.hidden=true;if(race.pair)copying=pilot==='tape';else policy.value=pilot;updateCourse(false,elapsed);run.focus({preventScroll:true})};
      }
    }catch(e){text(desc,String(e.message||e))}
  }
  run.onclick=()=>playing?pause():start();
  step.onclick=()=>review(()=>race.nextLine());
  tick.onclick=()=>review(()=>race.to(race.at+(race.complete?1:0)));
  prev.onclick=()=>review(()=>race.previous());
  finish.onclick=()=>skipTo(race.max);
  seek.oninput=()=>skipTo(Number(seek.value));
  jump.onclick=()=>review(()=>race.nextGate());
  restart.onclick=()=>updateCourse();
  plan.onclick=()=>race.pair?review(()=>twin.firstCorrection(race)):forecast();
  gust.onchange=()=>{
    if(gust.value==='')copying=false;
    updateCourse(!reduced&&gust.value!=='',gust.value===''?frame.time:93);
  };
  twin.pilot.onclick=twin.tape.onclick=e=>{
    const next=e.currentTarget===twin.tape;
    if(copying===next)return;
    copying=next;updateCourse(false,race.at);
  };
  policy.onchange=()=>updateCourse(playing,playing?0:frame.time);
  course.onchange=()=>{
    const keep=['official','stress'].includes(course.value)&&config.seed>=43000&&config.seed<=43011;
    newSeeds(keep?config.seed:null);updateCourse(playing||!reduced);
  };
  seed.onchange=custom.onchange=()=>updateCourse(playing||!reduced);
  custom.onkeydown=e=>{if(e.key==='Enter')custom.blur()};
  drift.onclick=()=>{stress=!stress;enable(drift,stress);updateCourse(playing,playing?0:frame.time)};
  camera.onchange=()=>{world.camera(camera.value);world.draw(race,frame);address({flyCam:camera.value})};
  home.onclick=()=>{camera.value='follow';camera.onchange()};
  sense.onclick=()=>{
    info.hidden=!info.hidden;sense.setAttribute('aria-expanded',String(!info.hidden));
    if(!info.hidden){
      pause();
      if(!frame.events.some(e=>e.op===1036))review(()=>{
        race.to(Math.max(1,race.at));
        race.index=race.current.trace.findIndex((v,i)=>i%6===0&&v===1036)/6;
      });
      observations();
    }
  };
  compare.onclick=compareBoth;
  close.onclick=()=>{serial++;dialog.hidden=true;sync();compare.focus({preventScroll:true})};
  rate.onchange=()=>{budget=pauseUntil=0;clock=performance.now()};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'flight-lab'}));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));sync()};
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(timer);
    if(!document.hidden&&playing){clock=performance.now();timer=requestAnimationFrame(loop)}
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!dialog.hidden)close.click();
    else if(!info.hidden)sense.click();
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(timer);serial++;document.body.classList.remove('big-lab');
  },{once:true});
  sync();text(wait,t('Loading the flight controller…','加载飞控程序…'));
  load(signal).then(api=>{
    if(signal.aborted)return;
    worker=api;
    world=createScene($('.ar-room canvas'),signal);
    code=editor(args,worker.code,()=>pause(),j=>review(()=>race.to(race.at,j)));
    newSeeds(param.get('airSeed'));
    wait.hidden=true;ready=true;
    const requested=number(param.get('flyAt')),stopped=param.has('flyAt')||reduced||param.has('view')||param.has('calls');
    const visit=param.has('flyOp')?Math.max(0,number(param.get('flyOp'))-1):Infinity;
    updateCourse(!stopped,requested,visit,false);
    if(ready&&['guide','raw'].includes(param.get('view')))code.show(param.get('view'));
  }).catch(bad);
}
