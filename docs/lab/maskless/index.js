import {tracePanel} from '../trace-panel.js';
import {program,value} from './program.js';
import {scene,regionsOf} from './scene.js';
import {originals,explain} from './source.js';
import {markup,blurb} from './markup.js';

const url=file=>new URL(file,import.meta.url);
function style(){
  if(document.querySelector('link[data-maskless]'))return;
  const link=document.createElement('link');
  link.dataset.maskless='';link.rel='stylesheet';link.href=url('style.css');document.head.append(link);
}

export function mount({panel,signal,svg,tr:t,pretty}){
  style();panel.innerHTML=markup(svg,t);
  const $=sel=>panel.querySelector(sel),all=sel=>[...panel.querySelectorAll(sel)];
  const bench=$('.bench'),screen=$('.ms-screen'),status=$('.ms-status');
  const clip=$('.ms-clip'),variant=$('.ms-model'),view=$('.ms-view'),history=$('.ms-history');
  const run=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select'),enlarge=$('.enlarge');
  const frame=$('.ms-next'),end=$('.ms-end'),edit=$('.ms-edit'),apply=$('.ms-apply');
  const brushId=$('.ms-class'),size=$('.ms-size'),scroll=$('.scrollcode'),tabs=all('[data-version]');
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),params=new URL(location.href).searchParams;
  clip.value=params.get('maskClip')==='chair'?'chair':'rink';
  variant.value=params.get('maskMode')==='refine'?'refine':'kernel';
  const raw=originals($('.ms-source'),t,signal),camera=scene(screen,t,signal,stroke);
  const trace=tracePanel(scroll,t,select,{signal,note:t(
    'Select a row to review its exact operation and image. › follows calls. × counts observed calls with the same path since the last stop. Each search row covers 11 offsets.',
    '点一行回看该次运算与画面。› 表示调用关系，× 表示上次停顿后同一路径的实测调用次数。每行搜索覆盖 11 个偏移。')});
  const worker=new Worker(url('worker.js'),{type:'module'});
  let session=0,ready=false,error='',info=null,mode='trace',intent=motion.matches?'':'play';
  let snapshot=false,goal=0;
  let events=[],frames=[],waiting=[],pending=false,timer=0,cursor=-1,pin=-1;
  let lines=[],rows=[],guide=[],lookup={},editing=null,custom=null,seed=null;
  const here=()=>events[cursor],review=()=>cursor<events.length-1;
  const open=()=>ready&&info&&!error&&!signal.aborted;
  // After running a whole frame, point to the expression that produced
  // the displayed image. The later padding step stays in the call list.
  function displayed(){
    const e=here();
    if(editing)return null;
    const f=frames[e?.frame||0];
    if(!snapshot||e?.kind!=='previous'||!f)return e;
    if(view.value==='rgb')return events[f.lastByLine[lookup.input.index]]||e;
    if(view.value==='posterior')return f.posterior||e;
    return f.output||events[f.lastByLine[lookup.seed.index]]||e;
  }
  const playing=()=>intent==='play'||intent==='fast';
  function build(){
    lines=program(t,variant.value);
    lookup=Object.fromEntries(lines.map(row=>[row.kind,row]));
    $('.program-size').textContent=variant.value==='refine'?'1,829 B':'1,492 B';
    $('.blurb').innerHTML=blurb(clip.value,t);
    $('.listing').replaceChildren();
    guide=explain($('.ms-reading'),t,lines);
    rows=lines.map(row=>{
      const div=document.createElement('div');
      div.innerHTML='<button class="statement"><b>'+(row.index+1)+'</b><code></code></button><p hidden></p>';
      div.dataset.kind=row.kind;
      div.querySelector('code').append(pretty(row.statement));
      div.querySelector('p').textContent=row.note;
      div.firstChild.onclick=()=>select(row.index);
      $('.listing').append(div);
      return div;
    });
  }
  function controls(){
    const locked=!open()||!!editing,done=!!here()?.last,running=playing(),busy=intent==='step'||intent==='frame';
    const icon=running?'pause':done?'reset':'play';
    if(run.dataset.icon!==icon){
      run.dataset.icon=icon;
      run.innerHTML=svg(icon)+'<span>'+(running?t('Pause','暂停'):done?t('Rerun','再运行'):t('Run','运行'))+'</span>';
    }
    bench.classList.toggle('playing',running);
    run.disabled=!!error||!!editing||locked&&!running;
    step.disabled=frame.disabled=end.disabled=locked||done||busy;
    reset.disabled=locked;
    edit.disabled=locked;
    view.disabled=locked;
    clip.disabled=variant.disabled=!!editing;
    history.disabled=locked||frames.length<2;
    speed.disabled=!!editing;
    $('.ms-view').hidden=edit.hidden=!!editing;
    $('.ms-brushes').hidden=!editing;
    $('.stage>.measure').hidden=!!editing;
    $('.ms-accept').hidden=!editing;
    step.title=review()?t('Review the next measured operation','回看下一项运算'):t('Execute one operation','执行一次运算');
    status.hidden=!!open();
    status.title=error;
    if(!status.hidden)status.textContent=error?
      (error.includes('Camera decode')?t('JPEG pixels vary in this browser. Use Chrome or choose Puck collision.',
        '当前浏览器的 JPEG 解码结果不同。请改用 Chrome 或选择圆盘碰撞。'):
        t('The program could not load or run. Reload to retry.','程序加载或运行失败，请刷新重试。')):
      ready?t('Checking input pixels…','正在校验输入像素…'):t('Loading Python and checking tracker source…','正在加载 Python 并核对源码…');
    $('.runstate').textContent=error?t('Unavailable','不可用'):editing?t('Editing','编辑中'):locked?t('Loading…','加载中…'):
      intent==='fast'?t('Computing…','计算中…'):review()?t('Reviewing','回看中'):
      done?t('Complete','已完成'):running||busy?t('Running','执行中'):t('Paused','已暂停');
    bench.dataset.focus=displayed()?.kind||'start';
    bench.dataset.operation=editing?'edit':here()?.kind||'start';
    bench.dataset.position=cursor+1;bench.dataset.frame=editing?0:here()?.frame??0;
    bench.dataset.mode=mode;bench.dataset.edited=String(!!custom);
  }
  function reveal(node){
    if(!node||trace.expanded)return;
    const a=node.getBoundingClientRect(),b=scroll.getBoundingClientRect();
    if(a.top<b.top+2||a.bottom>b.bottom-2)scroll.scrollTop+=a.top-b.top-scroll.clientHeight*.37;
  }
  function draw(){
    if(!open())return;
    const e=displayed(),index=e?.frame||0,f=frames[index];
    const history=[];
    let mask=editing||(!index?info.seed:null),posterior=null;
    if(f.output?.at<=cursor)mask=f.output.mask;
    if(f.posterior?.at<=cursor)posterior=f.posterior;
    if(mask){
      if(editing)history.push(regionsOf(editing,info.width,info.objects));
      else for(let j=Math.max(0,index-11);j<=index;j++)history.push(frames[j].regions);
    }
    camera.show({event:e,frame:f,mask,history,posterior,view:view.value,paint:!!editing,
      brush:{id:Number(brushId.value),radius:Number(size.value)},edited:!!custom});
  }
  function render(follow=false){
    const e=displayed(),active=e?.line??-1,selected=pin<0||editing?active:pin,row=lines[selected];
    const f=frames[e?.frame||0],ops=e?events.slice(f.start,cursor+1):[],visited=[],values=[];
    for(const op of ops){visited[op.line]=e.frame+1;values[op.line]=op.value}
    tabs.forEach(b=>{
      b.disabled=!!editing;
      b.setAttribute('aria-pressed',String(!editing&&b.dataset.version===mode));
    });
    $('.listing').hidden=!!editing||mode!=='trace';
    $('.ms-reading').hidden=!!editing||mode!=='guide';
    $('.ms-source').hidden=!!editing||mode!=='raw';
    $('.ms-drawing').hidden=!editing;
    $('.ms-link').hidden=!!editing;
    rows.forEach((item,i)=>{
      item.classList.toggle('on',i===active);
      item.classList.toggle('ms-pinned',i===pin);
      item.lastChild.hidden=i!==pin;
      item.firstChild.setAttribute('aria-expanded',String(i===pin));
      guide[i].classList.toggle('ms-here',i===selected);
    });
    const label=t('Frame ','第 ')+(e?e.frame+1:1)+t('',' 帧');
    trace.paint({trace:{seq:e?e.frame+1:0,label,visited,ops,complete:here()?.kind==='previous'},
      line:active,values},!editing&&mode==='trace',rows,snapshot?selected:pin);
    if(!editing&&mode==='trace')reveal(rows[selected]);
    const original=selected===active&&e?{...row,source:e.source,span:e.span}:row;
    raw.position(original||lines[0],follow);
    const reading=editing?t('Tracking suspended','跟踪已暂停'):values[selected]??(pin>=0?t('No visit in this frame','本帧未执行'):
      open()?t('Ready to read frame 1','准备读取首帧'):t('Loading…','加载中…'));
    $('.watch span').textContent=editing?t('Frame 1','第 1 帧'):row?'L'+(selected+1):'RGB';
    $('.watch output').textContent=reading;$('.watch output').title=reading;
    $('.ms-link').textContent=mode==='trace'?(row?row.file+' L'+row.source:t('Source','源码')):t('Live trace','逐行执行');
    $('.ms-count').textContent=info?((e?.frame||0)+1)+' / '+info.count:'—';
    history.value=e?.frame||0;
    history.setAttribute('aria-valuetext',label);
    history.style.setProperty('--measured',(100*Math.max(0,frames.length-1)/59)+'%');
    draw();controls();
  }
  function pause(){
    clearTimeout(timer);intent='';controls();
  }
  function version(next){
    if(next!=='trace')pause();
    mode=next;trace.close();scroll.scrollTop=0;render(next==='raw');
  }
  function select(line,n){
    if(editing||!open())return;
    pause();snapshot=false;view.value='auto';
    const f=frames[here()?.frame||0];
    const at=n==null?f.lastByLine[line]:f.start+n;
    if(at!=null)cursor=at;
    pin=pin===line&&n==null?-1:line;
    render();
  }
  tabs.forEach(b=>b.onclick=()=>version(b.dataset.version));
  $('.ms-link').onclick=()=>version(mode==='trace'?'raw':'trace');
  $('.exec-button').addEventListener('click',()=>{if(trace.expanded)pause()},{signal});
  history.oninput=()=>{
    if(!open())return;
    pause();pin=-1;
    const f=frames[Math.min(frames.length-1,Number(history.value))];
    cursor=f.last;snapshot=here()?.kind==='previous';render();
  };
  view.onchange=()=>{
    if(here()?.kind==='previous'){snapshot=true;pin=-1}
    render();
  };
  function record(e){
    const line=lookup[e.kind];
    if(!line||line.source!==e.source)throw Error('Unmapped source location '+e.kind+' '+e.source);
    const at=events.length;
    if(e.kind==='input'&&e.frame)frames.push({index:e.frame,rgb:e.rgb,start:at,lastByLine:[]});
    const f=frames[e.frame];
    if(!f||f.index!==e.frame)throw Error('Frame order mismatch');
    e.at=at;e.line=line.index;e.title=line.title;e.value=value(e,t);
    f.last=f.lastByLine[e.line]=at;
    if(e.visual==='posterior')f.posterior=e;
    if(e.kind==='output'){f.output=e;f.regions=e.regions}
    events.push(e);
  }
  function schedule(){
    clearTimeout(timer);
    if(!intent||pending||!open()||here()?.last||editing||document.hidden)return;
    const e=here();
    let delay=0;
    if(intent==='play'){
      if(!e)delay=440;
      else if(e.frame<2)delay=e.kind==='search'?95:e.kind==='output'||e.kind==='previous'?310:170;
      else delay=e.kind==='previous'?108:80;
    }
    timer=setTimeout(advance,delay/Number(speed.value));
  }
  function advance(){
    clearTimeout(timer);
    if(!intent||!open()||editing||pending||here()?.last)return;
    const from=cursor;
    // Once a user pauses, even a worker reply already in flight stays hidden
    // until resumed. Step always reveals exactly one completed probe.
    while(true){
      if(!review()&&!waiting.length){
        pending=true;
        const tutorial=(here()?.frame??0)<2&&!(here()?.frame===1&&here()?.kind==='previous');
        const single=intent==='step'||intent==='play'&&tutorial;
        worker.postMessage({type:single?'step':'frame',session});
        if(from!==cursor)render();else controls();
        return;
      }
      if(!review())record(waiting.shift());
      cursor++;pin=-1;
      const e=here();
      snapshot=e.kind==='previous'&&intent!=='step';
      if(e.last){intent='';break}
      if(intent==='step'||intent==='frame'&&e.kind==='previous'&&e.frame>=goal){
        intent='';break;
      }
      if(intent==='fast'&&e.kind==='previous')break;
      if(intent==='play'&&(e.frame<2||e.kind==='previous'))break;
    }
    render();schedule();
  }
  function prepare(){
    clearTimeout(timer);session++;info=null;pending=false;waiting=[];pin=-1;
    editing=null;cursor=-1;snapshot=false;events=[];frames=[];scroll.scrollTop=0;
    if(ready&&!error)worker.postMessage({type:'start',session,clip:clip.value,variant:variant.value,labels:custom||undefined});
    render();
  }
  function fail(message){
    if(signal.aborted)return;
    error=message||'Worker error';pause();console.error('Maskless',error);
  }
  worker.onmessage=({data:q})=>{
    if(signal.aborted)return;
    try{
      if(q.session!=null&&q.session!==session)return;
      if(q.type==='error'){fail(q.message);return}
      if(q.type==='ready'){
        raw.load(q.sources);ready=true;prepare();return;
      }
      if(q.type==='start'){
        info=q;camera.load(q);
        if(!custom)seed=q.seed.slice();
        frames=[{index:0,rgb:q.rgb,start:0,last:-1,lastByLine:[],regions:regionsOf(q.seed,q.width,q.objects)}];
        history.max=q.count-1;render();schedule();return;
      }
      if(q.type==='events'){
        pending=false;waiting.push(...q.events);
        if(intent&&!editing&&!document.hidden)advance();else controls();
      }
    }catch(e){fail(String(e))}
  };
  worker.onerror=e=>fail(e.message);
  function launch(next){
    if(mode==='guide')version('trace');
    if(next==='frame')goal=Math.max(1,Math.min((here()?.frame||0)+Number(here()?.kind==='previous'),info.count-1));
    intent=next;pin=-1;
    if(here()?.last){prepare();return}
    advance();controls();
  }
  run.onclick=()=>playing()?pause():launch('play');
  step.onclick=()=>launch('step');
  frame.onclick=()=>launch('frame');
  end.onclick=()=>launch('fast');
  speed.onchange=schedule;
  reset.onclick=()=>{pause();prepare()};
  function change(switching){
    const u=new URL(location.href);
    for(const [key,el,base] of [['maskClip',clip,'rink'],['maskMode',variant,'kernel']])
      if(el.value===base)u.searchParams.delete(key);else u.searchParams.set(key,el.value);
    window.history.replaceState(null,'',u);
    if(switching){seed=custom=null;view.value='auto'}
    if(!ready&&error)return;
    error='';intent=playing()&&!motion.matches?'play':'';
    build();prepare();
  }
  clip.onchange=()=>change(true);variant.onchange=()=>change(false);

  function checkSeed(){
    const valid=Array.from({length:info.objects+1},(_,id)=>editing.includes(id)).every(Boolean);
    let changed=0;
    for(let i=0;i<seed.length;i++)if(editing[i]!==seed[i])changed++;
    $('.ms-drawing h4').textContent=changed.toLocaleString('en-US')+t(' pixels different from the supplied mask',' 个像素与原始标注不同');
    apply.disabled=!valid;
    $('.ms-accept span').textContent=valid?t('First mask','首帧掩码'):t('Keep all IDs','请保留所有标签');
  }
  function stroke(a,b){
    if(!editing)return;
    if(a){
      const r=Number(size.value),id=Number(brushId.value),w=info.width,h=info.height;
      const hops=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(r*.5)));
      for(let j=0;j<=hops;j++){
        const x=Math.round(a[0]+(b[0]-a[0])*j/hops),y=Math.round(a[1]+(b[1]-a[1])*j/hops);
        for(let v=Math.max(0,y-r);v<=Math.min(h-1,y+r);v++){
          const d=Math.floor(Math.sqrt(r*r-(y-v)**2));
          editing.fill(id,v*w+Math.max(0,x-d),v*w+Math.min(w,x+d+1));
        }
      }
      checkSeed();
    }
    draw();
  }
  edit.onclick=()=>{
    pause();trace.close();editing=info.seed.slice();scroll.scrollTop=0;
    brushId.replaceChildren(new Option(t('Paint 1','标签 1'),'1'));
    if(info.objects===2)brushId.add(new Option(t('Paint 2','标签 2'),'2'));
    brushId.add(new Option(t('Erase','擦除'),'0'));
    checkSeed();render();
  };
  size.oninput=brushId.onchange=draw;
  $('.ms-revert').onclick=()=>{editing=seed.slice();checkSeed();draw()};
  const cancel=()=>{editing=null;render()};
  $('.ms-cancel').onclick=cancel;
  apply.onclick=()=>{
    custom=editing.every((x,i)=>x===seed[i])?null:editing.slice();
    view.value='auto';prepare();
  };
  function expand(on){
    bench.classList.toggle('expanded',on);document.body.classList.toggle('big-lab',on);
    const label=on?t('Exit full screen','退出全屏'):t('Full screen','全屏');
    enlarge.title=label;enlarge.setAttribute('aria-label',label);enlarge.setAttribute('aria-pressed',String(on));
  }
  enlarge.onclick=()=>expand(!bench.classList.contains('expanded'));expand(false);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(editing)cancel();else if(bench.classList.contains('expanded'))expand(false);
  },{signal});
  // The call viewer deliberately preserves an inspected visit on resize.
  // Keep the result row visible when the stage stacks over the editor.
  const layout=new ResizeObserver(()=>{
    if(mode==='trace'&&!editing)reveal(rows[pin>=0?pin:displayed()?.line]);
  });
  layout.observe(scroll);
  document.addEventListener('visibilitychange',schedule,{signal});
  $('.notes').hidden=!window.catalog?.entries?.some(e=>e.id==='maskless');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'maskless'}));
  signal.addEventListener('abort',()=>{
    layout.disconnect();worker.terminate();clearTimeout(timer);events=[];frames=[];waiting=[];seed=custom=editing=info=null;
  },{once:true});
  build();prepare();worker.postMessage({type:'boot'});
}
