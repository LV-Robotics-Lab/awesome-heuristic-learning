import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {resources,root} from './source.js';
import {simulation,duration,rate,names} from './sim.js';
import {studio} from './scene.js';
import {editor} from './editor.js';

const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
function spec(t,top){
  const html=`<div class="ci-world">
    <div class="ci-pick">
      <button class="ci-prev" aria-label="${t('Previous shape','上一个物体')}">‹</button>
      <select aria-label="${t('Object','物体')}"></select>
      <button class="ci-next" aria-label="${t('Next shape','下一个物体')}">›</button>
    </div>
    <button class="ci-auto" aria-pressed="true" title="${t('Cycle through all shapes','自动轮换十二个物体')}">${t('Cycle','轮换')} ↻</button>
    <button class="ci-home" title="${t('Reset camera','重置视角')}" aria-label="${t('Reset camera','重置视角')}">◎</button>
    <output class="ci-time"></output>
    <button class="ci-push">${t('Push wrist','轻推手腕')} ↗</button>
  </div>
  <div class="ci-read">
    <label>${t('Target','目标角速度')}<output>3.80 <small>rad/s</small></output></label>
    <label>${t('Spin · Y','自旋 · Y')}<output><span class="ci-omega"></span> <small>rad/s</small></output></label>
    <label>${t('Drive 1','驱动 1')}<output class="ci-drive-a"></output></label>
    <label>${t('Drive 2','驱动 2')}<output class="ci-drive-b"></output></label>
  </div>`;
  return {id:'rc-inhand',style:new URL('./style.css',import.meta.url),top,html,link:root+'policy.js'};
}
export function mount(args){
  const {panel,signal,tr:t,svg,restore}=args;
  mountFrame(args,spec(t,args.handHead));
  const $=s=>panel.querySelector(s);
  const bench=$('.bench'),run=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select');
  const prev=$('.rv-prev'),finish=$('.rv-end'),seek=$('.rv-seek'),expand=$('.enlarge'),wait=$('.rv-wait');
  const select=$('.ci-pick select'),left=$('.ci-prev'),right=$('.ci-next'),push=$('.ci-push'),home=$('.ci-home');
  const auto=$('.ci-auto');
  const time=$('.ci-time'),spin=$('.ci-omega'),driveA=$('.ci-drive-a'),driveB=$('.ci-drive-b');
  const controls=[run,step,reset,prev,finish,seek,select,left,right,push,home,auto,speed];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const param=new URLSearchParams(location.search);
  let world,view,code,loaded=false,failed=false,playing=false,timer=0,clock=0,carry=0;
  let cursor=-1,frame,index=0,ids;
  let cycle=!param.has('cardItem')&&!reduced;
  function cycling(active){
    cycle=active;
    auto.setAttribute('aria-pressed',String(active));
  }
  cycling(cycle);
  const ended=()=>frame?.tick===duration&&(cursor<0||cursor===frame.events.length-1);
  function sync(){
    const done=loaded&&ended();
    const action=playing?t('Pause','暂停'):done?t('Rerun','重跑'):t('Run','运行');
    if(run.getAttribute('aria-label')!==action){
      run.innerHTML=svg(playing?'pause':'play')+'<span>'+action+'</span>';
      run.setAttribute('aria-label',action);
    }
    for(const el of controls)el.disabled=!loaded;
    bench.classList.toggle('playing',playing);
    bench.dataset.ready=String(loaded);
    bench.dataset.done=String(done);
    step.disabled=finish.disabled=!loaded||done;
    push.disabled=!loaded||frame.tick>=duration;
    prev.disabled=!loaded||(!frame.tick&&cursor===0);
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    text($('.runstate'),failed?t('Error','出错'):!loaded?t('Loading','加载中'):done?t('Complete','已结束'):
      playing?t('Running','运行中'):frame.tick?t('Paused','暂停'):t('Ready','就绪'));
  }
  function pause(){
    playing=false;cancelAnimationFrame(timer);sync();
  }
  function error(e){
    if(signal.aborted)return;
    loaded=false;failed=true;pause();
    wait.hidden=false;
    text(wait,t('Could not start CARD InHand.','无法启动 CARD InHand。'));
    tag(wait,'small','',e.message||String(e));
    tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function paint(){
    const op=frame.events.at(cursor)?.op;
    const applied=cursor<0||op==='advance'||op==='issue';
    const state=cursor<0||op==='advance'?frame.after:frame.before;
    const ctrl=applied?frame.after.ctrl:frame.before.ctrl;
    const pulse=frame.events[0].op==='pulse'?frame.events[0].args[0]:0;
    bench.dataset.tick=String(frame.tick);
    bench.dataset.pushed=String(pulse);
    bench.dataset.item=ids[index];
    text(time,state.time.toFixed(3)+' s');
    text(spin,state.omega.toFixed(2));
    text(driveA,ctrl[5].toFixed(2));
    text(driveB,ctrl[9].toFixed(2));
    text(push,pulse?t('Pulse ','受力 ')+pulse+'/140':t('Push wrist','轻推手腕')+' ↗');
    text($('.rv-count'),frame.tick+' / '+duration);
    seek.value=String(frame.tick);
    view.paint(state);
    code.draw(frame,cursor);
    if(ended())pause();
  }
  function seekTo(target){
    frame=world.seek(Math.max(0,Math.min(duration,target)));
    cursor=-1;
  }
  function loop(now){
    if(!playing||signal.aborted)return;
    try{
      carry+=Math.min(100,Math.max(0,now-clock))*rate*Number(speed.value);
      clock=now;
      const ticks=Math.floor(carry);
      if(ticks){
        carry-=ticks;seekTo(frame.tick+ticks);
        if(cycle&&ended()){launch(index+1,true,false);return}
        paint();
      }
      if(playing)timer=requestAnimationFrame(loop);
    }catch(e){error(e)}
  }
  function resume(){
    code.live();cursor=-1;clock=performance.now();carry=0;
    playing=true;sync();paint();
    if(playing)timer=requestAnimationFrame(loop);
  }
  function launch(shape,play=true,save=true){
    pause();code.live();
    index=(shape+12)%12;
    select.value=String(index);
    frame=world.reset(index);
    loaded=true;
    cursor=play?-1:0;
    if(save){
      cycling(false);
      const url=new URL(location.href);
      url.searchParams.set('cardItem',ids[index]);
      history.replaceState(null,'',url);
    }
    if(play)resume();else{paint();sync()}
  }
  function inspect(i){pause();cursor=i;paint();sync()}
  function shift(dir){
    pause();code.live();
    let next=(cursor<0?frame.events.length-1:cursor)+dir;
    if(next<0){
      if(!frame.tick)return;
      seekTo(frame.tick-1);next=frame.events.length-1;
    }else if(next>=frame.events.length){
      if(frame.tick===duration)return;
      seekTo(frame.tick+1);next=0;
    }
    inspect(next);
  }
  function tap(hit){
    if(!loaded)return;
    if(hit?.body===20)return launch(index+1,!reduced);
    if(frame.tick===duration)return;
    pause();code.live();
    cycling(false);frame=world.push(hit);
    if(reduced)inspect(0);else resume();
  }
  select.onchange=()=>launch(+select.value,!reduced);
  left.onclick=()=>launch(index-1,!reduced);
  right.onclick=()=>launch(index+1,!reduced);
  push.onclick=()=>tap();
  auto.onclick=()=>{
    cycling(!cycle);
    const url=new URL(location.href);
    if(cycle)url.searchParams.delete('cardItem');else url.searchParams.set('cardItem',ids[index]);
    history.replaceState(null,'',url);
    if(cycle&&!playing){if(ended())launch(index+1,true,false);else resume()}
  };
  home.onclick=()=>view.home();
  run.onclick=()=>playing?pause():ended()?launch(index,true,false):resume();
  reset.onclick=()=>{cycling(false);launch(index,false,false)};
  step.onclick=()=>shift(1);prev.onclick=()=>shift(-1);
  seek.oninput=()=>{pause();code.live();seekTo(+seek.value);paint();sync()};
  finish.onclick=()=>{pause();code.live();seekTo(duration);paint();sync()};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'card-inhand'}));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));sync()};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(timer);world?.close();document.body.classList.remove('big-lab');
  },{once:true});
  text($('.program-size'),'853 B');
  text($('.step span'),t('Step line','逐行'));
  step.setAttribute('aria-label',t('Step line','逐行'));
  reset.setAttribute('aria-label',t('Reset','重置'));
  seek.setAttribute('aria-label',t('Simulate to tick','模拟至指定物理步'));
  text(wait,t('Loading the hand and twelve objects…','正在加载手和十二个物体…'));
  text($('.blurb'),t('Drag to orbit. Tap the object to change it or tap the hand to disturb it. The controller corrects the two drives using the object’s spin.',
    '拖动旋转视角，轻点物体可切换形状，轻点手部可施加扰动。控制器根据物体自旋速度修正两侧驱动。'));
  seek.max=String(duration);
  if(restore?.speed)speed.value=String(restore.speed);
  sync();
  resources(signal).then(files=>{
    if(signal.aborted)return;
    ids=files.assets.items.map(item=>item.id);
    names.forEach((name,i)=>select.add(new Option((i+1)+' / 12  ·  '+name,i)));
    world=simulation(files);
    view=studio($('.ci-world'),files.assets,signal,tap);
    code=editor(args,files,pause,inspect);
    wait.hidden=true;
    launch(Math.max(0,ids.indexOf(param.get('cardItem'))),restore?.playing??(!reduced&&!param.has('pause')),false);
  }).catch(error);
}
