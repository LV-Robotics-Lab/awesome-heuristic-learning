import {tracePanel} from '../trace-panel.js?v=survey4';

export function tag(parent,name,cls,text){
  const el=document.createElement(name);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  parent.append(el);
  return el;
}
function css(url){
  if([...document.styleSheets].some(x=>x.href===url.href)||[...document.querySelectorAll('link')].some(x=>x.href===url.href))return;
  const link=document.createElement('link');link.rel='stylesheet';link.href=url;document.head.append(link);
}
function layout(t,svg,s){
  return '<div class="bench rv-bench '+s.id+'">'+
    '<div class="stage"><div class="stage-head">'+s.top+'</div>'+
      '<div class="rv-main">'+s.html+'<div class="rv-wait" role="status"></div></div>'+
      '<div class="measure"><button class="rv-prev" title="'+t('Previous computed step','回到上一计算步骤')+'">'+svg('left')+'</button>'+
      '<output class="rv-count">—</output><input class="rv-seek" type="range" min="0" value="0" max="0" aria-label="'+t('Review computed steps','回看已执行步骤')+'">'+
      '<button class="rv-end">'+t('Run to end','运行到结束')+svg('right')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size"></span><div class="version">'+
      [['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['raw',t('Original','原始代码')]].map(([key,name])=>
        '<button data-version="'+key+'">'+name+'</button>').join('')+'</div></div>'+
      '<div class="scrollcode"><div class="listing"></div><div class="rv-guide" hidden></div>'+
        '<div class="rv-raw" hidden><div class="rv-rawbar"><select aria-label="'+t('Source file','源文件')+'"></select>'+
        '<a target="_blank" rel="noopener noreferrer">'+t('Open source','打开源码')+' ↗</a></div><pre></pre></div></div>'+
      '<div class="watch"><span></span><output></output><button class="rv-location"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
      '<button class="step">'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','运行速度')+'">'+[.25,.5,1,2,4].map(x=>
        '<option value="'+x+'" '+(x===1?'selected':'')+'>'+x+'×</option>').join('')+'</select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb"></span></div>'+
      '<span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+s.link+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}

export function mountFrame({panel,tr,svg},spec){
  css(new URL('./style.css',import.meta.url));css(spec.style);
  panel.innerHTML=layout(tr,svg,spec);
  // The frame can outlive an asset request, even when the experiment can't start.
  panel.querySelector('.notes').onclick=()=>window.dispatchEvent(
    new CustomEvent('notes',{detail:spec.noteId||spec.id}));
}

export function view({panel,signal,svg,tr:t,pretty,...extras},s){
  mountFrame({panel,tr:t,svg},s);
  const $=x=>panel.querySelector(x),all=x=>[...panel.querySelectorAll(x)];
  const bench=$('.bench'),status=$('.rv-wait'),scroll=$('.scrollcode'),area=$('.listing');
  const code=$('.rv-raw'),rawChoice=$('.rv-raw select'),rawText=$('.rv-raw pre'),guide=$('.rv-guide');
  const modeButtons=all('[data-version]'),toggle=$('.toggle'),step=$('.step'),reset=$('.reset');
  const speed=$('.speed select'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const watcher=$('.watch output'),locationButton=$('.rv-location'),resize=$('.enlarge');
  const worker=new Worker(s.worker||new URL(s.id==='novak101'?'./worker.js?v=novak1':'./worker.js?v=anu2',import.meta.url),{type:'module'});
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let session=0,config=null,info,events=[],cursor=-1,pend=false,hold=false,started=false,ready=false,failed=false;
  let mode='trace',intent='',timer=0,marks=[],rows=[],explain=[],catalog=[],rawLines=[],rawKey='',sources={};
  let first=0,landmark=null;
  const trace=tracePanel(scroll,t,(line,i)=>{inspect(first+i)},{signal,python:true,activeCall:true,
    note:s.traceNote||t('Each row is a real stop. Select it to revisit its input, code and output. × counts calls on one path between stops.',
      '每行是实际暂停点。点选可以回看当时的输入、代码和输出。× 统计两次暂停之间同一路径的调用次数。')});
  const here=()=>events[cursor],done=()=>!!here()?.last,review=()=>cursor<events.length-1;
  const active=()=>!failed&&ready&&!!config&&!signal.aborted;
  function wait(msg){status.hidden=!msg;status.textContent=msg}
  function bad(message){
    clearTimeout(timer);pend=false;failed=true;intent='';
    wait(t('Execution stopped. Check the source connection and try again.','执行中止。请检查源码连接后重试。'));
    const p=tag(status,'small','',message);p.title=message;
    const reload=tag(status,'button','',t('Retry','重试'));reload.onclick=()=>location.reload();
    controls();
  }
  function controls(){
    const run=!!intent,lock=!active();
    bench.classList.toggle('playing',run);bench.dataset.done=String(done());
    bench.dataset.cursor=cursor;bench.dataset.mode=mode;
    bench.dataset.ready=String(ready&&!failed);
    const name=run?t('Pause','暂停'):done()?t('Rerun','重新运行'):t('Play','运行');
    toggle.innerHTML=svg(run?'pause':'play')+'<span>'+name+'</span>';
    toggle.setAttribute('aria-label',name);
    step.setAttribute('aria-label',t('Step','单步'));reset.setAttribute('aria-label',t('Reset','重置'));
    prev.setAttribute('aria-label',prev.title);
    toggle.disabled=reset.disabled=lock;step.disabled=lock||done()||pend;
    finish.disabled=lock||done()||intent==='end';prev.disabled=lock||cursor<1;
    seek.disabled=lock||events.length<2;seek.max=Math.max(0,events.length-1);seek.value=Math.max(0,cursor);
    $('.rv-count').textContent=(cursor+1)+' / '+events.length;
    $('.runstate').textContent=failed?t('Error','出错'):!ready?t('Loading','加载中'):!config?t('Edit input','编辑输入'):
      intent==='end'?t('Finishing','运行中'):run?t('Running','运行中'):done()?t('Complete','已完成'):
      review()?t('Review','回看中'):pend?t('Computing','计算中'):cursor<0?t('Ready','就绪'):t('Paused','已暂停');
    resize.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  const actions={
    $,all,t,signal,svg,bench,...extras,
    start(c,auto=true){start(c,auto?'play':'')},
    edit(){clear();scene.paint(null,null);paint()},
    playing:()=>intent==='play',
    pause(){scene.pause?.();intent='';if(pend)hold=true;clearTimeout(timer);controls()},
    check(payload){if(ready)worker.postMessage({type:'check',seq:session,payload})},
    seekTo(f){
      if(!active())return false;
      const hit=events.findIndex(f);
      if(hit>=0){inspect(hit);return true}
      return actions.forwardTo(f);
    },
    forwardTo(f){
      if(!active()||done())return false;
      for(let i=cursor+1;i<events.length;i++){
        if(f(events[i])||events[i].last){inspect(i);return true}
      }
      if(review()){cursor=events.length-1;paint()}
      landmark=f;intent='seek';hold=false;advance();controls();return true;
    },
    findVisit(f){
      for(let i=cursor;i>=first;i--)if(f(events[i])){inspect(i);return true}
      return false;
    },
    detail(key,n){showMode('raw');showRaw(key,n,true)},
    note(text){$('.blurb').textContent=text},
    fail:bad
  };
  const scene=s.bind(actions);
  function showRaw(key,pos,force=false){
    const src=sources[key];
    if(!src)return;
    const changed=key!==rawKey;
    if(changed){
      rawChoice.value=rawKey=key;
      rawText.replaceChildren();rawLines=[];
      const frag=document.createDocumentFragment();
      src.text.split('\n').forEach((v,i)=>{
        const row=tag(frag,'span','rv-srcrow');rawLines[i+1]=row;
        tag(row,'i','',String(i+1));tag(row,'code','',v||' ');
      });
      rawText.append(frag);
    }
    $('.rv-raw a').href=src.link+(pos&&!src.archive?'#L'+pos:'');
    for(const r of rawText.querySelectorAll('.rv-hot'))r.classList.remove('rv-hot');
    if(pos&&rawLines[pos]){
      rawLines[pos].classList.add('rv-hot');
      reveal(rawLines[pos],true);
    }else if(changed||force)scroll.scrollTop=0;
  }
  function build(){
    const definition=scene.program(config);
    const {size,file,lines}=definition;
    catalog=lines;rows=[];explain=[];marks=[];
    $('.program-size').textContent=size;
    const source=sources[file].text.split('\n');
    area.replaceChildren();guide.replaceChildren();
    for(const [pos,title,note,path=file] of lines){
      const i=pos-1,raw=scene.statement?.(pos,path)??(path===file?source:sources[path].text.split('\n'))[i].trim(),row=tag(area,'div','rv-row');
      const n=scene.sourceLine?.(pos,path)??pos;
      rows[i]=row;row.dataset.source=path;row.dataset.pos=pos;row.dataset.number=n;
      const b=tag(row,'button','statement');b.type='button';
      tag(b,'b','',String(n));
      const body=tag(b,'span','rv-statement');
      const label=tag(body,'small','',title);
      const readout=s.cycles?tag(label,'output'):null;
      const code=tag(body,'code');code.append(pretty(raw));code.title=raw;
      const section=tag(guide,'section','');explain[i]=section;
      tag(section,'h4','','L'+n+' · '+title);
      tag(section,'p','',note);
      const link=tag(section,'a','','↗ '+path.split('/').at(-1)+' L'+n);
      link.href=sources[path].link+(sources[path].archive?'':'#L'+n);link.target='_blank';link.rel='noopener noreferrer';
      b.onclick=()=>{
        if(s.cycles&&actions.findVisit(e=>e.pos===pos))return;
        if(!s.cycles&&events.some(e=>e.pos===pos))inspect(events.findLastIndex(e=>e.pos===pos));
        else {actions.pause();showMode('raw');showRaw(path,n,true)}
      };
      marks.push({i,pos,title,row,readout});
    }
    rawChoice.replaceChildren();
    for(const [k,d] of Object.entries(sources))rawChoice.add(new Option(d.title||k,k));
    rawChoice.value=file;rawKey='';scroll.scrollTop=0;
    bench.dataset.file=file;
  }
  function reveal(row,offset=false){
    if(!row||scroll.hidden||trace.expanded)return;
    const v=scroll.getBoundingClientRect(),r=row.getBoundingClientRect();
    const top=v.top+(offset?44:0);
    if(r.top<top||r.bottom>v.bottom-2)scroll.scrollTop+=r.top-v.top-scroll.clientHeight*.36;
  }
  function paint(){
    const e=here(),i=e?e.pos-1:-1;
    if(config)scene.paint(e||null,config);
    const values=[],visited=[],ops=[];
    // Limit continuous programs to the active control cycle. Events in earlier
    // cycles remain accessible through the seek bar with their original state.
    first=0;
    if(s.cycles&&e){first=cursor;while(first>0&&events[first-1].cycle===e.cycle)first--}
    const seq=e?(s.cycles?e.cycle:1):0;
    for(let j=first;j<=cursor;j++){
      const a=events[j],line=a.pos-1;
      values[line]=a.value;visited[line]=seq;
      // pos indexes the compact viewer. The source can be sparse or span files.
      const sourceLine=rows[line].dataset.number;
      ops.push({line,sourceLine,value:a.value,calls:a.calls,owner:a.owner});
    }
    const mark=marks.find(a=>a.i===i);
    for(const {i:k,row,readout} of marks){
      if(readout)readout.textContent=values[k]||'';
      row.classList.toggle('on',k===i);explain[k].classList.toggle('rv-hot',k===i);
      const b=row.querySelector('button');
      b.title=values[k]||t('View this line in Original','查看这行原始代码');
    }
    trace.paint({trace:{seq,label:s.cycles?'#'+seq+' · '+ops.length:'#'+(cursor+1),visited,ops,complete:s.cycles?!!e?.cycleEnd:done()},line:i,values},mode==='trace',rows);
    $('.watch span').textContent=mark?mark.title:t('Output','输出');
    watcher.textContent=watcher.title=e?.value||'—';
    locationButton.textContent=mode==='raw'?t('Trace','执行'):e?'L'+rows[i].dataset.number:t('Source','源码');
    if(mode==='trace')reveal(rows[i]);
    else if(mode==='guide')reveal(explain[i]);
    else if(bench.dataset.file){
      const k=s.followFiles&&e?rows[i].dataset.source:rawChoice.value||bench.dataset.file;
      const original=k===bench.dataset.file&&Number.isInteger(e?.raw)?e.raw:0;
      showRaw(k,k===rows[i]?.dataset.source?Number(rows[i].dataset.number):original);
    }
    controls();
  }
  function showMode(next){
    mode=next;
    for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.version===next));
    area.hidden=mode!=='trace';code.hidden=mode!=='raw';guide.hidden=mode!=='guide';
    trace.close();scroll.scrollTop=0;paint();
  }
  function inspect(i){
    if(i<0||i>=events.length)return;
    actions.pause();scene.resume?.();cursor=i;paint();
  }
  function clear(){
    session++;intent='';started=pend=hold=false;config=null;events=[];cursor=-1;clearTimeout(timer);
  }
  function start(c,action){
    if(!ready||!c)return;
    clear();config=c;intent=action;build();paint();
    if(intent||s.showInitial)advance();
  }
  function schedule(){
    clearTimeout(timer);
    if(done()){intent='';controls();return}
    if(!intent||document.hidden)return;
    const interval=(scene.delay?.()||here()?.delay||s.delay||320)/Number(speed.value);
    timer=setTimeout(advance,intent==='end'||intent==='seek'?0:interval);
  }
  function advance(){
    clearTimeout(timer);
    scene.resume?.();
    if(!active()||pend)return;
    const untilCycle=intent==='play'&&s.cycles&&!scene.byLine?.();
    if(review()){
      cursor=intent==='end'?events.length-1:cursor+1;
      if(untilCycle){
        for(let n=1;n<=(s.cyclesPerFrame||1);n++){
          while(review()&&!here().cycleEnd&&!here().yieldFrame)cursor++;
          if(!review()||here().yieldFrame||n===(s.cyclesPerFrame||1))break;
          cursor++;
        }
      }
      paint();schedule();return;
    }
    if(done()){intent='';controls();return}
    pend=true;
    worker.postMessage({type:started?'next':'start',seq:session,payload:started?null:config,
      untilCycle,cyclesPerFrame:s.cyclesPerFrame||1,count:intent==='seek'&&s.seekChunk?s.seekChunk:intent==='end'||intent==='seek'?s.chunk||48:untilCycle?128:1});
    started=true;controls();
  }
  worker.onmessage=({data:d})=>{
    if(signal.aborted)return;
    try{
      if(d.type==='ready'){
        ready=true;info=d.info;
        sources=scene.files(info);wait('');const c=scene.ready(info);
        landmark=scene.landmark?.();
        start(c,landmark?'seek':reduce?'':'play');return;
      }
      if(d.type==='check'){scene.report?.(d.value);return}
      if(d.seq!=null&&d.seq!==session)return;
      if(d.type==='error'){
        if(ready&&scene.reject?.(d.why,config)){clear();paint();return}
        bad(d.why);return;
      }
      if(d.type!=='batch')return;
      pend=false;
      const follow=!review()&&!hold;hold=false;
      for(const event of d.batch){
        if(!rows[event.pos-1])throw Error('Missing live source L'+event.pos);
        event.value=scene.value(event,config);events.push(event);
        scene.received?.(event,config);
      }
      if(follow){
        cursor=events.length-1;
        if(intent==='seek'&&landmark){
          const hit=d.batch.findIndex(landmark);
          if(hit>=0){cursor=events.length-d.batch.length+hit;intent='';landmark=null}
        }
      }
      if(done())intent='';
      paint();schedule();
    }catch(err){bad(err.message);console.error(err)}
  };
  worker.onerror=e=>bad(e.message||t('The program worker failed.','程序线程遇到错误。'));
  toggle.onclick=()=>{
    if(intent){actions.pause();return}
    if(done()){start(config,'play');return}
    intent='play';hold=false;advance();controls();
  };
  step.onclick=()=>{actions.pause();advance()};
  reset.onclick=()=>start(config,'');
  finish.onclick=()=>{intent='end';hold=false;advance();controls()};
  speed.onchange=()=>{if(intent&&!pend)schedule()};
  seek.oninput=()=>inspect(+seek.value);
  prev.onclick=()=>inspect(cursor-1);
  resize.onclick=()=>{
    const big=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);controls();
  };
  rawChoice.onchange=()=>{actions.pause();showRaw(rawChoice.value,0,true)};
  for(const b of modeButtons)b.onclick=()=>showMode(b.dataset.version);
  locationButton.onclick=()=>{
    if(mode==='raw')return showMode('trace');
    rawChoice.value=bench.dataset.file;showMode('raw');
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&intent&&!pend)schedule()},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)resize.click();
  },{signal});
  signal.addEventListener('abort',()=>{clear();worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  const wanted=new URLSearchParams(location.search).get('view');
  showMode(['guide','raw'].includes(wanted)?wanted:'trace');
  wait(s.loading);actions.note(s.note);
  worker.postMessage({type:'boot',id:s.id,payload:s.boot});
}
