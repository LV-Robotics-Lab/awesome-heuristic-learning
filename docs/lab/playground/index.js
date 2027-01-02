import {Pair,courses} from './runtime.js';
import {controls} from './menu.js?v=adaptive1';
import {setup} from './view.js';
import {scene} from './scene.js';
import {inspect} from './inspect.js';
import {headline} from './guide.js';

export function mount(args){
  const {signal,tr:t,pretty,svg}=args;
  const {bench,q,loading}=setup(args);
  const menu=controls(q,t,()=>reset(false));
  const draw=scene(q,t,signal,focus);
  const editor=inspect(q,t,pretty,pause);
  const play=q('.toggle'),line=q('.lp-line'),step=q('.lp-step'),again=q('.reset');
  const end=q('.lp-end'),seek=q('.lp-seek'),speed=q('.speed select'),screen=q('.enlarge');
  const state=q('.runstate'),caption=q('.measure p'),store=new Map();
  let pair=null,mode='',timer=0,token=0,scheduled=0,credit=0,spot=-1,zoom=false;
  const cue=()=>menu.cue??100;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function buttons(){
    const label=mode?t('Pause','暂停'):pair?.done?t('Rerun','重跑'):t('Run','运行');
    if(play.dataset.label!==label){
      play.dataset.label=play.title=label;
      play.setAttribute('aria-label',label);
      play.innerHTML=svg(mode?'pause':'play')+'<span>'+label+'</span>';
    }
    play.disabled=again.disabled=speed.disabled=!pair;
    line.disabled=step.disabled=end.disabled=!pair||pair.done;
    seek.disabled=!pair||mode==='cue';
    end.disabled||=mode==='finish';
    const status=!pair?t('Loading','加载中'):mode==='cue'||mode==='finish'?t('Computing','计算中'):
      mode?t('Running','运行中'):pair.done?t('Done','已结束'):t('Paused','暂停');
    if(state.textContent!==status)state.textContent=status;
    if(bench.dataset.mode!==(mode||'paused')){
      bench.dataset.mode=mode||'paused';bench.classList.toggle('playing',!!mode);
    }
  }
  function render(){
    if(signal.aborted||!pair)return;
    const lane=pair.active,e=lane.active;
    draw(pair);editor(pair,menu);
    const text=headline(pair,menu,t);
    if(caption.textContent!==text)caption.textContent=text;
    Object.assign(bench.dataset,{track:menu.track,tick:String(pair.tick),op:e.kind,file:e.key,row:String(e.row),
      focus:String(pair.focus),done:String(pair.done),order:String(e.order),program:lane.key,
      outcome:pair.lanes.map(x=>x.done?x.result.metrics.reason:'running').join('/'),
      seconds:pair.lanes.map(x=>x.tick/50).join('/')});
    buttons();
  }
  function pause(){
    cancelAnimationFrame(timer);timer=0;mode='';credit=0;buttons();
  }
  function focus(index){
    if(!pair)return;
    pause();pair.focus=index;spot=-1;render();
  }
  function fresh(){
    const scene=store.get(menu.set)[menu.i];
    if(scene.scenarioId!==menu.scenario)throw Error('Course ID · '+menu.scenario);
    pair=new Pair(scene,menu.a,menu.b,menu.device);
    spot=0;
  }
  function fail(error){
    if(signal.aborted)return;
    pair=null;pause();loading(error);
  }
  async function reset(autoplay){
    const id=++token,set=menu.set;
    pair=null;pause();loading(true);
    try{
      if(!store.has(set))store.set(set,await courses(set,signal));
      if(signal.aborted||token!==id)return;
      fresh();
      seek.lastElementChild.textContent=menu.cue===null?'2 s':t('Key step','关键拍');
      seek.title=t('Run up to ','实算至 ')+(cue()/50).toFixed(2)+' s';
      loading(false);
      if(autoplay&&!reduced)start('run');else render();
    }catch(error){if(token===id)fail(error)}
  }
  function start(next){
    if(!pair||signal.aborted)return;
    pause();
    if(pair.done||(next==='cue'&&pair.tick>=cue()))fresh();
    mode=next;scheduled=performance.now();render();timer=requestAnimationFrame(loop);
  }
  function autoLine(now){
    // Slow the live interpreter for one decision. Once's history scan may visit
    // hundreds of rows. Run those rows here and show the iteration count in Calls.
    const lane=pair.active;
    do{
      pair.line();
      if(lane.key!=='Once'||lane.active.row<18||lane.active.row>36)break;
    }while(!lane.done);
    if(lane.now.command||lane.done){spot=-1;scheduled=now+280}
    else scheduled=now+(lane.key==='Once'?42:96);
  }
  function loop(now){
    if(!mode||signal.aborted)return;
    timer=requestAnimationFrame(loop);
    if(document.hidden){scheduled=now;return}
    if(now<scheduled)return;
    try{
      if(mode==='finish'||mode==='cue'){
        const until=performance.now()+9;
        do{pair.step()}while(!pair.done&&(mode==='finish'||pair.tick<cue())&&performance.now()<until);
        if(mode==='cue'&&pair.tick>=cue()){spot=-1;pause()}
      }else if(speed.value==='trace'){
        pair.line();scheduled=now+245;spot=-1;
      }else if(speed.value==='auto'&&pair.tick===spot&&!pair.active.done&&!pair.active.now.command){
        autoLine(now);
      }else{
        const auto=speed.value==='auto';
        const rate=auto?(menu.cue!==null&&Math.abs(pair.tick-cue())<=18?.38:1.35):Number(speed.value);
        credit+=Math.min(now-scheduled,90)*rate;scheduled=now;
        if(credit<20)return;
        while(credit>=20&&!pair.done){
          credit-=20;
          if(auto&&menu.cue!==null&&pair.tick+1===cue()){
            pair.step('entry');spot=pair.tick;credit=0;scheduled=now+180;break;
          }
          pair.step();
        }
      }
      if(pair.done)pause();
      render();
    }catch(error){fail(error)}
  }
  play.onclick=()=>mode?pause():start('run');
  line.onclick=()=>{pause();spot=-1;pair.line();render()};
  step.onclick=()=>{pause();spot=-1;pair.step();render()};
  again.onclick=()=>reset(false);
  end.onclick=()=>start('finish');
  seek.onclick=()=>start('cue');
  speed.onchange=()=>{spot=-1;scheduled=performance.now();credit=0};
  function expand(value){
    zoom=value;
    document.body.classList.toggle('big-lab',value);
    bench.classList.toggle('expanded',value);
    screen.title=value?t('Collapse','缩小'):t('Expand','放大');
    screen.setAttribute('aria-label',screen.title);
    screen.setAttribute('aria-pressed',String(value));
  }
  screen.onclick=()=>expand(!zoom);
  q('.lp-loading button').onclick=()=>reset(false);
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&zoom)expand(false);
  },{signal});
  signal.addEventListener('abort',()=>{
    token++;cancelAnimationFrame(timer);store.clear();
    document.body.classList.remove('big-lab');
  },{once:true});
  reset(true);
}
