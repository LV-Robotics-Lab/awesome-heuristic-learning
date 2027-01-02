import {mountFrame,tag} from '../program-view/view.js';
import {width,chunk} from './codec.mjs';
import {loadRider,stage} from './stage.js';
import {program,link,readOps,legs} from './program.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const digits=(x,d=2)=>Number(x).toFixed(d);
const put=(n,s)=>{if(n.textContent!==s)n.textContent=s};
const ms=tick=>digits(tick/1000,3)+' s';
function markup(t,svg){
  const menu=(cls,title)=>'<select class="gt-'+cls+'" aria-label="'+title+'"></select>';
  const fields=(...keys)=>keys.map(key=>'<div><span class="gt-'+key+'K"></span><output class="gt-'+key+'"></output></div>').join('');
  return {
    top:'<strong class="gt-title">G1</strong>'+menu('group',t('Course group','路线组'))+menu('route',t('Ride','骑行路线')),
    html:'<div class="gt-stage">'+
      '<div class="gt-speed"><div><b>0.0</b><small> km/h</small></div><span></span></div>'+
      '<div class="gt-view">'+menu('camera',t('Camera','视角'))+'<button class="gt-center" aria-label="'+t('Recenter','视角回正')+'">'+svg('target')+'</button></div>'+
      '<output class="gt-action"></output><button class="gt-motors" aria-expanded="false">'+t('29 joints','29 个关节')+'</button>'+
      '<div class="gt-grid" hidden></div></div>'+
      '<div class="gt-lower"><div class="gt-nav">'+menu('jump',t('Jump to a maneuver','跳到动作'))+
      '<div class="gt-road"><div></div><i></i></div><output class="gt-meter"></output></div>'+
      '<div class="gt-info">'+fields('primary','secondary','third')+'</div></div>'
  };
}
function timing(ops,frame){
  // A live view selects an operation that actually executed at the current
  // maneuver. Single stepping follows every visit, including repeated solves.
  const match=(...ids)=>ops.findIndex(op=>ids.includes(op.id));
  const id=frame[79];
  if(frame[86]!==0)return match(2);
  if(id===0||id===5)return match(7,9,6);
  if(id===4)return match(17,18);
  if(id===2||id===3)return match(16);
  if(frame[103])return match(11,12);
  if(Math.abs(frame[88])>.008)return match(14);
  return match(19,27);
}
async function resource(file,signal){
  const r=await fetch(new URL(file,import.meta.url),{signal});
  if(!r.ok)throw Error(file+' · '+r.status);
  return r.json();
}

