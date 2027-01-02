import {mountFrame,tag} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {project,sensor} from './sensor.js';
import {program,repo} from './program.js';
import {branches,fixed,paused,placeOf,stopAt} from './steps.js';

const revisions=[39,45,50,57,61,62];
const numbers=(key,params,def=0)=>/^\d{1,7}$/.test(params.get(key))?+params.get(key):def;
const clamp=(i,n)=>Math.max(0,Math.min(n-1,i));
const parse=bytes=>JSON.parse(new TextDecoder().decode(bytes));
export function mount(context){
  const {tr:t,signal,panel,svg}=context;
  const $=sel=>panel.querySelector(sel),params=new URLSearchParams(location.search);
  const picker=(id,label,items)=>'<select class="ms-'+id+'" aria-label="'+label+'">'+
    items.map(([k,en,zh])=>'<option value="'+k+'">'+t(en,zh)+'</option>').join('')+'</select>';
  const top='<strong class="ms-title">Muse Rover</strong>'+
    picker('rev',t('Policy revision','策略版本'),revisions.map(n=>[n,'v'+n,'v'+n]))+
    picker('task',t('Start','开局'),[['standing','Person stops','行人停留'],['crossing','Crossing','行人穿行'],
      ['uniform','Any heading','任意朝向'],['perturb75','±75°','±75°'],['loop','Four stops','四站循环']])+
    '<label class="ms-seed">'+t('Seed','种子')+' <input aria-label="'+t('Seed','种子')+'" type="number" min="0" max="9999999" step="1" value="9"></label>';
  const html=`<div class="ms-world"><canvas class="ms-room"></canvas><span class="ms-target"></span>
    <output class="ms-clock"></output>
    ${picker('view',t('Camera','视角'),[['room','Room','房间'],['plan','Overhead','俯视'],['follow','Follow','跟随']])}
    <button class="ms-belief" aria-pressed="true">${t('Estimate','估计位置')}</button>
    <output class="ms-act"></output></div>
    <div class="ms-strip">
      <canvas class="ms-eye" title="${t('Select a sensor column','点选任意传感器列')}"></canvas>
      <div class="ms-rows">
        <button class="ms-col"></button>
        <div>${t('Observed','观测值')} <output></output></div>
        <div>${t('Expected','预测值')} <output></output></div>
      </div>
      <div class="ms-more">
        ${picker('test',t('Perturbation','扰动'),[['nominal','Nominal','默认条件'],['offset','Row +0.05','底边 +0.05'],
          ['mask','False free 20%','误判无障碍 20%'],['drop','Drop 20%','缺失 20%'],['noise','Noise ×3','噪声 ×3'],['imu','IMU bias ×5','惯导偏差 ×5'],
          ['steer','Steer +8','转向 +8'],['other','Steer −8','转向 −8'],['speed','Speed ×0.8','速度 ×0.8'],['combined','Combined','多重扰动']])}
        <output class="ms-motion"></output><button class="ms-next"></button>
      </div>
    </div>`;
  mountFrame(context,{id:'muse-rover',top,html,link:repo,style:new URL('./style.css',import.meta.url)});
  const world=studio(panel,signal),eye=sensor($('.ms-eye'),i=>{column=i;paint()});
  const viewer=program(context,i=>{pause();visit(at,i)},pause);
  const controls=['rev','task','test','seed input'].map(k=>$('.ms-'+k));
  const [rev,task,test,seed]=controls;
  const fields=['museRev','museTask','museTest','museSeed'];
  const play=$('.toggle'),step=$('.step'),prev=$('.rv-prev'),reset=$('.reset'),finish=$('.rv-end'),seek=$('.rv-seek');
  prev.setAttribute('aria-label',prev.title);
  seek.setAttribute('aria-label',t('Simulation tick','仿真步'));
  const wait=$('.rv-wait'),more=$('.ms-next'),belief=$('.ms-belief'),cam=$('.ms-view');
  const ans=[...panel.querySelectorAll('.ms-rows output')];
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let frames=[],log=[],at=0,op=0,run=0,playing=false,clock=0,column=30,started=0,first=true,marks=[],files;
  controls.forEach((c,i)=>{
    c.value=params.get(fields[i])||'';
    if(!c.value||!c.checkValidity())c.value=[62,'standing','nominal',9][i];
    c.onchange=()=>{if(seed.value===''||!seed.checkValidity())seed.value='9';start()};
  });
  const end=()=>frames.length&&at===log.length-1&&op===log[at].Ops.length-1;
  const last=i=>log[i].Ops.length-1;
  function url(){
    const u=new URL(location.href);
    controls.forEach((c,i)=>u.searchParams.set(fields[i],c.value));
    u.searchParams.delete('museLine');
    u.searchParams.delete('museTick');
    if(!playing&&frames.length){
      u.searchParams.set('museTick',at);
      u.searchParams.set('museLine',placeOf(log[at].Ops[op][0]));
    }
    history.replaceState(history.state,'',u);
  }
  function buttons(){
    const active=frames.length>0;
    play.disabled=reset.disabled=!active;
    finish.disabled=step.disabled=!active||!!end();prev.disabled=!active||!(op||at);
    seek.disabled=!active;
    const name=playing?t('Pause','暂停'):end()?t('Replay','重播'):t('Play','播放');
    if(play.dataset.name!==name){
      play.dataset.name=name;
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+name+'</span>';
      play.setAttribute('aria-label',name);
    }
    $('.runstate').textContent=!active?t('Preparing','准备中'):playing?t('Playing','播放中'):end()?t('Complete','已结束'):t('Paused','暂停');
  }
  function pause(){playing=false;clearTimeout(clock);buttons()}
  function paint(){
    if(!frames.length)return;
    const {leg,idx,no,plan}=frames[at],f=leg.Frames[idx],pkt=log[at];
    const seen=pkt.Ops.slice(0,op+1),find=(...ns)=>seen.findLast(([n])=>ns.includes(n));
    const moved=!!find(-305,-320),walked=idx+Number(moved),[x,y]=leg.Traj[walked];
    const drive=find(-278,-280),action=find(...branches),hit=!!find(-334,-341);
    const requested=find(1488,1583,1810),command=drive||requested;
    const trailPath=find(1373,1404)?null:find(1335,1631,1645)?pkt.Plan:plan;
    const pred=find(863)?pkt.Pred:null;
    const q={x,y,phi:leg.Headings[walked],goal:leg.Goal,frame:{...f,steer_pwm:drive?.[1]??150},
      leg,walked,est:find(962),points:find(954)?pkt.Cloud:null,trailPath,pred,column,
      lens:belief.getAttribute('aria-pressed')==='true',hit,label:$('.ms-target'),
      fan:true,range:a=>project(f,a).dist};
    q.label.textContent=t('Goal','目标')+(task.value==='loop'?' '+no+'/4':'');
    world.paint(q);eye(q);
    const complete=walked===leg.Frames.length&&op===last(at);
    $('.ms-clock').textContent=(task.value==='loop'?no+'/4 · ':'')+fixed(walked/10)+' s';
    $('.ms-act').textContent=complete?({success:t('Arrived','已到达'),collision:t('Collision','碰撞'),timeout:t('Time limit','超时')}[leg.Outcome]||leg.Outcome)+' · '+fixed(leg.EndDistCm)+' cm':
      stopAt(t,hit?seen.at(-1)[0]:action?.[0]);
    $('.ms-col').textContent=t('Column ','第 ')+(column+1)+' / 61';
    [f.columns_base_row[column],pred?.[column]].forEach((v,j)=>ans[j].textContent=v>=0?fixed(v,3):'—');
    $('.ms-motion').textContent=command?fixed(command[2])+' cm/s · '+fixed(command[1],0)+' PWM':'—';
    const next=marks.find(m=>m.i>at);
    more.hidden=!next;
    if(next){more.textContent=next.title+' ↦';more.onclick=()=>inspect(next.i,next.j)}
    seek.value=at;
    $('.rv-count').textContent=(at+1)+' / '+log.length;
    viewer.paint(pkt,op,at+1);
    buttons();
  }
  function visit(i,j=last(i)){at=i;op=j;paint();if(!playing)url()}
  function inspect(i,j){pause();viewer.back();visit(i,j)}
  function advance(){
    if(!playing)return;
    if(end()){pause();url();return}
    const delay=100/Number($('.speed select').value);
    started+=delay;
    if(started<performance.now()-180)started=performance.now();
    clock=setTimeout(()=>{visit(op<last(at)?at:at+1);advance()},Math.max(0,started-performance.now()));
  }
  function resume(){
    viewer.back();playing=true;started=performance.now();
    if(end())visit(0);else buttons();
    url();advance();
  }
  play.onclick=()=>{if(!playing)resume();else{pause();url()}};
  prev.onclick=()=>op?inspect(at,op-1):inspect(at-1);
  step.onclick=()=>op<last(at)?inspect(at,op+1):inspect(at+1,0);
  finish.onclick=()=>inspect(log.length-1);
  reset.onclick=()=>inspect(0,0);
  seek.oninput=()=>inspect(+seek.value);
  cam.onchange=()=>world.cameraMode(cam.value);
  belief.onclick=()=>{belief.setAttribute('aria-pressed',belief.getAttribute('aria-pressed')!=='true');paint()};
  $('.ms-col').onclick=()=>{column=30;paint()};
  const big=$('.enlarge'),bench=$('.bench');
  big.setAttribute('aria-label',t('Fullscreen','全屏'));
  big.onclick=()=>document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bench.classList.contains('expanded'))big.click()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(clock);worker.terminate();document.body.classList.remove('big-lab')});
  function start(){
    seek.value=seek.max=0;$('.rv-count').textContent='—';
    frames=[];log=[];marks=[];pause();viewer.clear();more.hidden=true;
    for(const c of controls)c.disabled=true;
    wait.hidden=false;wait.textContent=t('Preparing Go…','正在准备 Go…');
    $('.program-size').textContent='Go · v'+rev.value;
    $('.blurb').textContent=t('Muse Rover · Step through a local Go run. Click a column to compare the observed edge with a particle’s prediction.','Muse Rover · 回看本机执行的 Go 程序。点选视野中的一列，对比障碍物底边观测和粒子的预测。');
    if(!first)url();
    worker.postMessage({query:{Revision:+rev.value,Seed:+seed.value,Heading:task.value,Degrade:test.value},id:++run,files});
  }
  function fail(msg){
    files=undefined;
    pause();wait.hidden=false;wait.textContent=t('Could not run this version.','当前版本运行失败。');
    tag(wait,'small','',msg);
    tag(wait,'button','',t('Retry','重试')).onclick=start;
    tag(wait,'span','',t('Or select the five pinned Go files from the project.','也可选择项目中指定版本的五个 Go 文件。'));
    const input=tag(wait,'input');input.type='file';input.multiple=true;input.accept='.go';
    input.onchange=()=>{files=Array.from(input.files);start()};
  }
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data:d})=>{
    if(d.id!==run||signal.aborted)return;
    if(d.type==='error')return fail(d.message);
    if(d.type==='files')return viewer.setup(d);
    if(d.type==='load'){
      wait.textContent=({source:t('Checking source','校验源码')+' · '+d.n+'/5',tool:t('Go toolchain','Go 工具链')+' · '+fixed(d.n/1048576)+' MiB',
        run:t('Simulating the route…','正在仿真行驶…'),cached:t('Checking local build…','正在校验本机构建…')})[d.key]||t('Compiling Go','编译 Go')+' · '+d.key;
      return;
    }
    if(d.type!=='result')return;
    const legs=parse(d.raw);log=parse(d.log);
    for(const [n,leg] of legs.entries()){
      let plan=null,yielding=false;
      for(let idx=0;idx<leg.Frames.length;idx++){
        const i=frames.length,packet=log[i];
        frames.push({leg,idx,no:n+1,plan});
        const add=(j,title)=>{if(j>=0)marks.push({i,j,title})};
        const ops=packet.Ops.map(r=>r[0]);
        const holding=ops.some(paused);
        if(holding!==yielding){
          add(holding?ops.findIndex(paused):ops.indexOf(-280),holding?t('Yield','让行'):t('Resume','恢复行驶'));
          yielding=holding;
        }else if(packet.Plan?.length)add(ops.findIndex(k=>[1335,1631,1645].includes(k)),t('Plan','规划'));
        if(packet.Plan)plan=packet.Plan;
        if(ops.some(k=>[1373,1404].includes(k)))plan=null;
      }
    }
    if(!frames.length||frames.length!==log.length){frames=[];fail('Unexpected Go frame count');return}
    for(const c of controls)c.disabled=false;
    wait.hidden=true;seek.max=log.length-1;
    const tick=first?clamp(numbers('museTick',params),log.length):0;
    const j=first?log[tick].Ops.findIndex(([n])=>placeOf(n)===numbers('museLine',params)):-1;
    visit(tick,j<0?last(tick):j);
    if(!(first&&params.has('museTick'))&&!matchMedia('(prefers-reduced-motion: reduce)').matches)resume();
    first=false;
  };
  start();
}
