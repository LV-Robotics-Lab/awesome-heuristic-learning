// Speech Commands PCM, waveform, executable Python, feature history and code
// pane share one cursor. A second request invalidates all pending messages.
import {decode} from '../commands/index.js?v=kws';
import {inputs} from '../commands/inputs.js?v=list';
import {verified} from '../upstream.js';
import {tracePanel} from '../trace-panel.js';
import {names,program,describe,source,repo} from './program.js';
import {originals} from './source.js';
import {transport,plot} from './plot.js';

const external=' target="_blank" rel="noopener noreferrer"';
const asset=name=>new URL(name,import.meta.url);
function style(){
  if(document.querySelector('link[data-kws]'))return;
  const el=document.createElement('link');
  el.dataset.kws='';el.rel='stylesheet';el.href=asset('style.css');document.head.append(el);
}
function markup(t,svg){
  return '<div class="bench kws">'+
    '<div class="stage"><div class="stage-head">'+
      '<div class="kw-groups" role="group" aria-label="'+t('Recordings','录音组')+'"><button>A</button><button>B</button></div>'+
      '<button class="kw-open">'+t('Open WAV','选择 WAV')+'</button><input type="file" hidden accept=".wav,audio/wav"></div>'+
    '<div class="viewport kw-view">'+
      '<div class="kw-audio">'+
        '<div><small>'+t('Recording','录音')+'</small><strong class="kw-recording">…</strong></div>'+
        '<button class="kws-listen" disabled></button>'+
        '<div class="kws-track"><canvas class="kws-wave" role="slider" tabindex="0" aria-label="'+t('Audio position','音频播放位置')+
          '" aria-valuemin="0" aria-valuemax="100"></canvas><span class="kws-progress"></span></div><audio preload="metadata" hidden></audio>'+
        '<div><small>'+t('Prediction','预测')+'</small><strong class="kw-guess" aria-live="polite">…</strong></div></div>'+
      '<div class="kw-chart"><div class="kw-chart-head">'+
        '<select class="kw-visited" aria-label="'+t('Inspect an operation','查看已执行的步骤')+'"></select><span class="kw-dims"></span></div>'+
        '<canvas class="kw-plot" tabindex="0" role="img"></canvas><div class="kw-read"><output class="kw-probe"></output>'+
          '<button class="kw-inspect" hidden>'+t('See weight','查看权重')+' →</button></div></div>'+
      '<div class="kw-words" role="group" aria-label="'+t('Choose a recording','选择录音')+'"></div>'+
      '<div class="kw-status" role="alert" hidden><span></span><button>×</button></div></div>'+
    '<div class="measure"><span><small>'+t('Audio','音频')+'</small><b class="elapsed">…</b></span>'+
      '<span><small>'+t('Step','步骤')+'</small><b class="kw-step">0</b></span>'+
      '<button class="kw-finish">'+t('Run to end','运行到结束')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size">6.08 MiB</span><div class="version">'+
      '<button data-version="trace">'+t('Live trace','逐行执行')+'</button><button data-version="guide">'+t('Explain','讲解')+'</button>'+
      '<button data-version="raw">'+t('Original','原始代码')+'</button></div></div>'+
    '<div class="scrollcode"><div class="listing"></div><div class="kw-guide" hidden></div><div class="kw-original" hidden></div></div>'+
    '<div class="watch"><span></span><output></output><button class="kw-link"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
      '<button class="step">'+svg('step')+'<span>'+t('Step line','逐行')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','运行速度')+'">'+
        '<option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option>'+
        '<option value="2">2×</option><option value="trace">'+t('Line by line','逐行慢放')+'</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb">'+
      t('A and B use the same recordings as LotusDecoder. Choose an earlier step to inspect its values. Local WAV files stay in your browser. Use 16 kHz, mono, 16-bit PCM.',
        'A、B 组与 LotusDecoder 共用同一批录音。选择已执行的步骤可回看数值。可打开 16 kHz 单声道、16 位 PCM 的 WAV 文件，音频只在浏览器内处理。')+
      '</span></div><span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+repo+'"'+external+'>'+t('Source','源码')+' ↗</a></span></div>';
}