export async function mount(context){
  const {panel,signal,svg,tr:t,onFrame}=context;
  mountFrame(context,{...markup(t,svg),id:'g1trail',style:new URL('style.css',import.meta.url),link});
  onFrame?.();
  const $=x=>panel.querySelector(x),bench=$('.bench'),status=$('.rv-wait'),host=$('.gt-stage');
  const tagName=k=>$('.gt-'+k),measure=$('.rv-count'),progress=$('.rv-seek'),end=$('.rv-end');
  const [play,step,reset,prev,full]=['toggle','step','reset','rv-prev','enlarge'].map(k=>$('.'+k));
  const speed=$('.speed select'),runstate=$('.runstate');
  const [group,route,jump,camera,action,road,meter,grid,motors]=['group','route','jump','camera','action','road','meter','grid','motors'].map(tagName);
  const aim=tagName('center'),rail=road.querySelector('i'),fill=road.querySelector('div');
  const speedValue=$('.gt-speed b'),stageText=$('.gt-speed span');
  const readout=['primary','secondary','third'].map(name=>[tagName(name+'K'),tagName(name)]);
  const modeNames=legs(t),params=new URL(location.href).searchParams;
  const withMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const face={follow:t('Follow','跟随'),chase:t('Chase','后方跟随'),side:t('Side','侧面'),top:t('Above','俯视')};
  const names={t:t('Standard','标准组'),s:t('Stress','压力组'),a:t('Light A/B','信号对照')};
  const reason=key=>({success:t('Pass','通过'),recovery:t('Lost contact','回踏未达标'),speed:t('Speed','速度未达标'),one_foot:t('One foot','单脚未达标')})[key]||key;
  let path='',meta,world,scene,worker,catalog,trace,gen=0,joints=[];
  let nRows=0,ticks=0,blocks=[],row=0,pos=0,asked=0,done=false,proof=false;
  let running=false,then=0,raf=0,credit=0,target=null,failed=false,pressed=null,review=false;
  for(const [key,label] of Object.entries(face))camera.add(new Option(label,key));
  for(const [key,label] of Object.entries(names))group.add(new Option(label,key));
  const preferredCamera=key=>key?.startsWith('a')?'chase':'follow';
  camera.value=Object.hasOwn(face,params.get('trailCam'))?params.get('trailCam'):preferredCamera(params.get('trail'));
  for(const x of [8,16])speed.add(new Option(x+'×',x));
  const frame=i=>blocks[Math.floor(i/chunk)].subarray((i%chunk)*width,(i%chunk+1)*width);
  const finished=()=>!!nRows&&done&&row===nRows-1&&pos===frame(row)[132]-1;
  const mode=t('500 Hz','500 Hz');
  $('.program-size').textContent=mode;
  $('.blurb').textContent=t('The hands steer. The feet drive the pedals. Choose Light A/B to change one signal on the same ride. Drag to orbit.',
    '双手控制车把，双脚驱动踏板。选「信号对照」可在同一路线上只反转一盏灯。拖动旋转视角。');
  for(const [b,label] of [[step,t('Next operation','下一操作')],[prev,t('Previous operation','上一操作')],[reset,t('Restart the ride','重新骑行')]])
    b.setAttribute('aria-label',label);
  function fail(err){
    if(signal.aborted)return;
    failed=true;running=false;target=null;worker?.terminate();cancelAnimationFrame(raf);
    status.hidden=false;status.textContent=t('Could not start the ride.','骑行载入失败。');
    tag(status,'small','',String(err));tag(status,'button','',t('Reload','刷新页面')).onclick=()=>location.reload();
    buttons();
  }
  function share(){
    const url=new URL(location.href),p=url.searchParams;
    for(const k of ['trail','trailAt','trailCam'])p.delete(k);
    if(path!=='t11')p.set('trail',path);
    if(row&&!running&&target==null)p.set('trailAt',String(row*2));
    if(camera.value!==preferredCamera(path))p.set('trailCam',camera.value);
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  function buttons(){
    const busy=running||target!=null,lock=!nRows||failed,f=finished();
    bench.classList.toggle('playing',busy);
    bench.dataset.ready=String(!lock);bench.dataset.done=String(f);bench.dataset.cursor=String(row);
    bench.dataset.proof=done?String(proof):'pending';
    const label=busy?t('Pause','暂停'):f?t('Rerun','重新运行'):t('Play','运行');
    if(play.getAttribute('aria-label')!==label){
      play.innerHTML=svg(busy?'pause':'play')+'<span>'+label+'</span>';
      play.setAttribute('aria-label',label);
    }
    play.disabled=lock;prev.disabled=lock||(!row&&!pos);step.disabled=lock||f;
    end.disabled=lock||f||target==='end';reset.disabled=lock;
    progress.disabled=lock;progress.max=String(done?Math.max(0,nRows-1):Math.ceil(meta?.steps/2)-1||0);progress.value=String(row);
    group.disabled=failed||!meta;route.disabled=failed||!meta;jump.disabled=lock;
    full.setAttribute('aria-label',bench.classList.contains('expanded')?t('Exit full screen','退出全屏'):t('Full screen','全屏'));
    put(runstate,failed?t('Error','出错'):lock?t('Loading','加载中'):target!=null?t('Computing','计算中'):running?t('Running','运行中'):f?t('Complete','已完成'):t('Paused','已暂停'));
  }
  const speedLabel=t('Target speed','目标速度');
  function details(f,ops,op,at){
    const observed=review?ops.slice(0,at+1):ops;
    const read=id=>observed.find(op=>op.id===id);
    const station=f[84],time=2*row+op.half,final=finished(),paired=path.startsWith('a');
    const phase=!review||read(20)?f[79]:read(5)?.num??(row?frame(row-1)[79]:0);
    const steer=read(14)||read(8)||read(20)?f[89]:(row?frame(row-1)[89]:0);
    const shown=final?ticks:time;
    bench.dataset.tick=time;bench.dataset.phase=phase;bench.dataset.op=op.id;
    bench.dataset.visit=at;bench.dataset.step=String(review);
    put(measure,ms(shown));
    put(speedValue,digits(f[81]*3.6,1));put(stageText,modeNames[phase]);
    put(meter,digits(station,1)+' m');
    const fraction=clamp(station/(paired?world[19]+18:world[52202]),0,1)*100+'%';
    rail.style.left=fraction;fill.style.width=fraction;
    function pair(i,label,v){put(readout[i][0],label);put(readout[i][1],v)}
    let event='';
    action.classList.toggle('verified',final&&proof);
    if(final&&!proof){
      event=t('Trajectory mismatch · no score','轨迹不符 · 不显示评分');
      pair(0,t('End','结束'),ms(ticks));pair(1,'WASM','—');pair(2,t('Reference','对照'),ms(meta.steps));
    }else if(final&&!paired){
      const {source,judge}=meta,passed=judge.reason==='success';
      event=(passed?t('Finished','完赛'):t('Failed','未通过'))+' · '+ms(ticks);
      pair(0,t('This run','本次运行'),reason(judge.reason));
      pair(1,t('Author log','作者记录'),reason(source.reason));
      pair(2,t('Stages','阶段'),judge.passed+' / '+judge.phases);
    }else if(final&&paired){
      const j=meta.judge;
      event=t('Wheel crossing · same start','过门位置 · 相同起点');
      pair(0,t('Lit pad','亮灯目标'),digits(j.target,3)+' m');
      pair(1,t('Front wheel','前轮'),digits(j.front,3)+' m');
      pair(2,t('Rear wheel','后轮'),digits(j.rear,3)+' m');
    }else if(f[86]&&read(2)){
      event=t('Crosswind','侧向推力')+' · '+digits(f[86],1)+' N';
      pair(0,t('Roll','车身倾角'),digits(f[99]*180/Math.PI,1)+'°');
      pair(1,t('Steering','转向'),digits(steer*180/Math.PI,1)+'°');
      pair(2,t('Road offset','侧偏'),digits(f[83],3)+' m');
    }else if(f[103]&&read(4)){
      const moving=f[103]%2===0;
      const p=observed.find(o=>o.id===11||o.id===12);
      event=(moving?t('Moving gate','移动门'):f[105]?t('Light on','亮灯'):t('Light off','未亮灯'))+' · '+digits(f[100],1)+' m';
      pair(0,t('Opening','缺口'),digits(f[101],3)+' m');
      pair(1,moving?t('Projected','预计过门'):t('Target','目标'),p?digits(p.num,3)+' m':'—');
      pair(2,t('Road offset','侧偏'),digits(f[83],3)+' m');
    }else{
      if(phase===0||phase===5){
        pair(0,t('Crank','曲柄转角'),digits((f[47]*180/Math.PI%360+360)%360,1)+'°');
        pair(1,t('Hip height','髋高'),digits(f[2],2)+' m');
      }else{
        pair(0,speedLabel,read(15)?digits(f[90]*3.6,1)+' km/h':'—');
        pair(1,t('Cadence','踏频'),digits(f[80]*30/Math.PI,0)+' rpm');
      }
      pair(2,t('Steering','转向'),digits(steer*180/Math.PI,1)+'°');
      if(read(16))event=t('Right foot lift','右脚抬升')+' · '+digits(read(16).num*100,0)+'%';
      else if(read(18))event=t('Remaining','制动余量')+' · '+digits(f[116])+' m';
      else if(f[85]<1.049)event=t('Tire grip','轮胎摩擦')+' · μ '+digits(f[85],3);
      else if(Math.abs(station-world[1]-162)<=18)event=(station<world[1]+162?t('Climb','上坡'):t('Descent','下坡'))+' · '+digits(100*meta.grade,1)+'%';
      else if(station>world[16]-2&&station<world[17]+1)event=t('Riser','台阶')+' · '+digits(world[18]*1000,0)+' mm';
      else if(station>world[54]-6&&station<world[55])event=t('Narrow lane','窄道')+' · '+digits(world[56]*2)+' m';
      else if(Math.abs(f[88])>.008)event=t('Turn','转弯')+' · '+digits(f[99]*180/Math.PI,1)+'°';
    }
    if(target!=null)event=t('Simulating ','推演中 ')+digits(ticks/1e3,1)+' s';
    if(review&&!final){
      const label=({1:t('Position','里程'),2:t('Force','侧推'),3:t('Contacts','接触'),4:t('Gates','可见门数'),5:t('Phase','阶段'),6:t('Contact flags','接触位'),7:t('Hip target','髋部目标'),21:t('IK pass','逆解轮次'),22:t('L foot error','左脚误差'),23:t('R foot error','右脚误差'),24:t('L hand error','左手误差'),25:t('R hand error','右手误差'),26:t('Extra torque','附加力矩'),27:t('Peak torque','最高力矩'),28:t('After step','步进后'),29:t('Stop check','结束检查')})[op.id];
      if(label)event=label+' · '+$('.watch output').textContent;
    }
    action.hidden=!event;put(action,event);
    if(!grid.hidden){
      const outputReady=read(27);
      joints.forEach(([line,v],i)=>{
        put(v,outputReady?digits(f[50+i],1):'—');
        line.classList.toggle('peak',outputReady&&f[119]===i);
      });
    }
  }
  function draw(index,point=-1){
    if(!nRows||signal.aborted||failed)return;
    row=clamp(index|0,0,nRows-1);
    const f=frame(row),ops=readOps(f);
    review=point>=0;
    const last=ops.length-1;
    pos=review?Math.min(point,last):done&&row===nRows-1?last:Math.max(0,timing(ops,f));
    const active=ops[pos],tick=2*row+active.half;
    trace.show(f,row+1,ops,pos,review);
    scene.frame(f,active.half,tick);
    details(f,ops,active,pos);
    buttons();
  }
  function ask(until){
    if(asked===until||done||failed)return;
    asked=until;worker.postMessage({type:'run',generation:gen,until});
  }
  function freeze(){
    running=false;target=null;then=credit=0;cancelAnimationFrame(raf);raf=0;ask(0);
  }
  function inspect(i){freeze();draw(row,i);share()}
  function nudge(dir){
    freeze();
    if(dir<0&&pos===0){
      const i=Math.max(0,row-1);draw(i,frame(i)[132]-1);
    }else if(pos+dir<frame(row)[132])draw(row,pos+dir);
    else if(row+1<nRows)draw(row+1,0);
    else if(!done){target='step';ask(ticks+2);buttons()}
    share();
  }
  function loop(time){
    raf=0;
    if(!running||signal.aborted||failed)return;
    if(document.hidden){then=0;return}
    if(then)credit+=Math.min(200,time-then)*Number(speed.value)/2;
    then=time;
    const count=Math.min(nRows-row-1,Math.floor(credit));
    if(count>0){credit-=count;draw(row+count)}
    if(credit>120)credit=120;
    if(finished()){freeze();buttons();return}
    if(ticks-row*2<1600)ask((row+1600)*2);
    raf=requestAnimationFrame(loop);
  }
  function run(){
    if(!nRows)return;
    if(finished()){open(path,0,true);return}
    running=true;target=null;then=credit=0;share();buttons();
    ask(row*2+3000);
    cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
  }
  // Each jump is evaluated on newly computed state, never a recorded timestamp.
  function find(key,from,until){
    if(typeof key==='number')return key<until?key:-1;
    if(key==='end')return -1;
    if(key==='step')return row+1;
    const q=world,rule=({
      mount:f=>f[79]>0,turn:f=>f[84]>=q[0]-3,push:f=>f[86]!==0,
      light:f=>f[105]!==0,gate:f=>f[84]>=q[19]-3,moving:f=>f[84]>=q[24]-9,
      slope:f=>f[84]>=q[1]+143,stepUp:f=>f[84]>=q[16]-2,
      narrow:f=>f[84]>=q[54]-3,trick:f=>f[79]===2&&f[94]>.8,
      brake:f=>f[79]===4,stand:f=>f[79]===5
    })[key];
    for(let i=from;i<until;i++)if(rule(frame(i)))return i;
    return -1;
  }
  function fast(from=0){
    let i=find(target,from,nRows);
    if(i<0&&!done){
      ask(typeof target==='number'?2*(target+1):225000);
      if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(target!=null)draw(nRows-1)});
      return;
    }
    const isStep=target==='step',resume=pressed;
    cancelAnimationFrame(raf);raf=0;target=null;pressed=null;ask(0);
    draw(i<0?nRows-1:i,isStep||i===0&&!resume?0:-1);
    if(resume&&i>=0&&!finished())run();else share();
  }
  function jumpTo(key,playOn){
    freeze();target=key;pressed=playOn;
    if(nRows)fast();
    buttons();
  }
  const landmarks=[['mount',t('Pedal','起步蹬踏')],['turn',t('First bend','第一弯')],['push',t('Side push','侧向受推')],
    ['light',t('Light on','信号亮起')],['gate',t('Lit gate','信号门')],['moving',t('Moving gate','移动门')],
    ['slope',t('Uphill','上坡')],['stepUp',t('Stone step','石阶')],['narrow',t('Narrow lane','窄道')],
    ['trick',t('One foot','单脚')],['brake',t('Braking','制动')],['stand',t('Dismount','下车')]];
  function open(key,at=0,start=withMotion){
    freeze();gen++;row=pos=nRows=ticks=asked=0;blocks=[];done=proof=false;world=null;
    path=key;meta=catalog.courses[key];
    const set=key[0],paired=set==='a';
    group.value=set;route.replaceChildren();
    for(const id of Object.keys(catalog.courses).filter(k=>k.startsWith(set)).sort()){
      const d=catalog.courses[id],label=paired?id==='a00'?t('A · Original','A · 原始'):t('B · Flipped','B · 反转'):'#'+Number(id.slice(1))+' · '+digits(d.grade*100,1)+'%';
      const o=new Option(label,id);o.title='Seed '+d.seed;route.add(o);
    }
    route.value=key;route.title='Seed '+meta.seed;
    jump.replaceChildren();jump.add(new Option(t('Jump to','跳转动作'),''));
    for(const [k,label] of landmarks.slice(0,paired?5:landmarks.length))jump.add(new Option(label,k));
    target=at;pressed=start;
    status.hidden=false;status.textContent=t('Preparing the course…','正在准备赛道…');
    buttons();share();
    worker.postMessage({type:'open',id:path,generation:gen,hashes:{base:catalog.base,raw:meta.raw,engine:catalog.engine}});
  }
  function accept({data:m}){
    if(m.generation!==gen||failed||signal.aborted)return;
    if(m.type==='error'){fail(m.message);return}
    if(m.type==='open'){
      world=new Float64Array(m.setup.buffer);
      scene.open(m,world,meta.grade);
      const goal=path[0]==='a'?world[19]+18:world[52202];
      for(const marker of road.querySelectorAll('b'))marker.remove();
      for(const [k,s] of [['bend',world[0]],['light',world[19]],['moving',world[24]],['light',world[29]],['moving',world[34]],['light',world[39]],['hill',world[1]+162],['bend',world[2]],['cross',world[54]]]){
        if(s<goal){
          const m=tag(road,'b','gt-'+k);m.style.left=(100*s/goal)+'%';
          m.title=digits(s,1)+' m';
        }
      }
      return;
    }
    if(m.type!=='block')return;
    const from=nRows;
    if(nRows%chunk||m.block.length%width)throw Error('Ride · chunk order');
    blocks.push(m.block);nRows+=m.block.length/width;ticks=m.end;
    if(m.state){done=true;proof=m.end===meta.steps&&m.digest===meta.proof}
    if(!from)status.hidden=true;
    if(target!=null)fast(from);
    else if(!from)draw(0);
    else if(done&&row===nRows-1)draw(row);
  }
  function center(){
    if(!scene)return;
    scene.camera(camera.value);
    if(nRows)draw(row,review?pos:-1);
    share();
  }
  function pause(){
    freeze();
    if(nRows)draw(row,review?pos:-1);
    share();buttons();
  }
  group.onchange=()=>{
    const pair=group.value==='a';
    camera.value=pair?'chase':'follow';scene.camera(camera.value);
    open(pair?'a00':group.value+'11',pair?'light':0);
  };
  route.onchange=()=>{
    const compare=path.startsWith('a')&&route.value.startsWith('a');
    open(route.value,compare?row:0,compare?running:withMotion);
  };
  camera.onchange=aim.onclick=center;
  jump.onchange=()=>{
    const key=jump.value;jump.value='';
    if(key)jumpTo(key,running);
  };
  motors.onclick=()=>{
    grid.hidden=!grid.hidden;motors.setAttribute('aria-expanded',String(!grid.hidden));
    draw(row,review?pos:-1);
  };
  progress.oninput=()=>jumpTo(Number(progress.value),false);
  end.onclick=()=>jumpTo('end',false);
  step.onclick=()=>nudge(1);prev.onclick=()=>nudge(-1);
  reset.onclick=()=>open(path,0,false);
  play.onclick=()=>running||target!=null?pause():run();
  full.onclick=()=>{
    document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
    buttons();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented){
      if(!grid.hidden)motors.click();
      else if(bench.classList.contains('expanded'))full.click();
    }
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&running&&!raf)raf=requestAnimationFrame(loop);
  },{signal});
  signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);worker?.terminate();document.body.classList.remove('big-lab')},{once:true});
  try{
    buttons();
    status.textContent=t('Loading the bike and rider…','正在载入自行车和骑手…');
    const [index,code,rider]=await Promise.all([resource('courses.json',signal),resource('code.json',signal),loadRider(signal)]);
    if(signal.aborted)return;
    catalog=index;catalog.engine=code.engine;
    scene=stage(host,rider,signal);scene.camera(camera.value);trace=program(context,code,inspect);
    for(const name of rider.data.joints){
      const item=tag(grid,'div');item.title=name;
      const short=name.replace(/^left_/,'L ').replace(/^right_/,'R ').replace(/_joint$/,'').replaceAll('_',' ');
      tag(item,'span','',short);
      joints.push([item,tag(item,'output','','—')]);
    }
    tag(grid,'small','',t('Torque · N·m','电机力矩 · N·m'));
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=m=>{try{accept(m)}catch(err){fail(err)}};
    worker.onerror=e=>fail(e.message||'WASM');
    const key=params.get('trail'),id=Object.hasOwn(index.courses,key)?key:'t11';
    const at=params.has('trailAt')?clamp(Math.floor(Number(params.get('trailAt'))/2)||0,0,112499):id[0]==='a'?'light':0;
    open(id,at,!params.has('trailAt')&&withMotion);
    if(['raw','guide'].includes(params.get('view')))panel.querySelector('[data-version="'+params.get('view')+'"]').click();
  }catch(err){fail(err)}
}
