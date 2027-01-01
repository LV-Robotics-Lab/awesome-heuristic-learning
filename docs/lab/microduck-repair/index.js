import {mountFrame} from '../program-view/view.js';
import {source,hardware,files,validMesh,bytes} from './assets.js';
import {layout,id,context,fmt,put,jobOf,score,trialOf} from './ui.js';
import {pane,solver,stageAt,length} from './trace.js';
import {arena} from './scene.js';

export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),splash=$('.dr-open'),wait=$('.rv-wait'),load=$('.dr-load'),log=$('.dr-open output');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev');
  const speed=$('.speed select'),seek=$('.rv-seek'),zoom=$('.enlarge'),card=$('.dr-score'),view=$('.dr-view');
  const env=$('.dr-env'),test=$('.dr-test'),seed=$('.dr-seed'),menus=[env,test,seed];
  const buttons=all('.dr-lane'),edges=all('.dr-edge span'),stage=$('.dr-world');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const meshes=new Map(),timeline=[];
  const next5=document.createElement('button'),next20=document.createElement('button');
  next5.textContent='+5 ms';next5.title=t('Advance one physics step','推进一次物理仿真');
  next20.textContent=t('Tick','一拍');next20.title=t('Advance one control period','推进一个控制周期');
  next5.className='dr-solve';next20.className='dr-tick';step.after(next5,next20);
  put(step.querySelector('span'),t('Step line','逐行'));
  step.setAttribute('aria-label',t('Step line','逐行'));prev.setAttribute('aria-label',prev.title);
  const params=new URL(location.href).searchParams;
  const [e,j,s]=(params.get('drCase')||'').split('.');
  for(const [m,x] of [[env,e],[test,j],[seed,s]])if([...m.options].some(o=>o.value===x))m.value=x;
  let side=params.get('drSide')==='0'?0:1;
  let restore=/^\d+(\.\d+)?$/.test(params.get('drAt'))?params.get('drAt').split('.').map(Number):null;
  let options,programs,config,scene,editor,worker,catalog=[],cursor=0,pos=-1,session=0,expected=0;
  let ready=false,pending=false,closed=false,allDone=false,busy=false,playing=false;
  let jump=null,origin=0,stamp=0,raf=0,last='';

  const live=()=>!signal.aborted&&!closed;
  const done=()=>allDone&&cursor>=timeline.length-1;
  const chosen=()=>timeline[cursor]?.[side];
  const exists=()=>!!timeline.length&&!busy;
  function save(){
    if(!live()||playing||jump||!options||restore)return;
    const url=new URL(location.href);
    if(url.hash!=='#'+id)return;
    url.searchParams.set('drCase',[options.env,options.test,options.seed].join('.'));
    if(cursor||pos>=0)url.searchParams.set('drAt',cursor+(pos>=0?'.'+pos:''));
    else url.searchParams.delete('drAt');
    if(side===1)url.searchParams.delete('drSide');else url.searchParams.set('drSide',0);
    if(url.href!==last){history.replaceState(history.state,'',url);last=url.href}
  }
  function controls(){
    const can=exists(),on=playing||!!jump,ending=done()&&pos<0;
    const name=on?t('Pause','暂停'):ending?t('Rerun','重新运行'):!ready?t('Load','加载'):t('Play','运行');
    if(toggle.dataset.title!==name){
      toggle.innerHTML=svg(on?'pause':'play')+'<span>'+name+'</span>';
      toggle.dataset.title=name;toggle.setAttribute('aria-label',name);
    }
    for(const m of menus)m.disabled=!config||busy;
    load.disabled=$('.dr-import').disabled=!config||busy;
    toggle.disabled=!config||busy;step.disabled=next20.disabled=next5.disabled=!can||ending;
    reset.disabled=!can;finish.disabled=!can||ending||jump?.end===true;
    prev.disabled=!can||(cursor===0&&pos<0);
    seek.disabled=!can;seek.max=allDone?timeline.length-1:expected+1;seek.value=cursor;
    put($('.rv-count'),Math.min(expected,cursor)+' / '+expected);
    bench.classList.toggle('playing',on);
    bench.dataset.ready=String(can);bench.dataset.done=String(ending);
    bench.dataset.tick=cursor;bench.dataset.line=pos;
    put($('.runstate'),(busy||!config)?t('Loading','加载中'):!ready?t('Ready','就绪'):jump?t('Computing','计算中'):
      playing?t('Running','运行中'):ending?t('Complete','已完成'):t('Paused','已暂停'));
    zoom.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function stop(){
    cancelAnimationFrame(raf);playing=false;jump=null;
  }
  function pause(){stop();controls();save()}
  function configure(){
    const job=jobOf(test.value);
    options={job,env:env.value,test:test.value,seed:Number(seed.value)};
    expected=Math.round(trialOf(config,options.test).duration_s*50);
    programs=['frozen','repair'].map(name=>config.programs[[options.env,job,name].join('/')]);
    editor.setup(options,programs,side);
    const heading=options.env==='env_02'?t('What if the IMU is tilted?','IMU 装歪了会怎样？'):
      env.selectedOptions[0].text+' · '+test.selectedOptions[0].text;
    put($('.dr-open strong'),heading);
    put($('.dr-note'),context(options.env,t));
    all('.dr-preview span').forEach((el,i)=>{
      el.innerHTML=(i?t('Locked','锁定版'):t('Frozen','原版'))+' <b>'+programs[i].passes+'/10</b>';
    });
    put(log,t('Published results · Load ','公开成绩 · 加载 ')+fmt(bytes/2**20,1)+t(' MiB of STL files to run MuJoCo.',' MiB 的 STL 文件后运行 MuJoCo。'));
    put($('.blurb'),t('Simulation · Select either robot to inspect its program. The two runs share one starting pose. Display meshes simplified from © Pollen Robotics, CC BY-NC-SA 4.0.',
      '仿真 · 点击两侧结果可切换所查看的程序。两台机器人从同一姿态开始。显示网格简化自 © Pollen Robotics，CC BY-NC-SA 4.0。'));
    if(!ready){editor.paint(null,[],0);controls()}
  }
  function switchTo(i){
    side=i;pos=-1;
    if(view.value!=='pair'){view.value=String(i);scene?.setFocus(view.value)}
    editor.setup(options,programs,i);editor.trace();
    if(!timeline.length)editor.paint(null,[],0);
    paint();save();
  }
  function renderScore(){score($('.dr-score > div'),t,options,programs,timeline[cursor]||[])}
  function paint(){
    if(!live()||!timeline.length)return;
    const pair=timeline[cursor],focus=pair[side],tick=solver(focus,pos);
    const moving=pos>=0&&focus.ticks;
    const poses=pair.map((f,i)=>moving&&f.ticks?
      (tick>=0?f.ticks[tick].pose:timeline[cursor-1][i].pose):f.pose);
    scene.show(poses);
    stage.dataset.mode=view.value;
    put($('.dr-clock'),fmt(Math.max(...poses.map(p=>p.time)),3)+' s');
    for(let i=0;i<2;i++){
      const f=pair[i],v=f.verdict,p=poses[i];
      const x=p.body[3],z=p.body[5]-x*Math.tan(config.worlds[options.env].pitch*Math.PI/180);
      const title=i?t('Try ','第 ')+programs[i].selected+t('',' 版'):t('Frozen','原版');
      const name=v?(v.passed?t('Pass','通过'):t('Fail','失败')):title;
      edges[i].dataset.status=v?(v.passed?'pass':'fail'):'';
      put(edges[i],v?title+' · '+name:title);
      const b=buttons[i];b.setAttribute('aria-pressed',i===side);b.dataset.status=edges[i].dataset.status;
      put(b.children[0],title);
      put(b.children[1],v?name+' · '+fmt(v.end_t)+' s':options.job==='walk'?fmt(x,3)+' m':t('Trunk ','躯干 ')+fmt(z*100,1)+' cm');
      const degrees=v?v.criteria.find(c=>c.name==='max_tilt')?.value:f.values?.pitch*180/Math.PI;
      const term=v?t('Peak tilt','最大倾角'):t('Pitch estimate','俯仰估计');
      const detail=moving&&tick>=0&&f.ticks?'L4 · '+fmt(f.ticks[tick].torque[4],3)+' N·m':
        moving&&tick<0&&f.ticks?t('Reading sensors','读取传感器'):term+' '+fmt(degrees)+'°';
      put(b.children[2],Number.isFinite(degrees)?detail:t('Set-down','起始姿态'));
    }
    const summary=t('Published · ','公开成绩 · ')+programs[0].passes+'/10 → '+programs[1].passes+'/10'+
      (options.job==='walk'?t(' · All 4 walks',' · 四项均通过'):'');
    put($('.dr-caption span'),summary);
    editor.paint(focus,catalog,pos);
    controls();save();
  }
  function request(){
    if(!ready||pending||allDone||!live())return;
    const n=jump?Math.min(12,jump.to-timeline.length+1):playing?8-(timeline.length-cursor):0;
    if(n<1)return;
    pending=true;worker.postMessage({id:session,kind:'more',count:n});
  }
  function follow(){
    if(!jump)return;
    if(!allDone&&timeline.length<=jump.to){request();return}
    const q=jump;jump=null;
    cursor=Math.min(q.to,timeline.length-1);
    const f=chosen();
    pos=q.solve&&f?.ticks?stageAt(f,0):q.at>=0&&q.at<length(f)?q.at:-1;
    paint();
  }
  function visit(to,at=-1,solve=false,end=false){
    stop();if(!exists())return;
    editor.trace();jump={to:Math.max(0,Math.min(to,expected+1)),at,solve,end};
    controls();follow();
  }
  function loop(time){
    if(!live()||!playing)return;
    const due=origin+Math.floor((time-stamp)*Number(speed.value)/20);
    const target=Math.min(timeline.length-1,due);
    if(cursor!==target&&target>=0){cursor=target;pos=-1;paint()}
    if(done()){pause();return}
    if(due>=timeline.length){stamp=time;origin=cursor}
    request();raf=requestAnimationFrame(loop);
  }
  function play(){
    stop();
    if(!exists())return;
    if(done()){restart(true);return}
    editor.trace();playing=true;origin=cursor;stamp=performance.now();
    controls();request();raf=requestAnimationFrame(loop);
  }
  let autoplay=false;
  function restart(auto=false){
    stop();pending=false;allDone=false;timeline.length=0;cursor=0;pos=-1;
    card.hidden=true;autoplay=auto;
    configure();
    if(!ready){save();return}
    busy=true;controls();
    scene.configure(options.env);
    worker.postMessage({kind:'start',id:++session,options});
  }
  function fail(error){
    if(!live())return;
    stop();busy=ready=false;worker?.terminate();worker=null;timeline.length=0;
    splash.hidden=false;
    put(load,t('Retry','重试'));
    put(log,t('Unable to start. Retry or choose all 39 original STLs locally. ','启动失败，请重试或从本地选择 39 个原始 STL 文件。')+String(error?.message||error));
    controls();
  }
  function receive({data:r}){
    if(!live()||r.id!=null&&r.id!==session)return;
    if(r.kind==='error'){fail(r.message);return}
    if(r.kind==='ready'){ready=true;restart(!reduced.matches&&!restore);return}
    pending=false;
    if(r.kind==='first'){
      busy=false;splash.hidden=true;timeline.push(r.first);catalog=r.catalog;paint();
      if(restore){
        const [tick,line]=restore;restore=null;visit(tick,line);
      }else if(autoplay)play();
      return;
    }
    catalog.push(...r.catalog);
    for(const pair of r.frames){
      const prev=timeline.at(-1);
      timeline.push(pair.map((f,i)=>f?.verdict?{...f,pose:prev[i].pose}:f||prev[i]));
    }
    allDone=r.done;
    if(jump)follow();else if(playing)request();else controls();
  }
  async function boot(local){
    if(!live()||busy||!config)return;
    busy=true;controls();
    const report=n=>put(log,'STL · '+n+' / '+files.length);
    try{
      report(meshes.size);
      if(local){
        for(const f of local){
          if(files.includes(f.name)&&f.size<=20e6)meshes.set(f.name,await validMesh(f.name,await f.arrayBuffer()));
          report(meshes.size);
        }
        if(meshes.size!==files.length)throw Error(t('Choose all 39 pinned .stl files.','请选择指定版本的全部 39 个 .stl 文件。'));
      }else await hardware(meshes,signal,report);
      if(!live())return;
      put(log,t('Starting MuJoCo and Python…','正在启动 MuJoCo 和 Python…'));
      scene??=arena(stage,config.worlds,meshes);
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=receive;worker.onerror=e=>fail(e.message);
      worker.postMessage({kind:'init',meshes});
    }catch(e){fail(e)}
  }
  menus.forEach(m=>m.onchange=()=>{
    if(!config)return;restore=null;
    if(!ready){configure();save()}else restart(!reduced.matches);
  });
  buttons.forEach((b,i)=>b.onclick=()=>switchTo(i));
  view.onchange=()=>{
    if(view.value!=='pair')switchTo(Number(view.value));else{scene.setFocus('pair');paint()}
  };
  $('.dr-center').onclick=()=>scene?.center();
  $('.dr-caption button').onclick=()=>{pause();card.hidden=false;renderScore();$('.dr-score button').focus({preventScroll:true})};
  $('.dr-score button').onclick=()=>card.hidden=true;
  load.onclick=()=>boot();$('.dr-import').onclick=()=>$('.dr-open input').click();
  $('.dr-open input').onchange=e=>{const list=Array.from(e.target.files);e.target.value='';if(list.length)boot(list)};
  toggle.onclick=()=>{if(playing||jump)pause();else if(!ready)boot();else play()};
  reset.onclick=()=>restart();
  prev.onclick=()=>{if(pos>0)visit(cursor,pos-1);else visit(cursor-1)};
  seek.oninput=()=>visit(Number(seek.value));
  step.onclick=()=>{
    const on=chosen();
    if(pos>=0&&pos+1<length(on))visit(cursor,pos+1);
    else if(!on.verdict)visit(cursor+1,0);
    else if(pos<0)visit(cursor,0);else visit(cursor+1);
  };
  next5.onclick=()=>{
    const f=chosen(),part=solver(f,pos);
    if(f?.ticks&&part<3)visit(cursor,stageAt(f,part+1));else visit(cursor+1,-1,true);
  };
  next20.onclick=()=>visit(pos>=0?cursor:cursor+1);
  finish.onclick=()=>visit(expected+1,-1,false,true);
  speed.onchange=()=>{if(playing){origin=cursor;stamp=performance.now()}};
  zoom.onclick=()=>{
    const large=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',large);zoom.innerHTML=svg('expand');
    if(large)zoom.querySelector('path')?.setAttribute('d','M4 9h5V4M15 4v5h5M4 15h5v5M15 20v-5h5');
    controls();
  };
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'){if(!card.hidden)card.hidden=true;else if(bench.classList.contains('expanded'))zoom.click()}
  },{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  signal.addEventListener('abort',()=>{closed=true;stop();worker?.terminate();scene?.close();meshes.clear();timeline.length=0},{once:true});
  put(wait,t('Checking programs…','正在核对程序…'));put(log,wait.textContent);controls();
  source(signal).then(data=>{
    if(!live())return;
    config=data;wait.hidden=true;put(log,'');
    editor=pane(ctx,data,{visit:i=>visit(cursor,i),switchTo,pause});
    configure();editor.trace();
  }).catch(e=>{if(live()){
    put(wait,String(e));put(log,String(e));put($('.runstate'),t('Could not load','未能加载'));
  }});
}
