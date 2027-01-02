import {mountFrame} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {program,repo} from './program.js';

const fixed=(x,n=4)=>x.toFixed(n);
const rad=x=>fixed(x)+' rad';
const vector=(a,i)=>Array.from(a.subarray(i,i+3),x=>fixed(x,2)).join('  ');
const num=(p,key,d)=>/^\d{1,6}$/.test(p.get(key))?+p.get(key):d;
export function mount(context){
  const {panel,signal,svg,tr:t}=context,$=s=>panel.querySelector(s);
  const params=new URLSearchParams(location.search);
  const top=`<strong class="wbc-title">G1 · WBC</strong>
    <select class="wbc-clip" disabled aria-label="${t('Recording interval','记录区间')}"></select>`;
  const html=`<div class="wbc-world">
    <canvas></canvas><output class="wbc-time"></output>
    <div class="wbc-actions"><button aria-pressed="true" class="wbc-ghost">${t('Target','目标姿态')}</button>
    <button class="wbc-home" aria-label="${t('Reset camera','重置视角')}">${svg('reset')}</button></div>
    <output class="wbc-mode"></output><output class="wbc-dx"></output></div>
    <div class="wbc-strip">
      <select class="wbc-axis" aria-label="${t('Inspect joint','查看关节')}"></select>
      <div>${t('Encoder','实测角度')}<output class="wbc-q"></output></div>
      <div>${t('Target','目标角度')}<output class="wbc-goal"></output></div>
      <div>${t('Writes','写入次数')}<output class="wbc-writes"></output></div>
    </div>`;
  mountFrame(context,{id:'g1-wbc',top,html,link:repo,style:new URL('./style.css',import.meta.url)});
  const world=studio($('.wbc-world canvas'),signal);
  const viewer=program(context,i=>{pause();visit(tick,i);url()},pause);
  const clip=$('.wbc-clip'),joint=$('.wbc-axis'),ghost=$('.wbc-ghost'),wait=$('.rv-wait');
  const seek=$('.rv-seek'),end=$('.rv-end'),play=$('.toggle'),step=$('.step'),prev=$('.rv-prev'),reset=$('.reset');
  const bench=$('.bench'),big=$('.enlarge'),speed=$('.speed select');
  speed.add(new Option(t('By line','逐行慢放'),'line'),0);
  speed.value='1';
  speed.onchange=()=>{remainder=0;then=performance.now()};
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const intervals=[];
  let data,tick=0,op=0,lo=0,hi=0,playing=false,frame=0,then=0,remainder=0;
  const legs=[t('Hip pitch','髋俯仰'),t('Hip roll','髋侧倾'),t('Hip yaw','髋偏航'),t('Knee','膝'),t('Ankle pitch','踝俯仰'),t('Ankle roll','踝侧倾')];
  const names=[...legs.map(n=>t('L ','左')+n),...legs.map(n=>t('R ','右')+n),t('Waist yaw','腰偏航'),t('Waist roll','腰侧倾'),t('Waist pitch','腰俯仰')];
  names.forEach((n,i)=>joint.add(new Option(n,i)));
  joint.selectedIndex=Math.min(14,num(params,'wbcAxis',3));
  const last=i=>data.paths[i*24]-1;
  const line=()=>data.paths[tick*24+op+1];
  const done=()=>data&&tick===hi&&op===last(tick);
  function url(){
    if(!data||signal.aborted)return;
    const u=new URL(location.href);
    u.searchParams.set('wbcClip',clip.value);
    u.searchParams.set('wbcAxis',joint.value);
    if(playing){u.searchParams.delete('wbcTick');u.searchParams.delete('wbcLine')}
    else{u.searchParams.set('wbcTick',tick);u.searchParams.set('wbcLine',line())}
    history.replaceState(history.state,'',u);
  }
  function controls(){
    play.disabled=joint.disabled=reset.disabled=seek.disabled=clip.disabled=!data;
    prev.disabled=!data||(!op&&tick===lo);
    end.disabled=step.disabled=!data||done();
    const name=playing?t('Pause','暂停'):done()?t('Replay','重播'):t('Play','播放');
    if(play.dataset.name!==name){
      play.dataset.name=name;play.setAttribute('aria-label',name);
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+name+'</span>';
    }
    $('.runstate').textContent=!data?t('Preparing','准备中'):playing?t('Playing','播放中'):done()?t('Complete','已结束'):t('Paused','暂停');
  }
  function pause(){
    playing=false;cancelAnimationFrame(frame);controls();url();
  }
  function visit(index,at=last(index)){
    const {rows,out,state,paths,counts}=data;
    tick=index;op=at;
    const j=+joint.value,r=rows.subarray(tick*93,tick*93+93),y=out.subarray(tick*81,tick*81+81);
    const z=state.subarray(tick*96,tick*96+96),numbers=paths.subarray(24*tick+1,24*tick+2+last(tick));
    const on=x=>x?t('Yes','是'):t('No','否');
    const mode=y[73]?t('Grounded','已着地'):y[74]?t('Probing','探测支撑'):t('Holding','保持姿态');
    const values={
      233:'vₓ vᵧ ω  '+vector(r,65),234:rad(z[j]),258:'L '+fixed(z[90],3)+'  R '+fixed(z[91],3)+' m',
      259:fixed(y[69],3)+' m',263:mode+' · '+fixed(100*y[72],1)+'%',275:on(!y[73]),344:vector(y,59),
      359:fixed(z[92]),399:t('5 copies','5 份初值'),402:t('5 frames','5 帧'),
      413:fixed(z[15+j]),418:fixed(z[15+j]),419:fixed(z[15+j]),422:fixed(z[30+j]),
      425:fixed(y[44+j]),426:rad(z[45+j]),439:rad(z[60+j]),445:rad(z[75+j]),
      452:rad(y[j]),469:t('Rescue ','救步 ')+on(y[71])
    };
    viewer.paint({Ops:Array.from(numbers,n=>[n,values[n]])},op,tick+1);
    const ready=line()>=445,trail=[];
    for(let i=Math.max(lo,tick-600);i<tick;i+=4)trail.push(rows.subarray(i*93+90,i*93+92));
    const xy=r.subarray(90,92);
    trail.push(xy);
    world.paint({q:r.subarray(0,29),imu:r.subarray(86,90),xy,target:y.subarray(0,15),axis:j,trail,
      showTarget:ready&&ghost.getAttribute('aria-pressed')==='true'});
    $('.wbc-q').textContent=rad(r[j]);
    $('.wbc-goal').textContent=ready?rad(y[j]):'—';
    $('.wbc-writes').textContent=line()===469?counts[tick]:'—';
    $('.wbc-time').textContent=fixed(r[92],2)+' s';
    const assisted=r[92]>=359&&r[92]<=366;
    $('.wbc-mode').textContent=assisted?t('Tether intervention','保护绳介入'):line()===469&&y[71]?t('Rescue step','救步'):line()>=263?mode:t('Read sensors','读取传感器');
    $('.wbc-mode').classList.toggle('warning',assisted);
    const e=data.episodes[+clip.value-1];
    $('.wbc-dx').textContent=e?(r[67]?'ω '+fixed(r[67],2)+' rad/s':r[66]?'vᵧ '+fixed(r[66],2)+' m/s':'vₓ '+fixed(r[65],2)+' m/s'):t('Tethered G1','带保护绳的 G1');
    seek.value=tick;
    $('.rv-count').textContent=(tick-lo+1)+' / '+(hi-lo+1);
    bench.dataset.tick=tick;bench.dataset.line=line();
    controls();
  }
  function inspect(i,j){
    pause();viewer.back();visit(i,j);url();
  }
  function animate(now){
    if(!playing||signal.aborted)return;
    const slow=speed.value==='line',period=slow?360:20;
    remainder+=Math.min(120,now-then)*(slow?1:Number(speed.value));
    then=now;
    const advance=Math.floor(remainder/period);
    if(advance){
      remainder-=period*advance;
      if(slow){
        if(op<last(tick))visit(tick,op+1);
        else if(tick<hi)visit(tick+1,0);
      }else visit(Math.min(hi,tick+advance));
    }
    if(done())pause();
    else frame=requestAnimationFrame(animate);
  }
  function resume(){
    viewer.back();
    if(done())visit(lo,speed.value==='line'?0:last(lo));
    if(speed.value!=='line'&&op!==last(tick))visit(tick);
    playing=true;then=performance.now();remainder=0;
    controls();url();frame=requestAnimationFrame(animate);
  }
  function choose(id,start,n,auto){
    clip.value=id;
    [lo,hi]=intervals[id];
    seek.min=lo;seek.max=hi;
    const i=start!=null&&start>=lo&&start<=hi?start:lo;
    const j=data.paths.subarray(24*i+1,24*i+2+last(i)).indexOf(n);
    inspect(i,j<0?last(i):j);
    if(auto)resume();
  }
  clip.onchange=()=>choose(+clip.value,null,null,playing||!reduced);
  joint.onchange=()=>{viewer.back();visit(tick,op);url()};
  ghost.onclick=()=>{
    ghost.setAttribute('aria-pressed',String(ghost.getAttribute('aria-pressed')!=='true'));
    if(data)visit(tick,op);
  };
  $('.wbc-home').onclick=()=>world.reset();
  seek.setAttribute('aria-label',t('Controller tick','控制周期'));
  seek.oninput=()=>inspect(+seek.value);
  play.onclick=()=>playing?pause():resume();
  prev.setAttribute('aria-label',prev.title);
  prev.onclick=()=>op?inspect(tick,op-1):inspect(tick-1);
  step.onclick=()=>op<last(tick)?inspect(tick,op+1):inspect(tick+1,0);
  reset.onclick=()=>inspect(lo,0);
  end.onclick=()=>inspect(hi);
  big.setAttribute('aria-label',t('Fullscreen','全屏'));
  big.onclick=()=>document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bench.classList.contains('expanded'))big.click()},{signal});
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  $('.program-size').textContent='C++ · 50 Hz';
  $('.blurb').textContent=t('Recorded G1 motion with a safety tether. The browser recomputes leg and waist targets from the sensor log.',
    '带保护绳的 G1 真机动作记录。浏览器根据传感器日志重算腿部和腰部目标角。');
  viewer.clear();controls();
  wait.textContent=t('Loading controller and hardware inputs…','正在加载控制器与实机输入…');
  const result=new Promise((resolve,reject)=>{
    worker.onerror=e=>reject(Error(e.message));
    worker.onmessage=({data:d})=>{
      if(d.error)reject(Error(d.error));
      else if('progress' in d)wait.textContent=d.progress===22217?t('Checking recorded writes…','正在核对写入记录…'):
        t('Computing targets · ','正在重算目标角 · ')+d.progress+' / 22,217';
      else resolve(d);
    };
  });
  Promise.all([result,world.ready]).then(([d])=>{
    if(signal.aborted)return;
    worker.terminate();
    const {stats,episodes}=d;
    viewer.setup({files:{'native/src/controller.cpp':d.cpp},sha:d.sha});
    function add(name,a,b){
      clip.add(new Option(name,intervals.length));
      intervals.push([a,b-1]);
    }
    add(t('Full session','完整记录')+' · 444 s',0,stats.ticks);
    for(const [i,e] of episodes.entries()){
      const [x,y,w]=e.command;
      const move=w?(w>0?t('Turn left','左转'):t('Turn right','右转')):y?(y>0?t('Left','左移'):t('Right','右移')):x>0?t('Forward','前进'):t('Back','后退');
      const delta=w?fixed(e.delta_yaw_rad*180/Math.PI,1)+'°':fixed(100*(y?e.local_y_m:e.local_x_m),1)+' cm';
      add('#'+(i+1)+' · '+move+' · '+delta,e.begin_tick,e.end_tick_exclusive);
    }
    add(t('Disturbance 1','受扰 1')+' · 327 s',326*50,334*50);
    add(t('Tether assist','保护绳介入')+' · 359 s',358*50,367*50);
    bench.dataset.stats=JSON.stringify(stats);
    const error=Math.max(stats.policyError,stats.writeError);
    $('.blurb').textContent+=t(' Checked 22,217 ticks and 222,127 writes. Peak error ',' 已核对 22,217 个周期与 222,127 次写入，最大误差 ')+error+' rad.';
    data=d;wait.hidden=true;
    const i=num(params,'wbcTick',-1);
    let id=num(params,'wbcClip',i<0?22:0);
    if(!intervals[id]||i>=0&&(i<intervals[id][0]||i>intervals[id][1]))id=0;
    choose(id,i,num(params,'wbcLine',0),i<0&&!reduced);
    bench.dataset.ready='true';
  }).catch(e=>{
    worker.terminate();
    if(signal.aborted)return;
    wait.hidden=false;
    wait.textContent=t('Unable to load the hardware replay.','真机记录加载失败。');
    const small=document.createElement('small');small.textContent=String(e);wait.append(small);
    const retry=document.createElement('button');retry.textContent=t('Retry','重试');retry.onclick=()=>location.reload();wait.append(retry);
  });
}