function explain(root,t,lines){
  root.innerHTML='<h3>'+t('How does the word become a score?','一个词如何转成分数？')+'</h3><p>'+
    t('The original Python classifier runs locally in a worker. It aligns the sound, describes edges in a spectrogram and evaluates a quadratic function. The projection and regression weights were both fitted in closed form. They come from the author’s archive.',
      '浏览器在本地线程中运行原始 Python 分类器。程序先对齐声音，从声谱图中提取边缘特征，再用二次函数评分。投影矩阵和回归权重都有闭式解，二者均来自作者发布的模型。')+'</p><p>'+
    t('A and B are clips on which the 562 B recognizer was correct and incorrect respectively. They say nothing about the result of this classifier. The two “other” clips contain “bed”.',
      'A、B 组分别选自 562 B 识别器答对和答错的录音。本程序会重新计算结果。两段「其他词」录音读的都是 bed。')+'</p><p>'+
    t('The browser wrapper classify runs fit_length and KeywordSpotter.explain, then sorts the scores just like the command line. Each stop follows a real expression. Calls show the Python functions and selected library operations entered at that step. Live trace expands nested operations and uses short variable names. Original shows the exact code and lets you inspect both weight matrices. The plot selector revisits previous outputs. Blue indicates negative values and orange positive ones on signed heatmaps. Unsigned maps run from dark to teal to gold. Choose See weight below a feature or a score to follow that cell into the matrix. Arrow keys move within a plot and Page Up or Page Down changes tiles.',
      '浏览器入口 classify 先调用 fit_length 和 KeywordSpotter.explain，再按原命令行程序排序。每次停顿都在真实运算之后。调用列表记录该步进入的 Python 函数和选定的库操作。逐行执行视图用简短变量名展开嵌套运算。原始代码视图还可查看两组权重矩阵。带符号的热图用蓝色表示负数，橙色表示正数。非负热图从深色经青色变为金色。选择「查看权重」，即可从特征或分数定位到对应的矩阵元素。通过图上方菜单回看各步骤输出，方向键在图内移动，Page Up 或 Page Down 可切换小图。')+'</p><p>'+
    t('The author reports 95.96% class-balanced accuracy on 4,890 Speech Commands v2 test clips. The 24 clips here are a small selection from v0.01.',
      '作者报告在 Speech Commands v2 的 4,890 条测试样本上取得 95.96% 的类别平衡准确率。这里的 24 段录音选自 v0.01，样本和测试集不同。')+'</p><p>'+
    '<a href="https://huggingface.co/datasets/google/speech_commands"'+external+'>Speech Commands v0.01 · Pete Warden / Google</a> · '+
    '<a href="https://creativecommons.org/licenses/by/4.0/"'+external+'>CC BY 4.0</a></p>';
  return lines.map(line=>{
    const item=document.createElement('section');
    const title=document.createElement('h4'),link=document.createElement('a'),note=document.createElement('p');
    title.textContent=(line.index+1)+' · '+line.title+' ';
    link.href=source+'#L'+line.line;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='kws.py L'+line.line+' ↗';title.append(link);
    note.textContent=line.note;item.append(title,note);root.append(item);
    return item;
  });
}

