import {Runner} from './runner.js';
const host=document.getElementById('lab');
const cases=window.labCases;
const q=s=>host.querySelector(s);
const tr=(en,cn)=>document.documentElement.lang==='zh-CN'?cn:en;
const keys=Object.keys(cases);
const icons={
  play:'M7 4v16l13-8Z',pause:'M8 5v14M16 5v14',step:'M5 5v14l10-7ZM19 5v14',
  reset:'M4 11a8 8 0 1 1 2 6M4 4v7h7',code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  expand:'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',down:'m6 9 6 6 6-6',
  orbit:'M18.8 9.5C20 17 9 20 6 14.8S7 3 14 6c7 3 0 11-8 12-11 1 0-9 12-11 8-1 6 4 1 7',
  target:'M12 2v5m10 5h-5M12 22v-5M2 12h5M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
  pen:'m4 16 12-12 4 4-12 12-5 1ZM13 7l4 4M3 9c0-4 4-6 8-6M21 15c0 4-4 6-8 6',
  ball:'M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18',
  mnist:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  tanks:'M2 5h8v10H2Zm0 4h8m4 1h8v10h-8zm0 5h8M6 5V2m4 10h2v-5h6v3'
};
const svg=name=>'<svg class="i-'+name+'" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>';
const text=(el,s)=>{if(el.textContent!==String(s))el.textContent=String(s)};
function pretty(line){
  const parts=line.split(/((?:b?["'][^"']*["'])|\b(?:for|range|return|in|if|else|while|from|import|True|False|and|or|def)\b|(?:\b\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|\b[a-zA-Z_]\w*(?=\()|#[^\n]*)/g);
  const f=document.createDocumentFragment();
  for(let i=0;i<parts.length;i++){
    if(i%2===0){f.append(parts[i]);continue}
    const t=document.createElement('span'),v=parts[i];
    t.className=/^#/.test(v)?'com':/^b?["']/.test(v)?'str':/^[.0-9]/.test(v)?'num':parts[i+1]?.startsWith('(')?'fn':'kw';
    t.textContent=v;f.append(t);
  }
  return f;
}
let active,close=()=>{},session=0,refreshPlayer=()=>{};
const recognized=id=>Object.hasOwn(cases,id);
const fragment=()=>location.hash.slice(1);
const demoLink=id=>'#'+id;
function choose(id,scroll=false){
  if(!recognized(id))return;
  if(scroll)document.querySelector('#showcase').scrollIntoView({block:'start'});
  if(active===id)return;
  close();active=id;
  const ticket=++session;
  const zh=tr(false,true), cfg=cases[id], moduleName=cfg[4], physics=moduleName==='physics';
  const ctrl=new AbortController(), signal=ctrl.signal;
  const extra=keys.slice(4);
  const source=window.catalog.entries.find(e=>e.id===id);
  const rawKind=['dsp','sindy','pysr'].includes(id)?tr('Formula','公式'):['ant','envpool'].includes(id)?tr('Excerpt','原文节选'):tr('Original','原始代码');
  const mediaName=source.media? id==='tanks'?tr('Original plot','原图'):tr('Original video','原视频'):tr('Project details','项目资料');
  host.innerHTML='<div class="lab-tabs">'+keys.slice(0,4).map(k=>
    '<a href="'+demoLink(k)+'" '+(id===k?'aria-current="true"':'')+'>'+svg(k)+tr(cases[k][0],cases[k][1])+'</a>').join('')+
    '<label class="other '+(extra.includes(id)?'selected':'')+'"><span>'+ (extra.includes(id)?tr(cfg[0],cfg[1]):tr('More demos','更多实验')+' ('+extra.length+')')+'</span>'+svg('down')+
    '<select aria-label="'+tr('More demos','更多实验')+'"><option disabled '+(extra.includes(id)?'':'selected')+'>'+tr('More demos','更多实验')+'</option>'+
    extra.map(k=>'<option value="'+k+'" '+(k===id?'selected':'')+'>'+tr(cases[k][0],cases[k][1])+'</option>').join('')+'</select></label></div>'+
    '<div class="bench"><div class="stage"><div class="stage-head"><strong>'+cfg[2]+'</strong>'+
    (id==='pen'?'<label class="seed"><span>Seed</span> <select aria-label="Seed">'+Array.from({length:128},(_,i)=>'<option value="'+(845230+i)+'">'+(845230+i)+'</option>').join('')+'</select>'+svg('down')+'</label>'+
      '<label class="phase"><select aria-label="'+tr('Starting phase','起始相位')+'"><option value="measured">'+tr('At release','观测选相')+'</option><option value="fixed">'+tr('Fixed phase','固定相位')+'</option></select>'+svg('down')+'</label>':'')+
    (id==='envpool'?'<button class="push">'+tr('Push cart','推车')+'</button>':'')+
    '<span class="elapsed"></span></div><div class="viewport"></div>'+
    (physics?'<button class="home" title="'+tr('Reset camera','恢复视角')+'" aria-label="'+tr('Reset camera','恢复视角')+'">'+svg('target')+'</button>':'')+
    '<div class="measure"></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+tr('Program','程序')+'</strong><span class="program-size">'+cfg[3]+'</span>'+
    '<div class="version"><button aria-pressed="true" data-version="trace">'+tr('Live trace','逐行执行')+'</button><button aria-pressed="false" data-version="raw">'+rawKind+'</button></div></div>'+
    '<div class="scrollcode"><div class="listing"></div><pre class="compact" hidden></pre></div>'+
    '<div class="watch"><span></span><output></output></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
    '<button class="step">'+svg('step')+'<span>'+tr('Step line','逐行')+'</span></button>'+
    '<button class="reset">'+svg('reset')+'<span>'+tr('Reset','重置')+'</span></button>'+
    '<label class="speed"><select aria-label="'+tr('Playback speed','运行速度')+'"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="trace">'+tr('Line by line','逐行慢放')+'</option></select>'+svg('down')+'</label>'+
    '<span class="runstate"></span><button class="enlarge" aria-label="'+tr('Expand demo','放大实验')+'" title="'+tr('Expand demo','放大实验')+'">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><span class="blurb"></span><span class="references"><button class="notes">'+(source.media?svg(id==='tanks'?'expand':'play'):'')+mediaName+'</button><a class="upstream" href="https://github.com/LV-Robotics-Lab/awesome-heuristic-policy/blob/main/REPRODUCTIONS.md" target="_blank" rel="noopener noreferrer">'+tr('How it runs','复现说明')+'</a><a class="upstream original-link" target="_blank" rel="noopener noreferrer">'+tr('Source','原始出处')+'</a></span></div>';
  const bench=q('.bench'), view=q('.viewport'),code=q('.listing'),raw=q('.compact'),slider=q('.speed select'), buf=q('.measure');
  const notes={
    pen:tr('One observation sets the phase. Try both timings on seed 845231.','只观测一次，选定起始相位。换成 845231，对比两种定时方式。'),
    ball:tr('A clock drives all 21 joints. The hand gets no feedback from the sphere.','只用时钟控制 21 个关节，不读取小球的状态。'),
    mnist:tr('Try a test image or write a digit. The bars show the scores computed in this tab.','选择样本或手写一个数字，观察浏览器算出的十个分值。'),
    tanks:tr('Each sample spans four seconds. The 80 bytes count the weights alone.','每个样点相隔四秒。80 字节只计算模型权重。'),
    ant:tr('The released rhythmic gait runs on its own here. The recorded video adds a planner.','此处运行公开的节律步态，作者的对照视频还使用了规划器。'),
    envpool:tr('Push the cart to test the controller’s response to a disturbance.','给小车一个冲量，观察反馈控制如何响应。'),
    cap:tr('The published program generates drawing paths here. The language model and robot are outside this demo.','运行已发布的轨迹生成程序。此处不调用语言模型或真实机械臂。'),
    go:tr('The 6.2 starter plays 24 opening moves. The selected tournament player uses a separate trained model.','6.2 初始策略自对弈前 24 手。最终参赛版本另有训练后的模型。'),
    sindy:tr('Fit a sparse Lorenz model in this tab, then compare it with a new trajectory from a different start.','浏览器拟合稀疏的洛伦兹方程，再换初始条件对照轨迹。'),
    pysr:tr('Test the PySR tutorial’s candidate expressions on a new slice. The final option refits the coefficients locally.','在新切片上计算 PySR 教程的候选表达式。最后一项在浏览器重新拟合系数。'),
    dsp:tr('Compare the published control laws with the gray, uncontrolled pole. Apply a push to test recovery.','灰色为无控制的倒立摆。切换论文中的两个公式，尝试施加扰动。'),
    funsearch:tr('The published priority rule chooses one bin at a time on a fixed input stream.','在固定到达序列上运行公开的优先级函数，逐个选择箱子。'),
    eoh:tr('Compare this evolved rule with FunSearch on the same stream of items.','在同一批物品上对比这条规则和 FunSearch。')
  };
  text(q('.blurb'),notes[id]||source.summary[+zh]);
  let task,runner,worker,stage,ready=false,clock=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,
      busy=false,mode='trace',last,raf,rows=[],alive=true,visible=true,hasError=false;
  q('.original-link').href=source.links.Code||source.links.Notebook||source.links.Paper||Object.values(source.links)[0];
  const toggle=q('.toggle'),step=q('.step'),reset=q('.reset'),status=q('.runstate');
  const actions=[toggle,step,reset,slider,...host.querySelectorAll('.version button,.stage-head button,.stage-head select,.home')];
  const en=()=>{for(const el of actions)el.disabled=!ready};
  en();
  function buttons(){
    const done=last?.done;
    toggle.innerHTML=(playing&&!done?svg('pause'):svg('play'))+'<span>'+(done?tr('Replay','再来一次'):playing?tr('Pause','暂停'):tr('Run','运行'))+'</span>';
    step.disabled=!!done||!ready;
    step.title=step.ariaLabel=tr('Advance one line','执行下一行');
    reset.title=reset.ariaLabel=tr('Reset experiment','重置实验');
    status.textContent=done?tr('Finished','已结束'):!playing?tr('Paused','已暂停'):slider.value==='trace'?tr('Line by line','逐行慢放'):tr('Running','运行中');
    bench.classList.toggle('playing',!!(playing&&!done));
  }
  buttons();
  const loading=document.createElement('div');loading.className='lab-loading';
  loading.textContent=physics?tr('Loading MuJoCo…','载入 MuJoCo…'):tr('Loading data…','载入数据…');
  view.append(loading);text(q('.watch span'),tr('Initializing','初始化'));
  function error(e){
    if(!alive||hasError)return;
    hasError=true;playing=ready=false;en();buttons();console.warn(id,e);
    const box=document.createElement('div');box.className='failure';
    box.textContent=tr('Could not load this experiment. Check the network and retry.','实验未能载入，请检查网络后重试。');
    if(/WebGL/i.test(String(e)))box.textContent=tr('This 3D view requires WebGL 2.','此三维视图需要浏览器开启 WebGL 2。');
    const retry=document.createElement('button');retry.textContent=tr('Retry','重试');retry.onclick=()=>{active='';choose(id)};
    box.append(retry);view.replaceChildren(box);text(status,tr('Unavailable','不可用'));
    text(q('.watch span'),tr('See project details','可查看项目资料'));
  }
  function originals(){
    raw.textContent=task.raw||tr('Original text unavailable. Open the linked source.','原文暂时不可用，可打开来源。');
    if(task.source){
      q('.original-link').href=task.source;
      const link=document.createElement('a');
      link.href=task.source;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=tr('View upstream','查看原文');raw.append(document.createElement('br'),link);
      if(task.raw){
        const copy=document.createElement('button');copy.textContent=tr('Copy','复制');
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(task.raw);copy.textContent=tr('Copied','已复制')}
          catch{const range=document.createRange();range.selectNodeContents(raw.firstChild);getSelection().removeAllRanges();getSelection().addRange(range)}
        };
        raw.append(copy);
      }
    }
    if(id==='mnist'&&task.raw)text(q('.program-size'),task.raw.length+' B');
  }
  function listing(){
    code.replaceChildren();
    rows=task.lines.map((line,i)=>{
      const r=document.createElement('div'),num=document.createElement('b'),statement=document.createElement('code');
      num.textContent=i+1;statement.append(pretty(line));r.append(num,statement);code.append(r);return r;
    });
    originals();
  }
  function paint(state){
    if(!alive)return;
    if(state.done&&!last?.done)playing=false;
    if(!last||last.line!==state.line||!rows[state.line]?.classList.contains('on')){
      for(let i=0;i<rows.length;i++)rows[i].classList.toggle('on',i===state.line);
      const line=rows[state.line],scroller=q('.scrollcode');
      if(line&&mode==='trace'&&scroller.scrollHeight>scroller.clientHeight){
        const r=line.getBoundingClientRect(),s=scroller.getBoundingClientRect();
        if(r.bottom>s.bottom||r.top<s.top)scroller.scrollTop+=r.top-s.top-scroller.clientHeight*.4;
      }
    }
    text(q('.elapsed'),state.time);
    text(q('.watch span'),mode==='raw'?rawKind:state.line<0?tr('Ready','就绪'):tr('Line ','第 ')+(state.line+1)+tr('',' 行'));
    text(q('.watch output'),mode==='raw'?(task.raw?(id==='mnist'&&task.raw.length===130?'Jelly':id==='mnist'?'Python + NumPy':id==='tanks'?'Notebook · Python':id==='pen'||id==='ball'?'Python':''):''):state.values[state.line]||'');
    if(buf.children.length!==state.readout.length)buf.innerHTML=state.readout.map(()=>'<span><small></small><b></b></span>').join('');
    state.readout.forEach(([k,v],i)=>{const el=buf.children[i];text(el.firstChild,k);text(el.lastChild,v)});
    const change=last?.done!==state.done;last=state;
    if(change)buttons();
    if(physics)stage.pose(state);else task.draw();
  }
  function show(which){
    if(which==='raw')originals();
    mode=which;raw.hidden=which!=='raw';code.hidden=which==='raw';
    for(const el of host.querySelectorAll('.version button'))el.setAttribute('aria-pressed',String(el.dataset.version===which));
    q('.scrollcode').scrollTop=0;
    if(last)paint(last);
  }
  function run(action,seconds=0){
    if(!ready)return;
    if(physics){
      busy=true;worker.postMessage({action,seconds,mode:slider.value,seed:Number(q('.seed select')?.value)||undefined,fixed:q('.phase select')?.value==='fixed'});
    }else{
      if(action==='reset')runner.reset();
      if(action==='step')runner.step();
      if(action==='advance')runner.advance(seconds,slider.value);
      paint(runner.state());
    }
  }
  function schedule(now){
    if(!alive||hasError)return;
    if(!ready||!playing||!visible||document.hidden||document.querySelector('dialog[open]'))clock=0;
    else if(!busy){
      try{
        if(clock)run('advance',Math.min(.1,(now-clock)/1000));
        clock=now;
      }catch(e){error(e)}
    }
    raf=requestAnimationFrame(schedule);
  }
  function restart(){
    if(!alive||!runner)return;
    runner.dt=task.dt;runner.clear();listing();playing=true;clock=0;paint(runner.state());buttons();
  }
  function refresh(){if(alive&&runner)paint(runner.state())}
  refreshPlayer=()=>{clock=0};
  function loaded(){
    loading.remove();ready=true;en();listing();buttons();raf=requestAnimationFrame(schedule);
  }
  async function init(){
    if(physics){
      const studio=import('./studio.js');
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onerror=e=>error(e.message);
      worker.onmessage=async({data:s})=>{
        if(!alive)return;
        try{
          if(s.error)return error(s.error);
          if(s.start){
            const {studio:build}=await studio;
            if(!alive)return;
            stage=build(view,id,s);task=s;loaded();
          }
          if(s.trace&&task.lines[0]!==s.trace[0]){
            task.lines=s.trace;listing();
          }
          busy=false;paint(s);
        }catch(e){error(e)}
      };
      worker.postMessage({action:'start',id,zh,seed:Number(q('.seed select')?.value)||undefined,fixed:q('.phase select')?.value==='fixed'});
    }else{
      const mod=await import('./'+moduleName+'/index.js');
      if(ticket!==session)return;
      task=await mod.load({id,zh,view,signal,restart,refresh});
      if(!alive){task.destroy?.();return}
      runner=new Runner(task);loaded();refresh();
    }
  }
  toggle.onclick=()=>{
    if(last?.done){run('reset');playing=true}else playing=!playing;
    clock=0;buttons();
  };
  step.onclick=()=>{playing=false;show('trace');run('step');buttons()};
  reset.onclick=()=>{run('reset');clock=0;buttons()};
  slider.onchange=()=>{if(slider.value==='trace')show('trace');clock=0;buttons()};
  if(id==='pen'){
    const options=q('.seed select'),param=new URL(location.href).searchParams.get('seed');
    if([...options.options].some(o=>o.value===param))options.value=param;
    const phase=q('.phase select');
    if(new URL(location.href).searchParams.get('phase')==='fixed')phase.value='fixed';
    function explain(){
      const fixed=phase.value==='fixed';
      text(q('.blurb'),fixed?tr('Our comparison uses seed 845230’s timing for every drop. Original shows the unmodified policy.','对照实验固定采用 845230 的起始相位。原始代码页保留作者版本。'):notes.pen);
      text(q('.program-size'),fixed?tr('Fixed phase test','固定相位实验'):cfg[3]);
    }
    explain();
    options.onchange=phase.onchange=()=>{
      const url=new URL(location.href);url.searchParams.set('seed',options.value);
      if(phase.value==='fixed')url.searchParams.set('phase','fixed');
      else url.searchParams.delete('phase');
      explain();show('trace');
      history.replaceState(null,'',url);
      playing=true;run('reset');clock=0;buttons();
    };
  }
  if(id==='envpool')q('.push').onclick=()=>{if(last?.done)run('reset');run('kick');playing=true;buttons()};
  q('.other select').onchange=e=>{location.hash=e.target.value};
  if(physics)q('.home').onclick=()=>stage?.home();
  q('.notes').onclick=()=>{
    window.dispatchEvent(new CustomEvent('notes',{detail:id}));
    if(id==='mnist'){
      const btn=document.querySelector('[data-media="'+({154:'cranmer154',147:'solstice147',130:'solstice130'}[task?.raw?.length])+'"]');
      if(btn&&btn.getAttribute('aria-pressed')==='false')btn.click();
    }
  };
  for(const el of host.querySelectorAll('[data-version]'))el.onclick=()=>show(el.dataset.version);
  function expand(){
    const is=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',is);
    const btn=q('.enlarge');btn.title=is?tr('Collapse','收起'):tr('Expand demo','放大实验');
    btn.setAttribute('aria-label',btn.title);
  }
  q('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))expand();
  },{signal});
  const observer=new IntersectionObserver(([v])=>{visible=v.isIntersecting;clock=0});
  observer.observe(bench);
  close=()=>{
    alive=false;ctrl.abort();observer.disconnect();cancelAnimationFrame(raf);worker?.terminate();
    task?.destroy?.();stage?.destroy();document.body.classList.remove('big-lab');
  };
  init().catch(error);
}
function route(scroll=false){
  const id=fragment();
  if(id.startsWith('notes-')&&recognized(id.slice(6)))choose(id.slice(6));
  else if(recognized(id))choose(id,scroll);
  else if(!active)choose('pen');
}
if(location.protocol!=='file:'){
  document.addEventListener('click',e=>{
    const a=e.target.closest('a.run-link');
    if(a&&a.hash===location.hash)choose(a.hash.slice(1),true);
  });
  window.addEventListener('hashchange',()=>route(!host.contains(document.activeElement)));
  window.addEventListener('language',()=>{const id=active;active='';choose(id)});
  window.addEventListener('selectdemo',e=>{choose(e.detail,true)});
  document.addEventListener('visibilitychange',()=>refreshPlayer());
  route(recognized(fragment()));
}
