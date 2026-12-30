import {Runner} from '../runner.js';
import {tracePanel} from '../trace-panel.js';
import {ladder,level,revision,scores,fmt,upstream} from './decode.js';
import {sampleTask,num,effect} from './trace.js';
import {original,guide,budgetName} from './info.js';
import {makeScene} from './scene.js';

const asset=name=>new URL('./original/'+name,import.meta.url);
async function request(name,signal){
  const r=await fetch(asset(name),{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return r;
}
async function verify(name,manifest,signal){
  const bytes=await (await request(name,signal)).arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  const file=manifest.files[name];
  if(bytes.byteLength!==file.bytes||hex!==file.sha256)throw Error('Digest differs for '+name);
  return [new TextDecoder('utf-8',{fatal:true}).decode(bytes),file.path,name];
}
export async function mount({panel,signal,svg,tr:t,pretty}){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const css=new URL('./style.css',import.meta.url);
  if(![...document.styleSheets].some(s=>s.href?.split('?')[0]===css.href)){
    const link=document.createElement('link');link.rel='stylesheet';link.href=css.href;document.head.append(link);
  }
  const tabs=(attr,labels)=>labels.map(([key,title],j)=>
    `<button data-${attr}="${key}" aria-pressed="${!j}">${title}</button>`).join('');
  const views=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['source',t('Original','原始代码')]];
  const layers=[[0,t('Colour','颜色')],[1,t('Term','分量')],[2,t('Shape','几何')]];
  const button=(name,title)=>`<button class="${name}" aria-label="${title}">${svg(name)}<span>${title}</span></button>`;
  panel.innerHTML=`<div class="bench codefield" aria-busy="true">
    <section class="stage">
      <div class="stage-head">
        <select class="hcf-budget" aria-label="${t('Field budget','场景字节预算')}"></select>
        <div class="version" role="group" aria-label="${t('Appearance','显示模式')}">${tabs('layer',layers)}</div>
      </div>
      <div class="hcf-viewport">
        <canvas tabindex="0" aria-label="${t('3D loader. Drag to orbit, scroll to zoom or click a surface vertex. Arrow keys rotate. Plus and minus zoom.','三维装载机。拖动旋转，滚动或双指缩放，点选表面。键盘方向键旋转，加减键缩放。')}"></canvas>
        <button class="hcf-camera" aria-label="${t('Restore validation camera 13','回到验证相机 13')}">${svg('reset')} ${t('View 13','视角 13')}</button>
        <span class="hcf-angle"></span>
        <div class="hcf-probe"><span></span><code></code></div>
        <div class="hcf-legend" hidden><span>+ Δs</span><span>− Δs</span></div>
        <div class="hcf-load" role="status"><strong></strong><progress max="1"></progress><span></span><button hidden>${t('Retry','重试')}</button></div>
      </div>
      <div class="measure">
        <button class="hcf-auto" aria-pressed="true">${t('Auto','自动')}</button>
        <label>${t('Term','分量')} <input type="number" min="0" step="1" class="hcf-index"></label>
        <input class="hcf-slider" type="range" min="0" step="1" aria-label="${t('Inspect a term','查看指定分量')}">
        <output class="hcf-effect">Δs —</output>
      </div>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong><span class="program-size"></span>
        <div class="version" role="group" aria-label="${t('Program view','程序视图')}">${tabs('mode',views)}</div>
      </div>
      <div class="hcf-body">
        <div class="hcf-trace"><div class="scrollcode"><div class="listing"></div></div></div>
        <div class="hcf-guide" hidden></div>
        <div class="hcf-source" hidden></div>
      </div>
      <div class="hcf-watch"><div><b></b><output></output></div><p></p></div>
    </section>
    <div class="tools">
      <button class="toggle"></button>
      ${button('step',t('Step line','逐行'))}${button('reset',t('Reset','重置'))}
      <label class="speed"><select aria-label="${t('Trace speed','执行速度')}">
        <option value="550">${t('Slow','慢放')}</option><option selected value="250">1×</option>
        <option value="60">${t('Fast','快速')}</option>
      </select>${svg('down')}</label>
      <span class="runstate"></span>
      <button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note"><div class="lab-caption">
    <div class="hcf-stats"></div>
    <small>${t('Drag to orbit, zoom or pick a vertex. Trace runs a numerical port of the original field. PSNR comes from the authors’ 100 validation views, evaluated in Cycles.',
      '拖动旋转、缩放或点击顶点。逐行执行运行原始场函数的数值移植版。PSNR 取自作者用 Cycles 评测的 100 个验证视角。')}</small>
  </div><span class="references">
    <button class="notes">${t('Project details','项目资料')}</button>
    <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
    <a class="upstream" target="_blank" rel="noopener noreferrer" href="${upstream}/tree/${revision}">henry123-boy ↗</a>
  </span></div>`;
  const root=$('.codefield'),budget=$('.hcf-budget'),canvas=$('canvas'),load=$('.hcf-load');
  const auto=$('.hcf-auto'),index=$('.hcf-index'),slider=$('.hcf-slider'),change=$('.toggle');
  const modes=all('[data-mode]'),layersUI=all('[data-layer]');
  const step=$('.step'),reset=$('.reset'),speed=$('.speed select'),scroll=$('.scrollcode');
  const watch=$('.hcf-watch output'),headline=$('.hcf-watch b'),note=$('.hcf-watch p');
  const source=original($('.hcf-source'),t);
  const scene=makeScene(canvas,signal,kind=>{
    if(!task)return;
    if(kind==='point')pin=-1;
    finish();
  });
  const trace=tracePanel(scroll,t,line=>{
    stop();pin=line;display(true);
  },{note:t('Each operation belongs to the current vertex query. The three interpolation calls visit x, y and z in that order. Select a visit to see its value.',
      '每次操作都来自当前顶点查询。三个轴按 x、y、z 顺序读取。点击某次调用查看该次的值。')});
  let worker,manifest,renderer,render,stats,task,runner,timer=0,serial=0,mode='trace',layer=0,pin=-1;
  let model,rows=[],busy=true,playing=false;
  const arm=on=>{
    for(const c of [auto,index,slider,step,reset,speed,change,$('.hcf-camera'),...layersUI,...modes])c.disabled=!on;
    root.setAttribute('aria-busy',String(!on));
  };
  function modeTo(name){
    mode=name;
    for(const btn of modes){
      const show=btn.dataset.mode===mode;
      btn.setAttribute('aria-pressed',String(show));
      $('.hcf-'+btn.dataset.mode).hidden=!show;
    }
    display(false);
  }
  function viewTo(n){
    layer=n;
    for(const btn of layersUI)btn.setAttribute('aria-pressed',String(Number(btn.dataset.layer)===n));
    $('.hcf-legend').hidden=n!==1;
    $('.hcf-legend span:last-child').hidden=!!model?.tiny;
    scene.view(n,task?.term);
  }
  function buttons(){
    const label=playing?t('Pause','暂停'):runner&&!runner.done&&runner.sequence?t('Resume','继续'):t('Run','运行');
    change.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    change.setAttribute('aria-label',label);
    root.classList.toggle('playing',playing);
    $('.runstate').textContent=busy?t('Building field','计算网格'):playing?t('Sampling','查询中'):
      runner?.done?t('Sample ready','查询完成'):t('Paused','已暂停');
  }
  function stop(){clearTimeout(timer);playing=false;buttons()}
  function listing(){
    const out=$('.listing');out.replaceChildren();
    rows=task.lines.map((line,i)=>{
      const item=document.createElement('div'),button=document.createElement('button');
      button.className='statement';
      const n=document.createElement('b'),code=document.createElement('code');
      n.textContent=String(i+1);code.append(pretty(line));
      button.append(n,code);item.append(button);out.append(item);
      button.onclick=()=>{stop();pin=pin===i?-1:i;display(false)};
      return item;
    });
  }
  const probe=$('.hcf-probe');
  function vertexReading(state){
    // The mesh is the full field. Only the marked vertex is being stepped.
    // A pinned explanation must never advance the query or recolour its result.
    const line=state.line,result=task.result;
    probe.dataset.line=line;
    probe.firstChild.textContent='#'+fmt(task.vertex)+' · L'+(line+1);
    const output=probe.lastChild;
    if(result){
      const rgb='#'+result.slice(1).map(v=>Math.round(255*Math.max(0,Math.min(1,v))).toString(16).padStart(2,'0')).join('');
      output.textContent='RGB '+rgb;
      output.style.setProperty('--sample',rgb);
    }else{
      output.textContent=line>0?state.values[line]:'';
      output.style.removeProperty('--sample');
    }
    output.classList.toggle('has-colour',!!result);
    probe.title=state.values[line]||'';
  }
  function display(follow){
    if(!task||busy)return;
    const state=runner.state();
    const i=pin>=0?pin:state.line;
    state.trace.label='#'+fmt(task.vertex);
    const selected=trace.paint(state,mode==='trace',rows,pin);
    vertexReading(state);
    for(let j=0;j<rows.length;j++){
      rows[j].classList.toggle('on',j===state.line);
      rows[j].classList.toggle('picked',j===pin);
    }
    if(follow&&i>=0&&!trace.expanded&&mode==='trace'){
      const b=rows[i].getBoundingClientRect(),s=scroll.getBoundingClientRect();
      if(b.top<s.top+6||b.bottom>s.bottom-6)scroll.scrollTop+=b.top-s.top-s.height*.38;
    }
    if(i>=0){
      headline.textContent=(pin>=0?t('Inspect ','查看 '):'')+'L'+(i+1);
      watch.textContent=selected?.value??state.values[i]??t('Not visited yet','尚未执行');
      note.textContent=task.notes[i];
    }
    if(task.term!=null){
      index.value=slider.value=task.term;
      $('.hcf-effect').textContent='Δs '+num(effect(task.a,task.term));
      scene.view(layer,task.term);
    }
    source.probe();
    auto.setAttribute('aria-pressed',String(task.preferred==null));
    const [az,el]=scene.pose();
    $('.hcf-angle').textContent=az+'° / '+el+'°';
    buttons();
  }
  function begin(){
    pin=-1;
    runner.reset();
    $('.hcf-effect').textContent='Δs —';
  }
  function finish(){
    if(busy||!task)return;
    const chosen=pin;
    stop();begin();pin=chosen;
    while(!runner.done)runner.next();
    display(false);
  }
  function advance(){
    if(signal.aborted||!playing)return;
    runner.next();
    if(runner.done)playing=false;
    else timer=setTimeout(advance,Number(speed.value));
    display(true);
  }
  function run(){
    if(playing){stop();return}
    modeTo('trace');pin=-1;
    if(runner.done)begin();
    playing=true;advance();
  }
  function selectTerm(n){
    if(!task||busy)return;
    task.preferred=n==null?null:Math.min(model.rank-1,Math.max(0,Math.trunc(Number(n)||0)));
    pin=-1;finish();viewTo(1);
  }
  function showProgress(phase,p,v=0,f=0){
    const decoding=phase==='decode';
    $('.hcf-load strong').textContent=decoding?t('Decoding the field','解码原始参数'):t('Extracting the surface','提取等值面');
    $('.hcf-load progress').value=(decoding?0:.14)+p*(decoding?.14:.86);
    $('.hcf-load span').textContent=decoding?fmt(model.bytes)+' B · '+model.rank+' CP':
      fmt(v)+t(' vertices · ',' 顶点 · ')+fmt(f)+t(' triangles',' 三角形');
  }
  function error(e){
    if(signal.aborted)return;
    worker?.terminate();worker=null;load.hidden=false;arm(false);
    $('.hcf-load progress').hidden=true;
    $('.hcf-load strong').textContent=t('Could not build this field','无法生成此场景');
    $('.hcf-load span').textContent=e.message||String(e);
    $('.hcf-load button').hidden=false;
    $('.runstate').textContent=t('Interrupted','已中断');
    console.error(e);
  }
  async function choose(id){
    const token=++serial;
    stop();worker?.terminate();worker=null;
    task=runner=null;busy=true;
    model=level(id)||level('10kB');id=model.id;
    budget.value=id;
    root.dataset.budget=id;
    root.removeAttribute('data-vertices');root.removeAttribute('data-triangles');
    const url=new URL(location.href);url.searchParams.set('budget',id);
    if(url.href!==location.href)history.replaceState(null,'',url);
    scene.clear();arm(false);buttons();
    pin=-1;rows=[];load.hidden=false;
    root.classList.add('hcf-building');
    $('.hcf-load progress').hidden=false;$('.hcf-load button').hidden=true;
    headline.textContent='';watch.textContent='';note.textContent='';
    $('.program-size').textContent=fmt(model.bytes)+' B';
    $('.hcf-stats').textContent='NeRF Synthetic · Lego · '+model.rank+' CP';
    $('.hcf-effect').textContent='Δs —';
    $('.hcf-angle').textContent='';
    showProgress('decode',0);
    try{
      const program=await verify(id+'.py',manifest,signal);
      if(signal.aborted||token!==serial||!root.isConnected)return;
      const w=worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      w.onerror=e=>{if(token===serial)error(Error(e.message||'Field worker'))};
      w.onmessage=({data})=>{
        if(signal.aborted||token!==serial||!root.isConnected)return;
        if(data.phase==='error'){error(Error(data.reason));return}
        if(data.phase!=='ready'){showProgress(data.phase,data.p,data.v,data.f);return}
        w.terminate();worker=null;
        try{
          model=data.m;
          const nv=data.positions.length/3,nf=data.faces.length/3;
          scene.setModel(data);
          task=sampleTask(model,t);
          task.sample=scene.sample;runner=new Runner(task);
          listing();source.set(model,task,{program,'renderer.py':renderer,'render.py':render});
          guide($('.hcf-guide'),t,model,stats,choose);
          index.max=slider.max=model.rank-1;
          busy=false;arm(true);
          root.dataset.vertices=nv;root.dataset.triangles=nf;
          root.classList.remove('hcf-building');
          $('.hcf-stats').textContent='Lego · '+fmt(nv)+t(' vertices · ',' 顶点 · ')+fmt(nf)+
            t(' triangles · ',' 三角形 · ')+model.rank+' CP · '+stats[id].mean.toFixed(3)+' dB';
          load.hidden=true;
          finish();viewTo(layer);modeTo(mode);
          if(mode==='trace')scroll.scrollTop=scroll.scrollHeight;
        }catch(e){error(e)}
      };
      w.postMessage({id,raw:program[0]});
    }catch(e){if(token===serial)error(e)}
  }
  change.onclick=run;
  step.onclick=()=>{
    stop();modeTo('trace');pin=-1;if(runner.done)begin();
    runner.step();display(true);
  };
  reset.onclick=()=>{
    stop();scene.reset(true);task.preferred=null;pin=-1;
    modeTo('trace');viewTo(0);finish();scroll.scrollTop=scroll.scrollHeight;
  };
  slider.oninput=()=>selectTerm(slider.value);
  index.onchange=()=>selectTerm(index.value);
  auto.onclick=()=>selectTerm(null);
  $('.hcf-camera').onclick=()=>{scene.reset();finish()};
  $('.hcf-load button').onclick=()=>choose(budget.value);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'codefield'}));
  for(const b of layersUI)b.onclick=()=>viewTo(Number(b.dataset.layer));
  for(const b of modes)b.onclick=()=>{stop();modeTo(b.dataset.mode)};
  const expand=$('.enlarge');
  expand.onclick=()=>{
    const on=root.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    expand.setAttribute('aria-label',on?t('Shrink demo','退出放大'):t('Expand demo','放大实验'));
    scene.resize();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&root.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    serial++;clearTimeout(timer);worker?.terminate();
  },{once:true});
  arm(false);buttons();
  for(const m of ladder)budget.add(new Option(budgetName(m)+' · '+fmt(m.bytes)+' B',m.id));
  budget.disabled=true;
  manifest=await (await request('manifest.json',signal)).json();
  if(manifest.revision!==revision)throw Error('Wrong revision');
  const csv=await verify('psnr.csv',manifest,signal);
  stats=scores(csv[0]);
  renderer=await verify('renderer.py',manifest,signal);
  render=await verify('render.py',manifest,signal);
  if(signal.aborted)return;
  budget.disabled=false;
  budget.onchange=()=>choose(budget.value);
  await choose(new URL(location.href).searchParams.get('budget'));
}