export function mount({panel,signal,svg,tr:t,pretty,speechPicker}){
  style();
  panel.innerHTML=markup(t,svg);
  const $=sel=>panel.querySelector(sel),all=sel=>[...panel.querySelectorAll(sel)];
  $('.stage-head').prepend(speechPicker('kws'));
  const deck=$('.kw-audio'),guess=$('.kw-guess'),recording=$('.kw-recording');
  const player=transport(deck,t,svg,signal);
  const graph=plot($('.kw-plot'),$('.kw-probe'),t,signal,$('.kw-inspect'),(name,row,column)=>{
    version('raw');raw.inspect(name,row,column);
  });
  const scroll=$('.scrollcode'),versions=all('[data-version]'),groups=all('.kw-groups button');
  const history=$('.kw-visited'),run=$('.toggle'),step=$('.step'),reset=$('.reset'),end=$('.kw-finish'),speed=$('.speed select');
  const lines=program(t),lineFor=Object.fromEntries(lines.map(l=>[l.id,l]));
  const guide=explain($('.kw-guide'),t,lines);
  const path=new URL(location.href).searchParams;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let index=Math.max(0,inputs.labels.indexOf(path.get('word'))),group=path.get('set')==='miss'?1:0;
  let desired={index,group},token=0,session=0,pcm,ready=false,started=false,loading=false,broken=false;
  let events=[],cursor=-1,pin=-1,mode='trace',playing=!motion.matches,finishing=false;
  let timer,pending=null,held=null,manual=false;
  const worker=new Worker(asset('worker.js'),{type:'module'});
  const raw=originals($('.kw-original'),t,signal,m=>worker.postMessage(m),graph.mark);
  const rows=lines.map(l=>{
    const r=document.createElement('div');
    r.innerHTML='<button class="statement"><b>'+(l.index+1)+'</b><code></code></button><p hidden></p>';
    r.querySelector('code').append(pretty(l.statement));
    r.querySelector('p').textContent=l.note;
    r.querySelector('button').onclick=()=>select(l.index);
    $('.listing').append(r);return r;
  });
  const trace=tracePanel(scroll,t,select,{signal,note:t(
    'Python reports these calls as each expression runs. › follows a function call and × counts repeated calls. Choose a visit to restore its plot. Step forward to catch up.',
    '这些调用由 Python 在表达式执行时记录。› 表示调用关系，× 表示连续调用次数。点击任意一次调用回看当时的图，再单步前进。')});
  const words=inputs.labels.map((_,i)=>{
    const b=document.createElement('button');
    b.textContent=names(i,t);
    b.onclick=()=>choose(i,desired.group);
    $('.kw-words').append(b);return b;
  });
  const find=kind=>{
    for(let i=cursor;i>=0;i--)if(events[i].kind===kind)return events[i];
  };
  const done=()=>events[cursor]?.kind==='pick',review=()=>cursor<events.length-1;
  const advanceable=()=>ready&&started&&!broken&&!loading;
  function controls(){
    const locked=!advanceable(),atEnd=done(),reviewing=review();
    const key=playing?'pause':atEnd?'reset':'play';
    const label=playing?t('Pause','暂停'):atEnd?t('Rerun','再运行'):t('Run','运行');
    if(run.dataset.icon!==key){
      run.dataset.icon=key;run.innerHTML=svg(key)+'<span>'+label+'</span>';
    }
    run.disabled=broken||finishing||(locked&&!playing);
    step.disabled=locked||finishing||atEnd||manual;
    reset.disabled=broken||!pcm||loading;
    end.disabled=locked||finishing||atEnd;
    end.textContent=finishing?t('Computing…','正在计算…'):t('Run to end','运行到结束');
    history.disabled=!events.length||finishing;
    $('.runstate').textContent=broken?t('Unavailable','加载失败'):loading?t('Loading audio…','读取录音…'):
      !ready?t('Loading Python and model…','正在加载 Python 和模型…'):!started?t('Preparing…','准备中…'):
      finishing?t('Computing…','正在计算…'):reviewing?t('Reviewing','回看中'):atEnd?t('Complete','已完成'):
      playing?t('Running','执行中'):t('Paused','已暂停');
    $('.bench').dataset.operation=events[cursor]?.kind||'input';
    $('.bench').dataset.position=cursor+1;
    $('.bench').dataset.running=String(playing);
    $('.bench').dataset.review=String(reviewing);
  }

  function visible(r){
    if(!r||scroll.hidden)return;
    const a=r.getBoundingClientRect(),b=scroll.getBoundingClientRect();
    if(a.top<b.top+2||a.bottom>b.bottom-3)scroll.scrollTop+=a.top-b.top-scroll.clientHeight*.34;
  }
  function display(){
    const e=events[cursor],line=e?.line??-1,chosen=pin>=0?pin:line,here=lines[chosen];
    const seq=session,ops=events.slice(0,cursor+1),visited=lines.map(()=>0),values=[];
    for(const op of ops){visited[op.line]=seq;values[op.line]=op.value}
    const label='#'+(cursor+1);
    versions.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.version===mode)));
    $('.listing').hidden=mode!=='trace';$('.kw-guide').hidden=mode!=='guide';$('.kw-original').hidden=mode!=='raw';
    rows.forEach((row,i)=>{
      row.classList.toggle('on',i===line);row.classList.toggle('kw-pin',i===pin);
      row.querySelector('p').hidden=i!==pin;
      row.querySelector('button').setAttribute('aria-expanded',String(i===pin));
      guide[i].classList.toggle('kw-here',i===chosen);
    });
    trace.paint({trace:{seq:ops.length?seq:0,label,visited,ops,complete:done()},line,values},mode==='trace',rows,pin);
    if(mode==='trace')visible(rows[chosen]);
    graph(e,find,pcm);
    raw.position(pin>=0?here.line:e?.source,find);
    $('.watch span').textContent=here?(mode==='raw'?'kws.py L'+(pin>=0?here.line:e.source):'L'+(chosen+1)):'PCM';
    const value=values[chosen]??(pin>=0?t('Not executed yet','此处尚未执行'):pcm?pcm.length+' × int16':t('Loading…','加载中…'));
    $('.watch output').textContent=value;
    $('.watch output').title=value;
    const link=$('.kw-link');
    link.textContent=mode==='trace'?(here?'kws.py L'+(pin>=0?here.line:e.source):t('Source','源码')):t('Live trace','逐行执行');
    const picked=!loading&&e?.kind==='pick'?e.data[0]:-1;
    guess.textContent=picked>=0?names(picked,t):'…';
    guess.classList.toggle('kw-miss',picked>=0&&index>=0&&picked!==index);
    guess.title=picked<0?t('Waiting for the final ranking','等待最终排序'):index<0?t('Local audio','本地录音'):
      picked===index?t('Matches the reference','与参考类别相符'):t('Reference class','参考类别')+' · '+names(index,t);
    $('.kw-step').textContent=cursor+1+' / 28';
    const dimensions=e?.shape?.filter((d,i,a)=>a.length===1||i||d!==1).join(' × ')||(pcm?pcm.length+' × int16':'');
    $('.kw-dims').textContent=dimensions;
    history.value=String(cursor);
    const title=(history.selectedOptions[0]?.textContent||'PCM')+' · '+dimensions;
    $('.kw-plot').setAttribute('aria-label',title);history.title=title;
    controls();
  }
  function version(next){
    if(next!=='trace')pause();
    mode=next;trace.close();
    scroll.scrollTop=0;
    display();
  }
  versions.forEach(button=>button.onclick=()=>version(button.dataset.version));
  $('.kw-link').onclick=()=>version(mode==='trace'?'raw':'trace');
  function pause(){
    clearTimeout(timer);playing=false;manual=false;finishing=false;
    controls();
  }
  function select(i,n){
    if(finishing)return;
    pause();
    const hit=n??events.findLastIndex(v=>v.line===i);
    if(hit>=0)cursor=hit;
    pin=pin===i&&n==null?-1:i;
    display();
  }
  history.onchange=()=>{
    pause();pin=-1;cursor=Number(history.value);display();
  };
  function schedule(){
    clearTimeout(timer);
    if(!playing||pending||!advanceable()||done()||document.hidden||signal.aborted)return;
    const ms=speed.value==='trace'?850:260/Number(speed.value);
    timer=setTimeout(()=>advance(),ms);
  }
  speed.onchange=schedule;
  function accept(packet){
    const first=events.length;
    for(const e of packet.events){
      const l=lineFor[e.kind];
      e.line=l.index;e.value=describe(e,t);
      let label=l.title;
      if(e.kind==='grad'||e.kind==='pair')label+=' · '+e.value.split(' · ').slice(0,e.kind==='pair'?2:1).join(' · ');
      history.add(new Option((events.length+1)+' · '+label,String(events.length)));
      events.push(e);
    }
    cursor=finishing?events.length-1:first;
    manual=false;pin=-1;
    if(done()){finishing=false;playing=false}
    display();
    if(finishing)advance();else schedule();
  }
  function advance(){
    clearTimeout(timer);
    if(!advanceable()||signal.aborted)return;
    pin=-1;
    if(review()){
      cursor=finishing?events.length-1:cursor+1;
      manual=false;
      if(done()){playing=false;finishing=false}
      display();
      if(!finishing){schedule();return}
    }
    if(pending||done())return;
    if(held){const packet=held;held=null;accept(packet);return}
    pending=finishing?'finish':'step';
    worker.postMessage({action:pending,session});controls();
  }
  function prepare(){
    clearTimeout(timer);
    ++session;started=false;manual=false;pending=null;held=null;finishing=false;
    events=[];cursor=-1;pin=-1;
    history.replaceChildren(new Option(t('Input waveform','原始波形'),'-1'));
    scroll.scrollTop=0;
    if(ready&&pcm&&!loading&&!broken)worker.postMessage({action:'reset',session,samples:pcm});
    display();
  }
  function alert(text){
    $('.kw-status span').textContent=text;
    $('.kw-status').hidden=!text;
  }
  $('.kw-status button').title=t('Dismiss','关闭');
  $('.kw-status button').onclick=()=>alert('');
  function failure(message){
    broken=true;pause();worker.terminate();
    alert(t('Cannot load or run the program. Reload to retry.','程序加载或执行失败。请刷新重试。'));
    $('.kw-status').title=message;
    console.error('KWS',message);
  }
  worker.onmessage=({data:q})=>{
    if(signal.aborted||broken)return;
    if(q.type==='error'){failure(q.message);return}
    if(q.type==='weight'){raw.received(q);return}
    if(q.type==='ready'){
      ready=true;raw.init(q.raw,q.info);
      if(pcm&&!loading)prepare();else controls();
      return;
    }
    if(q.session!==session)return;
    if(q.type==='start'){started=true;controls();schedule();return}
    if(q.type==='events'){
      pending=null;
      // A pause can race an in-flight step. Keep the completed expression
      // off screen until the user explicitly moves forward again.
      if(!playing&&!manual&&!finishing||review()&&!finishing){held=q;controls();return}
      accept(q);
    }
  };
  worker.onerror=e=>failure(e.message);
  function activate(){
    if(mode==='guide')version('trace');
    pin=-1;
  }
  run.onclick=()=>{
    if(playing){pause();return}
    activate();playing=true;manual=false;
    if(done()){prepare();return}
    controls();advance();
  };
  step.onclick=()=>{activate();pause();manual=true;advance();controls()};
  reset.onclick=()=>{pause();prepare()};
  end.onclick=()=>{activate();pause();finishing=true;advance();controls()};
  function updateURL(){
    const url=new URL(location.href);
    if(index>=0){url.searchParams.set('word',inputs.labels[index])}
    else url.searchParams.delete('word');
    if(index>=0&&group)url.searchParams.set('set','miss');
    else url.searchParams.delete('set');
    // No filename, blob URL or audio bytes in navigation history.
    window.history.replaceState(null,'',url);
  }
  async function choose(i,g,file,initial=false){
    if(broken)return;
    const id=++token;
    desired={index:i,group:g};
    const playNext=playing||(!motion.matches&&done());
    player.pause();loading=true;playing=playNext;alert('');
    clearTimeout(timer);display();
    try{
      const example=file?null:inputs.examples[i+g*12];
      let bytes;
      if(file){
        if(file.size>4000000)throw Error('size');
        bytes=await file.arrayBuffer();
      }else{
        const url=asset('../commands/'+inputs.labels[i]+(g?'-miss':'')+'.wav?v='+example.sha.slice(0,12));
        const res=await fetch(url,{signal});
        if(!res.ok)throw Error('WAV '+res.status);
        bytes=await verified(await res.arrayBuffer(),example.sha);
      }
      if(token!==id||signal.aborted||broken)return;
      const samples=decode(bytes,Infinity);
      index=i;group=g;pcm=samples;loading=false;
      player.set(pcm,bytes);
      deck.dataset.speechWord=inputs.labels[i]||'';deck.dataset.speechSet=i>=0&&g?'miss':'';
      recording.textContent=file?.name??(i===11?example.file.split('/')[0]:names(i,t));
      recording.title=file?.name??example.file;
      $('.elapsed').textContent=(samples.length/16000).toFixed(3)+' s';
      groups.forEach((b,j)=>b.setAttribute('aria-pressed',String(!file&&g===j)));
      words.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      if(!initial)updateURL();
      prepare();
    }catch(e){
      if(token!==id||signal.aborted)return;
      loading=false;desired={index,group};
      alert(file?t('Choose a 16 kHz mono PCM16 WAV up to 4 MB.','请选择不超过 4 MB 的 16 kHz 单声道 PCM16 WAV。'):
        t('Clip unavailable. Try another recording.','音频载入失败，请尝试另一段录音。'));
      if(done())playing=false;
      if(ready&&pcm&&!started)prepare();else{display();schedule()}
    }
  }
  groups.forEach((b,g)=>{b.title=t('Set ','录音组 ')+(g?'B':'A');b.onclick=()=>choose(Math.max(0,desired.index),g)});
  const input=$('.stage-head input');
  $('.kw-open').onclick=()=>input.click();
  input.onchange=()=>{
    const file=input.files[0];input.value='';
    if(file)choose(-1,0,file);
  };
  $('.notes').hidden=!window.catalog?.entries?.some(e=>e.id==='kws');
  $('.notes').onclick=()=>{pause();player.pause();window.dispatchEvent(new CustomEvent('notes',{detail:'kws'}))};
  const expand=$('.enlarge'),bench=$('.bench');
  function size(big){
    bench.classList.toggle('expanded',big);document.body.classList.toggle('big-lab',big);
    expand.title=big?t('Collapse','收起'):t('Expand demo','放大实验');expand.setAttribute('aria-label',expand.title);
  }
  expand.onclick=()=>size(!bench.classList.contains('expanded'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')){e.preventDefault();size(false)}
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearTimeout(timer);player.pause()}else schedule();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();++token;
    document.body.classList.remove('big-lab');
  },{once:true});
  size(false);prepare();choose(index,group,null,true);
}
