import {mountFrame} from '../program-view/view.js?v=x2flip1';
import {build,total} from './trial.js';
import {createScene} from './scene.js';
import {editor} from './editor.js';
import {number} from './guide.js';

const option=(key,title)=>'<option value="'+key+'">'+title+'</option>';
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const link='https://x.com/RandytheReal/status/2138573108189507783';
const conditions=[10,30,100];
function layout(t,svg,selector){
  const phases=[[41,t('Kick','发力')],[66,t('Inverted','倒置')],[81,t('Brake','制动')],[300,t('Settle','回稳')]];
  const numbers=[t('Height','高度'),t('Turns','累计翻转'),t('Pitch rate','俯仰角速度')];
  return {
    id:'x2-flip',style:new URL('style.css',import.meta.url),link,
    top:selector+'<select class="x2-start" aria-label="'+t('Launch height','起飞高度')+'">'+
      conditions.map(n=>option(n,t('Start ','起飞 ')+n+' cm')).join('')+'</select><output class="elapsed"></output>',
    html:'<div class="x2-sky"><canvas aria-label="'+t('Skydio X2 with actual rotor forces','Skydio X2 与实际旋翼推力')+'"></canvas>'+
      '<div class="x2-stats">'+numbers.map(a=>'<div><small>'+a+'</small><b>—</b></div>').join('')+'</div>'+
      '<div class="x2-eyes"><button class="x2-force" aria-pressed="true">'+t('Forces','推力')+'</button>'+
      '<button class="x2-view" aria-pressed="false">'+t('Wide','全景')+'</button>'+
      '<button class="x2-home" aria-label="'+t('Reset camera','重置相机')+'">'+svg('target')+'</button></div>'+
      '<span class="x2-now"></span></div>'+
      '<div class="x2-mix"><div class="x2-names"><strong>'+t('Rotors · N','旋翼 · 牛')+'</strong><small>'+t('Request','请求')+'</small><small>'+t('Applied','实际')+'</small></div>'+
      [1,2,3,4].map(i=>'<div data-arm="'+i+'"><span>'+(i<3?t('Rear ','后桨 '):t('Front ','前桨 '))+i+'</span><output></output><b></b><i></i></div>').join('')+'</div>'+
      '<div class="x2-rail"><select class="x2-cycle" aria-label="'+t('Flight cycle','翻转周期')+'">'+
      [1,2,3,4].map(i=>option(i,t('Flip ','第 ')+i+t('',' 圈'))).join('')+'</select>'+
      phases.map(([step,title])=>'<button data-seek="'+step+'">'+title+'</button>').join('')+'</div>'
  };
}

