import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {resources,root} from './source.js';
import {simulation} from './sim.js';
import {patterns} from './layout.js';
import {operations} from './events.js';
import {editor} from './editor.js';
import {scene} from './scene.js';

const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const num=v=>v.toFixed(2);
const seedOf=v=>/^\d{1,10}$/.test(v)&&+v<=4294967295?+v:74;
const counts=Array.from({length:13},(_,i)=>i+4);
function spec(t,pool){
  const top=pool.selector+`
    <label class="chair-seed">${t('Seed','种子')}<input inputmode="numeric" maxlength="10" value="74" autocomplete="off"></label>
    <button class="chair-new" title="${t('Next seed','下一种子')}" aria-label="${t('Next seed','下一种子')}">+1</button>
    <button class="chair-edit" aria-expanded="false">${t('Setup','设置')}</button>`;
  const html=`<div class="chair-arena">
    <span class="chair-badge"></span>
    <span class="chair-time"></span>
    <button class="chair-top">${t('Top','俯视')}</button>
    <button class="chair-home" title="${t('Reset camera','重置视角')}" aria-label="${t('Reset camera','重置视角')}">◎</button>
    <div class="chair-result"><b></b><span></span></div>
    <button class="chair-next">${t('Next landing','下一次着陆')} ↦</button>
    <div class="chair-settings" hidden>
      <label>${t('Rockets','火箭')}<select class="chair-n"></select></label>
      <label>${t('Pads','平台')}<select class="chair-m"></select></label>
      <label>${t('Layout','布局')}<select class="chair-pattern"></select></label>
      <button class="chair-apply">${t('Launch','开始')}</button>
    </div>
  </div>
  <div class="chair-readout">
    <label>${t('Rocket','火箭')}<select class="chair-pick"></select></label>
    <label>${t('Target','目标')}<output class="chair-target"></output></label>
    <label>${t('Altitude','高度')}<output class="chair-alt"></output></label>
    <label>${t('Thrust','推力')}<output class="chair-force"></output></label>
  </div>`;
  return {id:'rc-rocket',style:new URL('./style.css',import.meta.url),top,html,link:root+'policy.js'};
}
export function mount(args){
  const {panel,signal,tr:t,svg}=args;
  mountFrame(args,spec(t,args.pool));
  const $=s=>panel.querySelector(s);
  const bench=$('.bench'),run=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select');
  const prev=$('.rv-prev'),finish=$('.rv-end'),seek=$('.rv-seek'),expand=$('.enlarge'),wait=$('.rv-wait');
  const seed=$('.chair-seed input'),next=$('.chair-new'),edit=$('.chair-edit'),setup=$('.chair-settings');
  const n=$('.chair-n'),m=$('.chair-m'),pattern=$('.chair-pattern'),apply=$('.chair-apply');
  const pick=$('.chair-pick'),badge=$('.chair-badge'),target=$('.chair-target'),alt=$('.chair-alt');
  const force=$('.chair-force'),time=$('.chair-time'),spare=$('.chair-result span'),status=$('.chair-result b');
  const jump=$('.chair-next'),top=$('.chair-top'),home=$('.chair-home');
  const controls=[run,step,reset,prev,finish,seek,seed,next,pick,edit,apply,jump,top,home,speed];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const param=new URLSearchParams(location.search);
  const [count,capacity,formation]=param.get('chairCfg')?.split('-')||[];
  seed.value=String(seedOf(param.get('seed')));
  for(const [select,v,fallback] of [[n,count,12],[m,capacity,10]]){
    select.add(new Option(t('Seeded','按种子'),0));
    counts.forEach(i=>select.add(new Option(i,i)));
    select.value=String(v==='0'||counts.includes(+v)?+v:fallback);
  }
  pattern.add(new Option(t('Seeded','按种子'),''));
  const titles=[t('Scatter','散点'),t('Clusters','聚集'),t('Offset','偏置'),t('Ring','环形'),t('Grid','方阵'),t('Split','双区')];
  patterns.forEach((s,i)=>pattern.add(new Option(titles[i],s)));
  if(patterns.includes(formation))pattern.value=formation;
  const reasons={floor:t('Floor contact','触地'),inverted:t('Inverted','翻覆'),spin:t('Tipped over','长时间倾倒'),
    boundary:t('Out of bounds','越界'),runaway:t('Lost control','速度失控'),slipped:t('Slipped','滑落'),
    timeout:t('Time limit','超时'),unsteady:t('Unsteady','未停稳')};
  let world,view,code,loaded=false,failed=false,playing=false,timer=0,clock=0,carry=0;
  let pos=0,cursor=-1,selected=0,events=[],params,seedNumber;
  const frame=()=>world.frames[pos];
  const ended=()=>world?.done&&pos===world.frames.length-1&&(cursor<0||cursor===events.length-1);
  const store=()=>{
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seedNumber));
    const cfg=[params.rockets,params.pads,params.pattern].join('-');
    if(cfg==='12-10-')url.searchParams.delete('chairCfg');
    else url.searchParams.set('chairCfg',cfg);
    history.replaceState(null,'',url);
  };
  function sync(){
    const done=loaded&&ended();
    const action=playing?t('Pause','暂停'):done?t('Rerun','重跑'):t('Run','运行');
    if(run.getAttribute('aria-label')!==action){
      run.innerHTML=svg(playing?'pause':'play')+'<span>'+action+'</span>';
      run.setAttribute('aria-label',action);
    }
    for(const control of controls)control.disabled=!loaded;
    bench.classList.toggle('playing',playing);
    bench.dataset.ready=String(loaded);
    bench.dataset.done=String(done);
    step.disabled=finish.disabled=!loaded||done;
    prev.disabled=!loaded||(!pos&&cursor===0);
    jump.disabled=!loaded||done||frame().after.count===world.state.capacity;
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    text($('.runstate'),failed?t('Error','出错'):!loaded?t('Loading','加载中'):done?t('Complete','已结束'):
      playing?t('Running','运行中'):pos?t('Paused','暂停'):t('Ready','就绪'));
  }
  function pause(){
    playing=false;cancelAnimationFrame(timer);sync();
  }
  function error(e){
    if(signal.aborted)return;
    loaded=false;failed=true;pause();
    wait.hidden=false;
    text(wait,t('Could not start Rocket Chairs.','无法启动火箭抢位。'));
    tag(wait,'small','',e.message||String(e));
    tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function showSetup(open){
    setup.hidden=!open;
    edit.setAttribute('aria-expanded',String(open));
    if(open){
      pause();n.value=String(params.rockets);m.value=String(params.pads);pattern.value=params.pattern;
    }
  }
  function paint(){
    const f=frame(),i=selected;
    events=operations(f,i);
    const sample=events[cursor]?.op,manual=cursor>=0;
    const control=manual&&cursor<f.events[i].length;
    const s=control?sample==='write'?f.issued:f.before:f.after;
    const phase=s.phase;
    const assigned=s.landed[i]>=0;
    let k=assigned?s.landed[i]:s.targets[i];
    if(control&&cursor>=2)k=f.issued.targets[i];
    text(badge,'R'+(i+1));
    text(time,(s.ticks/60).toFixed(2)+' s');
    text(alt,num(s.q[7*i+2])+' m');
    text(target,k>=0?'P'+(k+1)+(assigned?' ✓':''):k===-2?t('Hold','等待'):'—');
    text(force,num(s.ctrl[4*i])+' N');
    text(status,s.count+' / '+world.state.capacity+' '+t('landed','已停稳'));
    text(spare,phase==='failed'?(s.failedRocket>=0?'R'+(s.failedRocket+1)+' · ':'')+reasons[s.reason]:
      phase==='success'?t('Passed','通过'):phase==='checking'?t('Hold ','保持 ')+num((s.ticks-s.filledAt)/60)+' s':
      s.contests?t('Contested ','争抢中 ')+s.contests:t('In flight ','空中 ')+(world.state.n-s.count));
    bench.dataset.phase=phase;bench.dataset.tick=String(s.ticks);bench.dataset.index=String(i);
    text($('.rv-count'),s.ticks+' / '+seek.max);
    seek.value=String(pos);
    jump.disabled=ended()||s.count===world.state.capacity;
    prev.disabled=!pos&&cursor===0;
    view.paint(s,i,k);
    code.draw(f,i,manual?events.slice(0,cursor+1):events,cursor);
    if(ended())pause();
  }
  function seekTo(at){
    while(!world.done&&world.frames.length<=at)world.step();
    pos=Math.min(at,world.frames.length-1);
    if(world.done)seek.max=String(world.frames.length-1);
    cursor=-1;
  }
  function loop(now){
    if(!playing||signal.aborted)return;
    try{
      carry+=Math.min(200,Math.max(0,now-clock))*.06*Number(speed.value);
      clock=now;
      const ticks=Math.floor(carry);
      if(ticks){
        carry-=ticks;seekTo(pos+ticks);paint();
      }
      if(playing)timer=requestAnimationFrame(loop);
    }catch(e){error(e)}
  }
  function resume(){
    showSetup(false);
    code.live();cursor=-1;clock=performance.now();carry=0;
    playing=true;sync();paint();
    if(playing)timer=requestAnimationFrame(loop);
  }
  function launch(play=true,save=true){
    pause();showSetup(false);code.live();
    try{
      const state=world.reset(seedNumber,params);
      const {n,m}=state;
      pos=0;cursor=play?-1:0;
      selected=Math.min(n-1,selected);
      seek.max='1200';
      pick.replaceChildren(...Array.from({length:n},(_,i)=>new Option('R'+(i+1),i)));
      pick.value=String(selected);
      view.reset(state);text(top,t('Top','俯视'));
      const description=n+t(' rockets · ',' 枚火箭 · ')+m+t(' pads · ',' 个平台 · ')+titles[patterns.indexOf(state.pattern)];
      edit.title=description;
      text($('.blurb'),description+'. '+t('Fill the pads in 18 seconds and keep spare rockets aloft. Tap a rocket to see its controller.',
        '在 18 秒内占位，多出的火箭继续悬停。点击火箭查看对应控制器。'));
      if(save)store();
      if(play)resume();else{paint();sync()}
    }catch(e){error(e)}
  }
  function inspect(index){
    pause();cursor=index;paint();sync();
  }
  function shift(dir){
    pause();code.live();
    const step=cursor<0?events.length-1:cursor;
    if(dir>0&&step>=events.length-1){
      if(ended())return;
      seekTo(pos+1);
      // The next 60 Hz step may reuse the previous command. Only step into
      // the controller when the engine actually invoked it.
      cursor=frame().substep===1?0:frame().events[selected].length;
    }else if(dir<0&&(!step||pos&&frame().substep>1&&step===frame().events[selected].length)){
      if(!pos)return;
      seekTo(pos-1);
    }else cursor=step+dir;
    paint();sync();
  }
  function choose(i){
    selected=i;pick.value=String(i);cursor=-1;
    code.live();paint();sync();
  }
  run.onclick=()=>playing?pause():ended()?launch(true):resume();
  step.onclick=()=>shift(1);
  prev.onclick=()=>shift(-1);
  reset.onclick=()=>launch(false);
  seed.onchange=()=>{seedNumber=seedOf(seed.value);seed.value=String(seedNumber);launch(!reduced)};
  seed.onkeydown=e=>{if(e.key==='Enter')seed.blur()};
  next.onclick=()=>{seed.value=String((seedNumber+1)>>>0);seed.onchange()};
  pick.onchange=()=>choose(+pick.value);
  edit.onclick=()=>showSetup(setup.hidden);
  apply.onclick=()=>{params={rockets:+n.value,pads:+m.value,pattern:pattern.value};launch(!reduced)};
  top.onclick=()=>{const flip=view.top();view.home(flip);text(top,flip?t('Orbit','侧视'):t('Top','俯视'))};
  home.onclick=()=>{view.home(false);text(top,t('Top','俯视'))};
  jump.onclick=()=>{
    pause();code.live();
    const initial=frame().after;
    let k=pos;
    while(k<1200&&world.frames[k].after.count===initial.count){
      if(k===world.frames.length-1&&!world.step())break;
      k++;
    }
    seekTo(k);
    const index=frame().after.landed.findIndex((p,i)=>p!==initial.landed[i]);
    choose(index<0?selected:index);
  };
  seek.oninput=()=>{pause();code.live();seekTo(+seek.value);paint();sync()};
  finish.onclick=()=>{pause();code.live();seekTo(1200);paint();sync()};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'card-rocket-chairs'}));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));sync()};
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||signal.aborted)return;
    if(!setup.hidden)showSetup(false);else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(timer);world?.close();document.body.classList.remove('big-lab');
  },{once:true});
  text($('.program-size'),'825 B');
  text($('.step span'),t('Step line','逐行'));
  step.setAttribute('aria-label',t('Step line','逐行'));
  reset.setAttribute('aria-label',t('Reset','重置'));
  seek.setAttribute('aria-label',t('Simulate to tick','模拟至指定物理步'));
  text(wait,t('Loading the MuJoCo arenas and policy…','加载 MuJoCo 场景与策略…'));
  params={rockets:+n.value,pads:+m.value,pattern:pattern.value};
  seedNumber=+seed.value;
  sync();
  resources(signal).then(files=>{
    if(signal.aborted)return;
    world=simulation(files);
    view=scene($('.chair-arena'),choose,signal);
    code=editor(args,files,pause,inspect);
    wait.hidden=true;
    launch(!reduced&&!param.has('pause'),false);
    if(failed)return;
    loaded=true;
    sync();
  }).catch(error);
}
