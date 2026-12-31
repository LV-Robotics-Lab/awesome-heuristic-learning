import {prepare} from './prepare.js';
import {repo,media,languages} from './guide.js';
import {editor} from './editor.js';
import {scene} from './scene.js';

function layout(t,svg){
  return '<div class="bench ocr" data-state="loading">'+
    '<div class="stage"><div class="stage-head">'+
      '<strong>OCR</strong>'+
      '<select class="oc-example" aria-label="'+t('Image','图片')+'" disabled></select>'+
      '<select class="oc-mode" aria-label="'+t('Task','任务')+'" disabled></select>'+
      '<select class="oc-lang" aria-label="'+t('Language','识别语言')+'" disabled></select>'+
      '<button class="oc-open" disabled>'+t('Open image','打开图片')+'</button>'+
      '<input type="file" accept="image/png,image/jpeg" hidden disabled></div>'+
    '<div class="viewport">'+
      '<form class="oc-print" hidden><input type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="32" aria-label="'+t('Printed text','待印文字')+'" disabled>'+
        '<button type="submit" disabled>'+t('Print & read','印出并识别')+'</button></form>'+
      '<div class="oc-visual"><div class="oc-paper"><canvas class="oc-image" aria-label="'+t('Input pixels and boxes','输入像素和区域框')+'"></canvas></div>'+
        '<div class="oc-text"><div class="oc-meta"><b class="oc-readout"></b><code class="oc-count"></code></div>'+
          '<div class="oc-wait"></div><div class="oc-results"></div><div class="oc-cost" hidden></div></div></div>'+
      '<div class="oc-operation"><select class="oc-history" aria-label="'+t('Inspect an executed operation','查看已经执行的语句')+'" disabled></select>'+
        '<output class="oc-latest"></output></div>'+
      '<canvas class="oc-span" aria-label="'+t('Ink mask and split edges','二值前景与切分位置')+'"></canvas>'+
      '<div class="oc-features"><canvas class="oc-planes" aria-label="'+t('Measured descriptor grids','描述子网格')+'"></canvas>'+
        '<div class="oc-scores"></div><div class="oc-note"></div></div>'+
      '<div class="oc-status" role="status"><progress max="1"></progress><span></span><button hidden>'+t('Retry','重试')+'</button></div>'+
    '</div><div class="measure"><span class="oc-local"></span><span class="oc-dims"></span><span class="oc-edges"></span>'+
      '<button class="oc-end" disabled>'+t('Run to end','运行到结束')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size">797 LOC</span><div class="version">'+
      '<button data-version="trace">'+t('Live trace','逐行执行')+'</button><button data-version="guide">'+t('Explain','讲解')+'</button>'+
      '<button data-version="raw" disabled>'+t('Original','原始代码')+'</button></div></div>'+
    '<div class="scrollcode"><div class="listing"></div><div class="oc-guide" hidden></div><div class="oc-original" hidden></div></div>'+
    '<div class="watch"><span></span><output></output><button class="oc-source-link" disabled></button></div></div>'+
    '<div class="tools"><button class="toggle" disabled></button>'+
      '<button class="step" disabled>'+svg('step')+'<span>'+t('Step line','逐行')+'</span></button>'+
      '<button class="reset" disabled>'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','运行速度')+'">'+
        '<option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option>'+
        '<option value="3">3×</option><option value="trace">'+t('Line by line','逐行慢放')+'</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb">'+
      t('Try a clean print sample, type text or open a local image. Your pixels stay in the browser. Use a still PNG or JPEG up to 8 MiB, 1.5 MP and 2,400 px per side. Select a score to inspect its weights.',
        '可选印刷样图、输入文字或打开本地图片，像素仅在浏览器内处理。支持单帧 PNG 或 JPEG，上限 8 MiB、150 万像素、单边 2,400 像素。点击候选分数可看权重。')+
      '</span></div><span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+repo+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}

// Text is a convenient source of pixels. Only its PNG enters the reader.
async function print(text){
  const canvas=document.createElement('canvas');
  const g=canvas.getContext('2d'),font='44px Arial, sans-serif';
  g.font=font;
  canvas.width=Math.min(2300,Math.max(120,Math.ceil(g.measureText(text).width)+52));
  canvas.height=94;
  g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);
  g.fillStyle='black';g.font=font;g.fillText(text,24,64,canvas.width-48);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  return blob.arrayBuffer();
}

