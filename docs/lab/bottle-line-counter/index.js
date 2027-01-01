import {conditions,frames,counter,decodePart,eventLog} from './counter.js';
import {camera} from './camera.js';
import {origin,program} from './program.js';

const asset=file=>new URL(file,import.meta.url);
const safe='target="_blank" rel="noopener noreferrer"';
const key='bottle-line-counter';
export async function mount({panel,signal,svg,tr:t,pretty,imagePicker}){
  const $=s=>panel.querySelector(s);
  const button=(name,text)=>`<button type="button" class="${name}" aria-label="${text}">${svg(name)}<span>${text}</span></button>`;
  const settings=[
    t('Original RGB','原始 RGB'),t('70% light','亮度 70%'),t('Grayscale','灰度'),
    t('Swap red & blue','红蓝互换'),t('Down 8 px','下移 8 px'),t('Down 16 px','下移 16 px'),t('Blur 11 px','模糊 11 px')
  ];
  const views=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['source',t('Original','原始代码')]];
  panel.innerHTML=`<link rel="stylesheet" href="${asset('style.css')}">
  <div class="bench bottle-counter">
    <section class="stage">
      <div class="stage-head">
        <select class="bc-camera" aria-label="${t('Camera input','相机输入')}"></select>
        <output class="elapsed"></output>
      </div>
      <div class="bc-exhibit">
        <div class="bc-score">
          <div><b class="bc-count">0</b> ${t('counted','已过线')}</div>
          <div><b class="bc-visible">0</b> ${t('in view','当前检测')}</div>
          <button class="bc-taps" aria-pressed="false">${t('Show samples','显示采样')}</button>
        </div>
        <div class="bc-shot">
          <canvas class="bc-frame" width="1536" height="576" role="img" aria-label="${t('Bottles passing under a capper, moving right to left across the yellow line','瓶子经过压盖机后从右向左经过黄色计数线')}"></canvas>
          <div class="bc-wait" role="status"><span>${t('Loading camera frames…','加载相机图像…')}</span><button hidden>${t('Retry','重试')}</button></div>
        </div>
        <div class="bc-summary">
          <div class="bc-cards" aria-label="${t('Bottle IDs and crossing times','瓶子编号及过线时刻')}">
            ${Array.from({length:4},()=>'<button class="bc-card" hidden><canvas width="98" height="164"></canvas><span><b></b><output></output></span></button>').join('')}
          </div>
          <span class="bc-empty" hidden>${t('No bottle in view','画面中暂未检测到瓶子')}</span>
        </div>
      </div>
      <div class="measure bc-frame-control">
        <button class="bc-prev" aria-label="${t('Previous camera frame','上一帧')}">‹</button>
        <span class="bc-at">1 / 104</span>
        <button class="bc-next" aria-label="${t('Next camera frame','下一帧')}">›</button>
        <input type="range" aria-label="${t('Camera frame','相机帧')}" value="1" min="1" max="104">
        <button class="bc-jump">${t('Next crossing','下次过线')}</button>
        <button class="bc-end" aria-label="${t('Run to end','运行到底')}">${t('End','末帧')} ›</button>
      </div>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong>
        <button class="bc-rules" title="rules.h">${t('Rules · 96 B','规则 · 96 B')}</button>
        <div class="version" role="group" aria-label="${t('Program view','程序视图')}">
          ${views.map(([v,label],i)=>`<button data-bc-view="${v}" aria-pressed="${!i}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="bc-body">
        <div class="bc-trace">
          <div class="bc-code scrollcode"><div class="listing"></div></div>
          <div class="bc-detail" hidden></div>
        </div>
        <div class="bc-guide" hidden><p class="bc-lead"></p></div>
        <div class="bc-source" hidden>
          <div><select class="bc-files" aria-label="${t('Source file','原始文件')}"></select><a ${safe}>GitHub ↗</a></div>
          <pre tabindex="0"></pre>
        </div>
      </div>
      <div class="watch"><span class="bc-src">core.c</span><output class="bc-amount"></output></div>
    </section>
    <div class="tools">
      <button class="toggle" disabled></button>
      ${button('step',t('Step line','逐行'))}
      ${button('reset',t('Reset','重置'))}
      <label class="speed">
        <select aria-label="${t('Playback speed','播放速度')}">
          <option value=".05">0.05×</option><option value=".2">0.2×</option><option value=".5">0.5×</option>
          <option value="1" selected>1×</option><option value="2">2×</option>
        </select>${svg('down')}
      </label>
      <span class="runstate"></span>
      <button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note bc-note">
    <div>
      ${t('The browser counts bottles from 104 RGB frames. Try grayscale on the same frame, or select a bottle for its track.','浏览器读取 104 帧 RGB 图像并计数。可在同一帧切换灰度，或点击瓶子查看跟踪轨迹。')}
      <small><a href="https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm" ${safe}>Capping machine in action</a> · Work With Sounds / La Fonderie · <a href="https://creativecommons.org/licenses/by/3.0/" ${safe}>CC BY 3.0</a> · <a href="${asset('VIDEO_CREDITS.md')}" ${safe}>${t('Cropped and annotated','裁切及标注')}</a></small>
    </div>
    <span class="references">
      <button class="notes">${t('Project details','项目资料')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" href="${origin}releases/tag/heuristic-v0.1.0" ${safe}>${t('Source','来源')} ↗</a>
    </span>
  </div>`;
  $('.stage-head').prepend(imagePicker(key));
  const shell=$('.bottle-counter'),menu=$('.bc-camera'),speed=$('.speed select');
  const toggle=$('.toggle'),step=$('.step'),slider=$('.bc-frame-control input'),jump=$('.bc-jump');
  const wait=$('.bc-wait'),retry=$('.bc-wait button'),samples=$('.bc-taps');
  conditions.forEach((value,i)=>menu.add(new Option(settings[i],value)));
  const read=async name=>{
    const res=await fetch(asset(name),{signal});
    if(!res.ok)throw Error(name+' '+res.status);
    return res;
  };
  const input=[],history=[];
  let engine,code,parts,wasm,draw,current=0,at=-1,next=0;
  let playing=false,raf=0,due=0,blocked=null,loading=false,want=null,failed=false;
  const query=new URLSearchParams(location.search);
  const initialFrame=Number(query.get('bottleFrame'));
  const jumpToFrame=Number.isInteger(initialFrame)&&initialFrame>=1&&initialFrame<=frames;
  if(conditions.includes(query.get('bottleMode')))menu.value=query.get('bottleMode');
  let show=query.get('bottleSamples')==='1',linkedOp=null,saveTimer;
  if(show){
    samples.setAttribute('aria-pressed','true');
    samples.textContent=t('Hide samples','隐藏采样');
  }
  function address(){
    if(signal.aborted||location.hash!=='#'+key||want!==null||at<0)return;
    const url=new URL(location.href);
    const set=(k,v)=>v===null?url.searchParams.delete(k):url.searchParams.set(k,v);
    set('bottleMode',menu.value==='original'?null:menu.value);
    set('bottleSamples',show?'1':null);
    set('bottleFrame',playing?null:current+1);
    set('bottleOp',playing||at===history[current]?.ops.length-1?null:
      history[current]?.ops[at]?.sourceLine===113?'cross':at+1);
    if(url.href!==location.href)window.history.replaceState(window.history.state,'',url);
  }
  function save(){
    clearTimeout(saveTimer);
    saveTimer=setTimeout(address,100);
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enabled=()=>history[current]!==undefined&&want===null;
  const ended=()=>current===frames-1&&at===history[current]?.ops.length-1;
  function controls(){
    const ready=enabled(),busy=want!==null;
    const label=playing?t('Pause','暂停'):ended()?t('Replay','重播'):t('Run','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    toggle.setAttribute('aria-label',label);
    toggle.disabled=!ready&&!playing;
    step.disabled=!ready||ended();
    $('.reset').disabled=!input.length;
    $('.bc-prev').disabled=!input.length||current===0;
    $('.bc-next').disabled=!input.length||current>=frames-1;
    jump.disabled=!input.length||current>=frames-1;
    $('.bc-end').disabled=!input.length||ended();
    menu.disabled=!engine;
    samples.disabled=!ready;
    slider.disabled=!input.length;
    $('.runstate').textContent=failed?t('Load failed','加载失败'):busy||!input.length?t('Loading','加载中'):
      playing?t('Running','运行中'):ended()?t('Complete','已完成'):t('Paused','已暂停');
    $('.runstate').classList.toggle('running',playing);
    if(!failed){
      wait.hidden=!busy&&input.length>0;
      if(!wait.hidden)$('.bc-wait span').textContent=t('Loading frames ','加载图像 ')+input.length+' / '+frames;
    }
  }
  function calculate(index){
    while(history.length<=index){
      const k=history.length;
      const r=engine.run(input[k],menu.value);
      const records=history.at(-1)?.records.slice()??[];
      for(const box of r.boxes)if(box.ms)records.push({k,box,when:box.ms});
      history.push({...r,...eventLog(r,t),records});
    }
    return history[index];
  }
  function render(k,position=null,automatic=false){
    const frame=calculate(k);
    const index=position??frame.ops.length-1;
    current=k;at=index;
    const op=frame.ops[index];
    const view={...frame,at:index};
    code.paint(view);
    draw({input,mode:menu.value,r:frame,op,previous:history[k-1],show,cycling:automatic});
    shell.dataset.frame=k;
    shell.dataset.op=index;
    shell.dataset.line=op.sourceLine;
    shell.dataset.mode=menu.value;
    $('.bc-count').textContent=op.total;
    $('.bc-visible').textContent=op.found;
    $('.bc-at').textContent=(k+1)+' / '+frames;
    $('.elapsed').textContent=(k/5).toFixed(1)+' s';
    slider.value=String(k+1);
    slider.setAttribute('aria-valuetext',(k+1)+' / '+frames);
    if(!automatic)save();
  }
  function stop(){
    playing=false;cancelAnimationFrame(raf);
    due=0;controls();save();
  }
  function showSelection(k,i){
    stop();want=null;linkedOp=null;code.trace();render(k,i);controls();
  }
  function inspect(entry){
    const frame=history[entry.k];
    if(!frame)return;
    const i=frame.ops.findIndex(o=>o.hit.b===entry.box.id&&o.hit.line===(entry.when?113:119));
    if(i>=0)showSelection(frame.k,i);
  }
  function seek(k){
    stop();code.trace();
    linkedOp=null;want=Math.min(frames-1,Math.max(k,0));
    complete();
  }
  function complete(){
    if(want===null||!input.length)return;
    if(want==='cross'){
      for(let i=current+1;i<input.length;i++){
        const r=calculate(i);
        const pos=r.ops.findIndex(o=>o.sourceLine===113);
        if(pos>=0){want=null;showSelection(i,pos);return}
      }
      if(input.length===frames)want=frames-1;
    }
    if(typeof want==='number'&&want<input.length){
      const target=want;want=null;
      let position=null;
      if(linkedOp!==null){
        const ops=calculate(target).ops;
        const i=linkedOp==='cross'?ops.findIndex(o=>o.sourceLine===113):Number(linkedOp)-1;
        if(Number.isInteger(i)&&i>=0&&i<ops.length)position=i;
        linkedOp=null;
      }
      render(target,position);
      if(playing){due=0;raf=requestAnimationFrame(playback)}
    }
    controls();
  }
  function change(){
    const run=playing;
    if(!engine)return;
    stop();code.trace();
    engine=counter(wasm);history.length=0;linkedOp=null;
    const k=want==='cross'?current:want??current;
    want=k;playing=run;complete();
  }
  function resume(){
    code.trace();
    if(ended())render(0,0);
    playing=true;due=0;controls();save();
    cancelAnimationFrame(raf);raf=requestAnimationFrame(playback);
  }
  function playback(now){
    if(signal.aborted||!playing)return;
    if(now>=due){
      let k=current,i=at+1;
      if(i>=history[k].ops.length){k++;i=0}
      if(k>=frames){stop();return}
      if(k>=input.length){
        want=k;controls();return;
      }
      const r=calculate(k);
      const milliseconds=200/Number(speed.value);
      if(!due||now-due>100)due=now;
      // A scan writes hundreds of readings. The call trace includes every
      // visited branch in order. The live view can group consecutive events
      // inside a single display refresh, but never invents a branch.
      const duration=milliseconds/r.ops.length;
      i=Math.min(r.ops.length-1,i+Math.floor((now-due)/duration));
      const crossing=r.ops.findIndex(e=>e.sourceLine===113);
      if(crossing>=(k===current?at+1:0)&&crossing<i)i=crossing;
      const span=i-(k===current?at+1:0)+1;
      render(k,i,true);
      due+=span*duration;
      if(ended()){stop();return}
    }
    raf=requestAnimationFrame(playback);
  }
  async function load(){
    if(loading)return;
    loading=true;failed=false;retry.hidden=true;controls();
    try{
      if(!engine){
        const [data,files,index]=await Promise.all([
          read('observed.wasm').then(r=>r.arrayBuffer()).then(a=>WebAssembly.compile(a)),
          read('source.json').then(r=>r.json()),read('frames.json').then(r=>r.json())
        ]);
        if(signal.aborted)return;
        wasm=data;engine=counter(wasm);parts=index;
        const rules=Array.from(files['rules.h'].split('={').pop().matchAll(/-?\d+/g),m=>Number(m[0]));
        if(rules.length!==48||engine.rules.some((a,i)=>rules[i]!==a))throw Error('Rule table mismatch');
        code=program({panel,t,signal,pretty,files,pause:stop,pick:i=>showSelection(current,i)});
        draw=camera(panel,t,inspect);
      }
      while(next<parts.length){
        const part=parts[next];
        if(input.length!==part.start)throw Error('Missing camera frames');
        const block=await decodePart(part,await (await read(part.name)).arrayBuffer());
        if(signal.aborted)return;
        input.push(...block);
        next++;
        if(!history.length){
          render(0);
          if(jumpToFrame){
            want=initialFrame-1;
            linkedOp=query.get('bottleOp');
          }else if(!reduce)resume();
        }
        complete();controls();
      }
      if(input.length!==frames)throw Error('Incomplete camera sequence');
    }catch(err){
      if(signal.aborted)return;
      failed=true;stop();wait.hidden=false;retry.hidden=false;
      $('.bc-wait span').textContent=t('Could not load camera input. ','无法加载相机输入。')+err.message;
    }finally{loading=false}
  }
  toggle.onclick=()=>playing?stop():resume();
  step.onclick=()=>{
    stop();code.trace();
    if(at<history[current].ops.length-1)showSelection(current,at+1);
    else if(current+1<input.length)showSelection(current+1,0);
    else seek(current+1);
  };
  $('.bc-prev').onclick=()=>seek(current-1);
  $('.bc-next').onclick=()=>seek(current+1);
  $('.bc-end').onclick=()=>seek(frames-1);
  $('.reset').onclick=()=>seek(0);
  jump.onclick=()=>{stop();code.trace();linkedOp=null;want='cross';complete()};
  samples.onclick=()=>{
    show=!show;samples.setAttribute('aria-pressed',String(show));
    samples.textContent=show?t('Hide samples','隐藏采样'):t('Show samples','显示采样');render(current,at);
  };
  slider.oninput=()=>seek(Number(slider.value)-1);
  menu.onchange=change;retry.onclick=load;
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:key}));
  function expand(){
    const on=shell.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    $('.enlarge').setAttribute('aria-label',on?t('Shrink demo','退出放大'):t('Expand demo','放大实验'));
  }
  $('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&shell.classList.contains('expanded'))expand();
  },{signal});
  signal.addEventListener('abort',()=>{playing=false;clearTimeout(saveTimer);cancelAnimationFrame(raf)},{once:true});
  await load();
}