export async function mount(args){
  const {panel,signal,tr:t,svg,pool}=args;
  mountFrame(args,layout(t,svg,pool.selector));
  const $=s=>panel.querySelector(s),all=s=>Array.from(panel.querySelectorAll(s));
  const bench=$('.bench'),wait=$('.rv-wait'),play=$('.toggle'),step=$('.step'),reset=$('.reset');
  const seek=$('.rv-seek'),prev=$('.rv-prev'),speed=$('.speed select'),large=$('.enlarge'),end=$('.rv-end');
  const start=$('.x2-start'),stage=$('.x2-cycle'),wide=$('.x2-view'),arrows=$('.x2-force'),home=$('.x2-home');
  const keys=all('.x2-rail button'),badge=$('.x2-now'),stats=all('.x2-stats b');
  const rotors=all('[data-arm]').map(r=>({r,requested:r.querySelector('output'),force:r.querySelector('b')}));
  const qs=new URLSearchParams(location.search),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  start.value=conditions.includes(+qs.get('height'))?qs.get('height'):'10';
  text($('.program-size'),'236 B');
  text($('.blurb'),t('Pause at Kick, then choose Inverted or Brake. The controller reads pose and velocity every 10 ms. Our three launch heights use the same equations.',
    '点击发力、倒置或制动停在相应时刻。策略每 10 毫秒读取位置、姿态和速度。三种起飞高度由本站设置，控制公式相同。'));
  text(wait,t('Loading the X2 and MuJoCo…','正在加载 X2 和 MuJoCo…'));
  seek.setAttribute('aria-label',t('Simulate to time','仿真到指定时刻'));
  seek.min=0;seek.max=total;seek.step=1;
  prev.title=t('Previous 10 ms tick','回到上一拍');prev.setAttribute('aria-label',prev.title);
  const tick=document.createElement('button');tick.textContent='+10 ms';tick.className='x2-tick';step.after(tick);
  tick.title=t('Finish this control cycle','完成这一拍');
  text($('.step span'),t('Step line','逐行'));step.setAttribute('aria-label',t('Step line','逐行'));
  reset.setAttribute('aria-label',t('Reset','重置'));
  let model,scene,code,ready=false,fault=false,playing=false,timer=0,clock=0,balance=0,s,pos=-1;
  const done=()=>!!s?.done&&pos===s.ops.length-1;
  const reached=()=>s.k-Number(s.completed&&pos<s.ops.length-1);
  function controls(){
    const label=playing?t('Pause','暂停'):done()?t('Replay','再来一次'):t('Run','运行');
    if(play.getAttribute('aria-label')!==label){
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
      play.setAttribute('aria-label',label);
    }
    for(const b of [play,reset,seek,start,stage,wide,arrows,home,...keys])b.disabled=!ready;
    end.disabled=step.disabled=tick.disabled=!ready||done();
    prev.disabled=!ready||!s?.k&&!s?.ops.length;
    large.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    bench.classList.toggle('playing',playing);bench.dataset.ready=String(ready);bench.dataset.done=String(done());
    text($('.runstate'),fault?t('Error','出错'):!ready?t('Loading','加载中'):playing?t('Running','运行中'):
      done()?t('Finished','已结束'):s?.ops.length?t('Paused','已暂停'):t('Ready','就绪'));
  }
  function halt(){
    playing=false;cancelAnimationFrame(timer);controls();
  }
  function render(manual=false){
    const k=reached(),prior=s.completed&&pos<s.ops.length-1,frame=prior?s.prior:s.now;
    const action=s.ops[pos],phase=action?.phase;
    const label=phase==null?0:phase<40?0:phase<55?1:phase<80?2:phase<150?3:4;
    bench.dataset.tick=k;bench.dataset.line=action?.line||0;bench.dataset.phase=phase??'';
    text($('.elapsed'),number(frame.time)+' s');
    text($('.rv-count'),number(frame.time)+' / 12 s');
    seek.value=k;
    const cycle=Math.floor((s.k-Number(s.completed))/300)+1;
    stage.value=String(cycle);
    text(stats[0],number(frame.q[2],3)+' m');text(stats[1],number(frame.turns,3));
    text(stats[2],number(frame.v[4],1)+' rad/s');
    keys.forEach((b,i)=>b.classList.toggle('active',label===i+1));
    text(badge,done()?t('4 cycles complete','4 个周期完成'):
      label===2?t('Coast','惯性段'):label?keys[label-1].textContent:s.k<40?t('Takeoff','起飞'):t('Hold','悬停'));
    const request=prior&&action?.line===16?action.values:frame.cmd;
    rotors.forEach(({r,requested,force},i)=>{
      const applied=frame.force[i],input=request[i];
      text(requested,number(input));text(force,number(applied));
      r.dataset.limit=input<0||input>13?'true':'false';
      r.style.setProperty('--ratio',String(applied/13));
    });
    scene.draw(frame,s.trail,k);
    code.draw(s,pos,manual);
    controls();
  }
  function update(manual=false){
    s=model.snapshot();pos=s.ops.length-1;render(manual);
  }
  function focus(i){halt();pos=i;render(true)}
  function advance(now){
    if(!playing||signal.aborted||document.hidden)return;
    balance+=Math.max(0,Math.min(100,now-clock))*Number(speed.value)/10;
    clock=now;
    if(balance>=1){
      const n=Math.floor(balance);balance-=n;
      for(let i=0;i<n;i++)model.tick();
      update();
      if(done())halt();
    }
    if(playing)timer=requestAnimationFrame(advance);
  }
  function resume(){
    if(signal.aborted||!ready)return;
    code.run();
    if(done()){model.reset();update()}
    else if(pos!==s.ops.length-1){pos=s.ops.length-1;render()}
    clock=performance.now();balance=0;playing=true;controls();timer=requestAnimationFrame(advance);
  }
  function jump(to){
    halt();code.run();model.seek(to);update();
  }
  function load(auto){
    halt();model.reset(Number(start.value));update();
    if(auto&&code.mode==='trace')resume();
  }
  step.onclick=()=>{
    halt();code.run();
    if(pos<s.ops.length-1)focus(pos+1);
    else {model.line();update(true)}
  };
  tick.onclick=()=>{
    halt();code.run();
    if(pos===s.ops.length-1)model.tick();
    update(true);
  };
  play.onclick=()=>playing?halt():resume();
  end.onclick=()=>jump(total);prev.onclick=()=>jump(s.completed?Math.max(0,s.k-1):s.k);
  reset.onclick=()=>load(false);
  seek.oninput=()=>jump(Number(seek.value));
  keys.forEach(b=>b.onclick=()=>jump((Number(stage.value)-1)*300+Number(b.dataset.seek)));
  stage.onchange=()=>jump((Number(stage.value)-1)*300+41);
  start.onchange=()=>{
    const url=new URL(location.href);url.searchParams.set('height',start.value);history.replaceState(null,'',url);
    load(!reduce);
  };
  home.onclick=()=>{wide.setAttribute('aria-pressed','false');scene.home()};
  arrows.onclick=()=>{
    const on=arrows.getAttribute('aria-pressed')!=='true';
    arrows.setAttribute('aria-pressed',String(on));scene.force(on);
  };
  wide.onclick=()=>{
    const on=wide.getAttribute('aria-pressed')!=='true';
    wide.setAttribute('aria-pressed',String(on));scene.home(!on);
  };
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'skydio'}));
  large.onclick=()=>{
    document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls();
  };
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))large.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(timer);
    if(!document.hidden&&playing){clock=performance.now();timer=requestAnimationFrame(advance)}
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(timer);model?.destroy();document.body.classList.remove('big-lab');
  },{once:true});
  controls();
  try{
    const source=Promise.all(['controller.js','trial.js'].map(async f=>{
      const res=await fetch(new URL(f,import.meta.url),{signal});
      if(!res.ok)throw Error(f+' '+res.status);
      return [f,await res.text()];
    }));
    const [flight,files]=await Promise.all([build(signal),source]);
    if(signal.aborted){flight.destroy();return}
    model=flight;
    scene=await createScene($('.x2-sky canvas'),model.shape,signal);
    if(signal.aborted)return;
    code=editor(args,Object.fromEntries(files),focus,halt);
    wait.hidden=true;ready=true;load(!reduce&&qs.get('calls')!=='1');
  }catch(e){
    if(signal.aborted)return;
    fault=true;ready=false;controls();
    text(wait,t('Could not load the X2.','未能加载 X2。'));
    const note=document.createElement('small');note.textContent=e.message;wait.append(note);
    console.error(e);
  }
}