export function mount({panel,signal,tr:t,svg,pretty}){
  if(!document.querySelector('link[data-ocr]')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);css.dataset.ocr='';
    document.head.append(css);
  }
  panel.innerHTML=layout(t,svg);
  const $=s=>panel.querySelector(s);
  const bench=$('.bench'),sample=$('.oc-example'),lang=$('.oc-lang'),mode=$('.oc-mode');
  const file=$('input[type=file]'),open=$('.oc-open'),form=$('.oc-print'),phrase=$('.oc-print input');
  const toggle=$('.toggle'),reset=$('.reset'),step=$('.step'),finish=$('.oc-end'),speed=$('.speed select');
  const visit=$('.oc-history'),overlay=$('.oc-status'),progress=$('progress'),message=$('.oc-status span');
  const skipAnimation=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const invalid=t('Could not read the image. Try a smaller still PNG or JPEG or choose another sample.',
    '无法识别该图片，请尝试较小的单帧 PNG、JPEG 或切换样图。');
  const controls=[sample,mode,lang,open,file,phrase,$('.oc-print button'),$('[data-version=raw]'),$('.oc-source-link')];
  let load,channel,ready=false,playing=false,busy=false,done=false,finishing=false;
  let log=[],cursor=-1,pin=-1,id=0,timer,lastToggle='',local=null,typed='';
  const code=editor(panel,t,pretty,signal,choose,d=>channel?.postMessage({type:'inspect',...d}));
  const paint=scene(panel,t,signal,(name,index)=>{
    change('raw');code.raw.jump(name,index);
  },i=>{
    const row=log[cursor]?.snap.rows[i];
    if(!row)return;
    const found=log.findIndex(e=>e.tag==='kept'&&e.data.row.text===row.text&&
      e.data.row.box.every((v,j)=>v===row.box[j]));
    if(found>=0)choose(-1,found);
  });
  const options=(sel,items)=>sel.replaceChildren(...items.map(([key,en,zh])=>new Option(t(en,zh),key)));
  options(mode,[['page','Page','整页'],['line','Crop','裁剪行'],['detect','Boxes','仅检测']]);
  options(lang,languages);
  sample.add(new Option(t('Mixed print','中英印刷体'),'demo.png'));
  function notice(text,retry=false){
    overlay.hidden=false;message.textContent=text;
    progress.hidden=retry||ready;
    $('.oc-status button').hidden=!retry;
  }
  function update(){
    const review=cursor<log.length-1,ended=done&&!review;
    const state=!ready?'loading':finishing?'finishing':ended?'done':playing?'running':review?'review':'paused';
    bench.dataset.state=state;bench.classList.toggle('playing',playing||finishing);
    bench.dataset.position=String(cursor+1);bench.dataset.operation=log[cursor]?.tag||'';
    bench.dataset.run=String(id);
    const action=playing?'pause':ended?'reset':'play';
    if(action!==lastToggle){
      const label=playing?t('Pause','暂停'):ended?t('Rerun','重跑'):t('Run','运行');
      toggle.innerHTML=svg(action)+'<span>'+label+'</span>';toggle.setAttribute('aria-label',label);
      lastToggle=action;
    }
    toggle.disabled=!(ready&&log.length)||finishing;
    step.disabled=toggle.disabled||ended||(busy&&!review);
    reset.disabled=!ready;
    finish.disabled=toggle.disabled||ended;
    visit.disabled=finishing||log.length<2;
    $('.runstate').textContent=!ready?t('Loading','加载中'):finishing?t('Computing','计算中'):
      ended?(log[cursor]?.data.compact?t('Done · trace capped','完成 · 追踪已截断'):t('Complete','完成')):
      playing?t('Running','运行中'):review?t('Inspecting','查看中'):busy?t('Computing','计算中'):t('Paused','已暂停');
  }
  function redraw(){
    code.draw(log,cursor,pin,id);
    paint(log[cursor]);
    visit.selectedIndex=cursor;
    update();
  }
  function pause(){
    clearTimeout(timer);playing=false;update();
  }
  function schedule(){
    clearTimeout(timer);
    if(!playing||busy||finishing||document.hidden||signal.aborted)return;
    const key=log[cursor]?.tag;
    const ms=key==='trial'?51:key==='update'?29:key==='kept'||key==='path'||key==='input'?315:135;
    timer=setTimeout(next,speed.value==='trace'?720:ms/Number(speed.value));
  }
  function next(){
    if(signal.aborted||finishing)return;
    pin=-1;
    if(code.mode!=='trace')code.switch('trace');
    if(cursor+1<log.length){
      cursor++;
      if(done&&cursor===log.length-1)playing=false;
      redraw();schedule();
    }else if(!done&&!busy){
      busy=true;update();channel.postMessage({type:'next',id});
    }
  }
  function choose(line,n){
    if(finishing)return;
    pause();
    if(code.mode!=='trace')code.switch('trace');
    pin=line;
    const i=n??log.findLastIndex((e,k)=>k<=cursor&&e.line===line);
    if(i>=0)cursor=i;
    redraw();
  }
  function change(next){
    if(next!=='trace')pause();
    code.switch(next);redraw();
  }
  function receive(m){
    if(signal.aborted)return;
    if(m.type==='worker-start'){
      progress.removeAttribute('value');notice(t('Starting isolated Python…','正在启动隔离的 Python 环境…'));
    }else if(m.type==='bad-boot'){
      fail(t('The offline reader could not start in this browser.','此浏览器无法启动离线识别程序。'));
    }else if(m.type==='ready'){
      ready=true;
      const items=media.filter(r=>m.info.samples.includes(r[0])).map(([key,,,a,b])=>[key,a,b]);
      items.push(['typed','Type text…','输入文字…']);
      options(sample,items);
      code.loaded(load.source,m.info);
      controls.forEach(b=>b.disabled=false);
      $('.oc-local').textContent=t('Verified · offline','已校验 · 离线');
      start(!skipAnimation);
    }else if(m.type==='weights')code.raw.weight(m.data);
    else if(m.id===id){
      if(m.type==='events'){
        const atEnd=cursor===log.length-1;
        for(const raw of m.rows){
          const e=code.event(raw,log.at(-1));
          log.push(e);visit.add(new Option(log.length+' · '+e.title,log.length-1));
        }
        busy=false;
        if(atEnd||finishing)cursor=log.length-1;
        if(!finishing){redraw();schedule()}
      }else if(m.type==='done'){
        busy=playing=finishing=false;done=true;
        clearTimeout(timer);redraw();
      }else if(m.type==='invalid'){
        busy=playing=finishing=false;
        clearTimeout(timer);update();notice(invalid);
      }
    }
  }
  async function start(auto){
    if(!ready||signal.aborted)return;
    const current=++id;
    clearTimeout(timer);
    log=[];cursor=pin=-1;done=finishing=false;playing=auto;busy=true;
    visit.replaceChildren();overlay.hidden=true;
    form.hidden=sample.value!=='typed';
    if(code.mode!=='trace'||$('.exec-button').getAttribute('aria-expanded')==='true')code.switch('trace');
    redraw();
    try{
      const buffer=sample.value==='typed'?await print(typed):sample.value==='local'?local:null;
      if(current!==id||signal.aborted)return;
      channel.postMessage({type:'run',id:current,language:lang.value,mode:mode.value,
        sample:buffer?null:sample.value,buffer});
    }catch{
      if(current===id){busy=playing=false;update();notice(invalid)}
    }
  }
  function fail(text){
    if(signal.aborted)return;
    controller?.abort();
    ready=false;controls.forEach(b=>b.disabled=true);
    $('.oc-local').textContent=t('Unavailable','不可用');
    update();notice(text,true);$('.runstate').textContent=t('Load failed','加载失败');
  }
  let controller;
  async function boot(){
    controller?.abort();controller=new AbortController();update();
    const cancel=controller.signal;
    $('.oc-local').textContent=t('Verifying','正在校验');
    notice(t('Checking the release and runtime…','正在校验作者文件与运行环境…'));
    try{
      load=await prepare(cancel,(n,total)=>{
        progress.value=n/total;
        message.textContent=t('Verifying ','正在校验 ')+(n/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB';
      },receive);
      channel=load.port;
    }catch(e){
      if(!cancel.aborted)fail(t('Unable to verify files. ','无法校验资源。')+e.message);
    }
  }
  visit.onchange=()=>choose(-1,Number(visit.value));
  sample.onchange=()=>{
    const item=media.find(r=>r[0]===sample.value);
    if(item){
      lang.value=item[1];mode.value=item[2];
    }else if(sample.value==='typed'){
      typed=phrase.value||t('Room 407','印刷文字');phrase.value=typed;
      lang.value=t('en','cn');mode.value='line';
    }
    if(sample.value!=='local'){
      local=null;sample.querySelector('option[value=local]')?.remove();
    }
    start(!skipAnimation);
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(form.hidden||!ready)return;
    typed=phrase.value;start(!skipAnimation);
  };
  mode.onchange=lang.onchange=()=>start(!skipAnimation);
  open.onclick=()=>{if(!ready)return;pause();file.click()};
  file.onchange=async()=>{
    if(!ready||signal.aborted)return;
    const current=id,f=file.files[0];file.value='';
    if(!f)return;
    let data;
    try{
      if(!f.size||f.size>8*1024*1024)throw Error();
      data=await f.arrayBuffer();
    }catch{data=new ArrayBuffer(0)}
    if(id!==current||signal.aborted||!ready)return;
    if(!sample.querySelector('option[value=local]'))sample.add(new Option(t('Local image','本地图片'),'local'));
    sample.value='local';local=data;start(!skipAnimation);
  };
  toggle.onclick=()=>{
    if(playing){pause();return}
    if(done&&cursor===log.length-1){start(true);return}
    playing=true;pin=-1;update();schedule();
  };
  // The toolbar and the code pane resume the same pending gate.
  step.onclick=()=>{pause();next()};
  speed.onchange=schedule;
  reset.onclick=()=>start(false);
  finish.onclick=()=>{
    if(!ready||finishing)return;
    pause();pin=-1;
    if(code.mode!=='trace')code.switch('trace');
    if(done){cursor=log.length-1;redraw();return}
    finishing=true;busy=true;update();
    channel.postMessage({type:'finish',id});
  };
  code.buttons.forEach(b=>b.onclick=()=>change(b.dataset.version));
  $('.oc-source-link').onclick=()=>change(code.mode==='trace'?'raw':'trace');
  $('.exec-button').addEventListener('click',()=>{if($('.exec-button').getAttribute('aria-expanded')==='true')pause()});
  $('.notes').hidden=!window.catalog?.entries?.some(e=>e.id==='ocr');
  $('.notes').onclick=()=>{pause();window.dispatchEvent(new CustomEvent('notes',{detail:'ocr'}))};
  const expand=$('.enlarge');
  function size(big){
    bench.classList.toggle('expanded',big);document.body.classList.toggle('big-lab',big);
    expand.title=big?t('Collapse','收起'):t('Expand demo','放大实验');expand.setAttribute('aria-label',expand.title);
  }
  expand.onclick=()=>size(!bench.classList.contains('expanded'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')){e.preventDefault();size(false)}
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer);else schedule();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);controller?.abort();id++;local=null;typed='';log=[];
    document.body.classList.remove('big-lab');
  },{once:true});
  $('.oc-status button').onclick=boot;
  size(false);code.switch('guide');redraw();boot();
}
