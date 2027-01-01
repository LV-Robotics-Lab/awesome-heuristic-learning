import {mountFrame} from '../program-view/view.js';
import {id,layout,put,copy,format as f,laneName} from './ui.js';
import {pane,pathFor} from './trace.js';
import {arena} from './scene.js';
import {cards} from './cards.js';

export function mount(ctx){
  const {panel,tr:t,signal,svg}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),wait=$('.rv-wait'),gate=$('.cem-gate'),message=$('.cem-gate output');
  const load=$('.cem-load'),local=$('.cem-local'),files=$('.cem-files'),start=$('.cem-case');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),zoom=$('.enlarge');
  const speed=$('.speed select'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const next=$('.cem-find'),status=$('.runstate'),view=$('.cem-view'),world=$('.cem-world');
  const popup=$('.cem-pop'),card=cards(popup,t);
  const laneButtons=all('.cem-lane'),gauges=all('.cem-soles div'),dials=all('.cem-dials div');
  const clock=$('.cem-clock'),counter=$('.rv-count');
  const tick=document.createElement('button');
  tick.className='cem-tick';put(tick,'+2 ms');step.after(tick);
  put(step.querySelector('span'),t('Step line','逐行'));
  prev.setAttribute('aria-label',prev.title);
  put($('.blurb'),copy(t));wait.hidden=true;
  const query=new URL(location.href).searchParams;
  if(/^[0-3]$/.test(query.get('cemCase')))start.value=query.get('cemCase');
  let side=query.get('cemSide')==='0'?0:1;
  let restore=/^\d{1,4}(\.\d{1,4})?$/.test(query.get('cemAt'))?query.get('cemAt').split('.').map(Number):null;
  let worker,scene,info,session=0,loading=false,ready=false,pending=false,error=false;
  let cursor=0,pos=-1,jump=null,playing=false,base=0,last=0,raf=0,version='';
  const timeline=[],reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const trace=pane(ctx,{pause,inspect:at=>visit(cursor,at),change,playing:()=>playing||!!jump});
  const active=()=>ready&&!!timeline.length;
  const end=()=>cursor===5000&&pos===-1;
  const state=()=>timeline[cursor]?.[side];
  const branch=()=>pathFor(state(),info);
  function save(){
    if(!active()||playing||jump||restore||signal.aborted)return;
    const u=new URL(location.href);
    if(u.hash!=='#'+id)return;
    for(const [name,v] of [['cemCase',+start.value],['cemSide',side?null:'0'],['cemAt',cursor||pos>=0?cursor+(pos>=0?'.'+pos:''):null]]){
      if(v)u.searchParams.set(name,v);else u.searchParams.delete(name);
    }
    if(u.href!==version){history.replaceState(history.state,'',u);version=u.href}
  }
  function controls(){
    const run=playing||!!jump,on=active(),done=end();
    const label=run?t('Pause','暂停'):done?t('Rerun','重跑'):!ready?t('Load','加载'):t('Play','运行');
    if(toggle.dataset.key!==label){
      toggle.innerHTML=svg(run?'pause':'play')+'<span>'+label+'</span>';
      toggle.setAttribute('aria-label',label);toggle.dataset.key=label;
    }
    toggle.disabled=loading;reset.disabled=tick.disabled=step.disabled=next.disabled=finish.disabled=!on;
    tick.disabled=step.disabled=!on||done;
    finish.disabled=!on||done||jump?.end===5000;
    prev.disabled=!on||(!cursor&&pos<0);
    seek.disabled=!on||timeline.length<2;
    next.disabled=!on||cursor===5000;
    for(const el of [view,$('.cem-home'),$('.cem-score'),...laneButtons])el.disabled=!on;
    start.disabled=loading;
    load.disabled=local.disabled=loading;
    bench.dataset.ready=String(on);bench.dataset.done=String(done);
    bench.dataset.cemTick=cursor;bench.dataset.cemLine=pos;bench.dataset.cemSide=side;
    bench.classList.toggle('playing',run);
    put(status,error?t('Unavailable','未就绪'):loading?t('Loading','加载中'):jump?t('Computing','计算中'):playing?t('Running','运行中'):
      !on?t('Ready','准备就绪'):done?t('Complete','已完成'):cursor<timeline.length-1?t('Review','回看中'):t('Paused','已暂停'));
    zoom.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    put(counter,cursor+' / 5000');
    seek.max=Math.max(1,timeline.length-1);seek.value=cursor;
    save();
  }
  function paint(){
    if(!active()){controls();return}
    const seq=branch();
    if(pos>=seq.lines.length)pos=-1;
    const read=state(),before=cursor>0&&pos>=0&&!seq.lines[pos].solved;
    const show=timeline[cursor-(before?1:0)];
    // No fake intermediate kinematics. A paused Python visit before mj_step sees
    // the preceding pose in both lanes, plus the current tick's contact inputs.
    scene.paint(show.map((s,j)=>({pose:s.pose,force:timeline[cursor][j].force})));
    put(clock,f(show[side].time,3)+' s');
    for(let j=0;j<2;j++){
      const b=laneButtons[j],x=show[j],e=dials[j],pass=x.report?JSON.parse(x.report).passed:null;
      b.setAttribute('aria-pressed',String(side===j));
      put(b.querySelector('output'),pass===null?'':pass?t('Pass','通过'):t('Fail','未通过'));
      put(e.querySelector('b'),f(x.dx,2)+' m');
      put(e.querySelector('span'),x.swaps+t(' switches',' 次换步'));
    }
    for(const [i,g] of gauges.entries()){
      const n=read.force?.[i];
      put(g.querySelector('output'),f(n,0)+' N');
      g.querySelector('em').style.width=Math.min(100,(n||0)/6)+'%';
    }
    trace.paint(read,seq,side,pos);
    controls();
  }
  function stop(){
    cancelAnimationFrame(raf);raf=0;jump=null;playing=false;
  }
  function pause(){stop();controls()}
  function change(j){
    if(!active())return;
    stop();card.close();
    side=j;pos=-1;paint();
  }
  function schedule(n=48){
    if(pending||timeline.length>5000||!active())return;
    pending=true;
    worker.postMessage({type:'more',session,n});
  }
  function frame(now){
    if(!playing||signal.aborted)return;
    const n=Math.min(5000,base+Math.floor(Math.max(0,now-last)*Number(speed.value)/2));
    const endAt=timeline.length-1;
    if(cursor!==Math.min(n,endAt)){cursor=Math.min(n,endAt);pos=-1;if(cursor===5000)stop();paint()}
    if(playing){
      if(endAt-cursor<82)schedule(48);
      if(n>endAt){base=cursor;last=now}
      raf=requestAnimationFrame(frame);
    }
  }
  function go(){
    stop();card.close();pos=-1;playing=true;
    base=cursor;last=performance.now();controls();
    if(cursor>=timeline.length-1)schedule(26);
    raf=requestAnimationFrame(frame);
  }
  function satisfy(){
    if(!jump||!active())return;
    const lastIndex=timeline.length-1;
    if(jump.event){
      for(let k=jump.from;k<=lastIndex;k++){
        const sample=timeline[k][side],i=sample.feet.findIndex(x=>x[5]||(!side&&x[7]));
        if(i<0)continue;
        jump=null;cursor=k;
        const path=branch(),n=sample.feet[i][5]?53:50;
        pos=path.lines.findIndex(x=>x.call.fn==='Foot.update'&&x.n===n&&x.call.visit===i+1);
        trace.step();paint();card.contact(sample,side,i);return;
      }
      jump.from=lastIndex+1;
    }
    if(lastIndex>=jump.end){
      cursor=jump.end;pos=jump.pos??-1;jump=null;paint();return;
    }
    cursor=lastIndex;pos=-1;
    if(performance.now()-last>=65){last=performance.now();paint()}
    schedule(Math.min(60,jump.end-lastIndex));
  }
  function visit(to,p=-1,event=false){
    if(!active())return;
    stop();card.close();
    jump={end:Math.min(Math.max(0,to),5000),pos:p,event,from:Math.max(901,cursor+1)};
    controls();satisfy();
  }
  function begin(auto=true){
    stop();card.close();timeline.length=0;pos=-1;cursor=0;
    pending=false;session++;
    worker.postMessage({type:'reset',session,index:+start.value});
    playing=auto;controls();
  }
  function fail(reason){
    if(signal.aborted)return;
    error=true;stop();loading=ready=pending=false;
    worker?.terminate();worker=null;
    scene?.dispose();scene=null;timeline.length=0;
    gate.hidden=false;wait.hidden=true;
    put(load,t('Retry','重试'));
    put(message,t('Could not load or verify this run. Retry or select all seven files from the linked revision. ','无法获取或校验这次运行。请重试，或从上方指定版本选择全部七个文件。 ')+String(reason).slice(0,180));
    controls();
  }
  function incoming({data:m}){
    if(signal.aborted||m.session!=null&&m.session!==session)return;
    try{
      if(m.type==='status'){
        put(message,m.step==='source'?t('Verifying the seven files…','正在校验七个文件…'):
          m.step==='runtime'?t('Loading Python and MuJoCo…','正在加载 Python 和 MuJoCo…'):t('Building the paired scene…','正在构建对照场景…'));
      }else if(m.type==='error')fail(m.message);
      else if(m.type==='ready'){
        info=m.intro;
        scene=arena(world,m.model,info);trace.init(info,side);
        gate.hidden=true;loading=false;ready=true;
        begin(!restore&&!reduced.matches);
      }else if(m.type==='start'){
        timeline.push(m.pair);
        if(restore){
          const [k,p]=restore;restore=null;visit(k,p);
        }else if(playing){paint();go()}else paint();
      }else if(m.type==='batch'){
        pending=false;
        for(const pair of m.frames)timeline.push(pair);
        if(timeline.length!==m.at+1)throw Error('Unexpected frame order');
        if(jump)satisfy();else controls();
      }
    }catch(e){fail(e.message)}
  }
  function request(chosen){
    if(loading)return;
    loading=true;error=false;card.close();
    put(load,t('Loading…','加载中…'));put(message,t('Starting a private worker…','正在启动独立工作线程…'));controls();
    try{
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onerror=e=>fail(e.message);
      worker.onmessage=incoming;
      worker.postMessage({type:'load',files:chosen});
    }catch(e){fail(e.message)}
  }
  load.onclick=()=>request();
  local.onclick=()=>files.click();
  files.onchange=()=>{if(files.files.length)request([...files.files]);files.value=''};
  start.onchange=()=>{
    restore=null;card.close();
    if(ready)begin(!reduced.matches);
  };
  $('.cem-info').onclick=()=>{pause();card.start(info,+start.value)};
  $('.cem-home').onclick=()=>scene?.home();
  $('.cem-score').onclick=()=>{pause();card.score(timeline[cursor],timeline,cursor,side)};
  view.onchange=()=>scene?.home(view.value);
  laneButtons.forEach((b,j)=>{b.onclick=()=>change(j)});
  toggle.onclick=()=>{if(!ready)request();else if(playing||jump)pause();else if(end())begin();else go()};
  next.onclick=()=>visit(5000,-1,true);
  speed.onchange=()=>{base=cursor;last=performance.now()};
  finish.onclick=()=>visit(5000);
  reset.onclick=()=>begin(false);
  prev.onclick=()=>visit(pos>=0?cursor:cursor-1);
  seek.oninput=()=>visit(+seek.value);
  step.onclick=()=>{
    if(!active())return;
    trace.step();
    if(pos+1<branch().lines.length)visit(cursor,pos+1);
    else if(cursor<5000)visit(cursor+1,0);
    else visit(cursor);
  };
  tick.onclick=()=>visit(pos>=0?cursor:cursor+1);
  zoom.onclick=()=>{
    const expanded=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',expanded);
    zoom.innerHTML=svg('expand');
    if(expanded)zoom.querySelector('path')?.setAttribute('d','M4 9h5V4M15 4v5h5M4 15h5v5M15 20v-5h5');
    controls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!popup.hidden)card.close();else if(bench.classList.contains('expanded'))zoom.click();
  },{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  signal.addEventListener('abort',()=>{
    stop();worker?.terminate();scene?.dispose();timeline.length=0;
  },{once:true});
  controls();
}
