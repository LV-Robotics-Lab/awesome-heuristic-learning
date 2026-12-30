import {tracePanel} from '../trace-panel.js';
import {viewer} from './scene.js';
import {program,evaluate,root} from './program.js';
import {originals,explain} from './source.js';

const first=918240600,last=918240799,example=918240612;
const groups=['full','dense','center'];
// Historical disagreement selects the input only. The worker never sees
// these groups, the old verdicts or any part of the comparison reports.
const presets=[
  ['pair',[['full',918240612],['dense',918240612]]],
  ['published',[['center',918240604],['center',918240722],['full',918240696],
    ['dense',918240604],['dense',918240658],['dense',918240663],['dense',918240760],['dense',918240774]]],
  ['native',[['dense',918240672]]]
];
function shortcuts(menu,t){
  const label={
    pair:t('Featured pair','示例双局'),
    published:t('Chrome ≠ published · 8','Chrome 与作者记录不同 · 8'),
    native:t('Chrome ≠ native · 1','Chrome 与原生复跑不同 · 1')
  };
  const titles={full:t('Full','全台'),center:t('Center','中心'),dense:t('Dense','密集')};
  for(const [id,rows] of presets){
    const section=document.createElement('optgroup');
    section.dataset.kind=id;section.label=label[id];
    for(const [key,n] of rows)section.append(new Option(titles[key]+' · '+n,id+'/'+key+'/'+n));
    menu.append(section);
  }
  menu.title=t('Layout, featured shots and measured differences','布局、示例击球与实测差异');
}
const asset=path=>new URL(path,import.meta.url);
const hit=e=>e?.state.contacts?.some(([a,b])=>a==='tip'&&b==='orb0');
const ended=e=>e?.kind==='done'||e?.kind==='unreachable';
function style(){
  if(document.querySelector('link[data-billiards]'))return;
  const link=document.createElement('link');
  link.dataset.billiards='';link.rel='stylesheet';link.href=asset('style.css');document.head.append(link);
}
function markup(svg,t){
  return '<div class="bench billiards"><div class="stage"><div class="stage-head">'+
    '<strong class="bill-title">'+t('Panda billiards','Panda 台球')+'</strong>'+
    '<select class="bill-group" aria-label="'+t('Table layout and comparison runs','球桌布局与对照测试')+'">'+
      '<option value="full">'+t('Full · 2 yellow','全台 · 2 黄球')+'</option>'+
      '<option value="dense">'+t('Dense · 5 yellow','密集 · 5 黄球')+'</option>'+
      '<option value="center">'+t('Center · 2 yellow','中心 · 2 黄球')+'</option>'+
    '</select><div class="bill-seed"><button aria-label="'+t('Previous seed','上一个种子')+'">'+svg('left')+'</button>'+
      '<input type="number" inputmode="numeric" min="'+first+'" max="'+last+'" step="1" aria-label="'+t('Seed','种子')+'" title="'+
      t('Seed','种子')+' 918240600–918240799"><button aria-label="'+t('Next seed','下一个种子')+'">'+svg('right')+'</button></div></div>'+
    '<div class="viewport bill-screen"><canvas class="bill-gl"></canvas><canvas class="bill-layer"></canvas>'+
      '<span class="bill-view-label"></span><select class="bill-camera" aria-label="'+t('View','视角')+'">'+
        '<option value="auto">'+t('Auto','自动')+'</option><option value="rgb">'+t('Raw RGB','原始 RGB')+'</option>'+
        '<option value="wide">'+t('Wide','全景')+'</option><option value="top">'+t('Top','俯视')+'</option>'+
        '<option value="follow">'+t('Follow','跟随')+'</option><option value="orbit">'+t('Orbit','环绕')+'</option>'+
      '</select><div class="bill-feedback" hidden tabindex="0" role="img"><label>τ</label>'+('<span><i></i></span>'.repeat(7))+
      '<label>N·m</label><pre></pre></div><div class="bill-metric"><small></small><b></b></div>'+
      '<div class="bill-status" role="status"></div><div class="bill-verdict" aria-live="polite"></div></div>'+
    '<div class="measure"><span class="elapsed"></span><select class="bill-history" aria-label="'+t('Review events','回看事件')+'"></select>'+
      '<button class="bill-strike">'+t('To strike','到击球')+'</button><button class="bill-end">'+t('Run to end','运行到结束')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size">4,494 B</span><div class="version"><button data-version="trace">'+t('Live trace','逐行执行')+'</button>'+
      '<button data-version="guide">'+t('Explain','讲解')+'</button><button data-version="raw">'+t('Original','原始代码')+'</button></div></div>'+
      '<div class="scrollcode"><div class="listing"></div><div class="bill-guide" hidden></div><div class="bill-original" hidden></div></div>'+
      '<div class="watch"><span></span><output></output><button class="bill-link"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button><button class="step">'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','运行速度')+'">'+
        '<option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option>'+
        '<option value="2">2×</option><option value="4">4×</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb">'+
      t('The layout menu includes the featured pair and nine runs with differing verdicts. The policy sees a single RGB image. Joint feedback drives the arm with a fixed cue.',
        '布局菜单含两次示例击球及 9 局判定不同的对照。策略只看一张 RGB 图，机械臂通过关节反馈执行击球，球杆刚性固定。')+
    '</span></div><span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+root+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}

export function mount({panel,signal,svg,tr:t,pretty}){
  style();panel.innerHTML=markup(svg,t);
  const $=sel=>panel.querySelector(sel),all=sel=>[...panel.querySelectorAll(sel)];
  const screen=$('.bill-screen'),bench=$('.bench'),status=$('.bill-status'),view=$('.bill-camera');
  const group=$('.bill-group'),seed=$('.bill-seed input'),previous=$('.bill-seed button'),next=$('.bill-seed button:last-child');
  const metric=$('.bill-metric'),feedback=$('.bill-feedback'),bars=all('.bill-feedback i');
  const scroll=$('.scrollcode'),versions=all('[data-version]'),history=$('.bill-history');
  const run=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select');
  const strike=$('.bill-strike'),end=$('.bill-end'),enlarge=$('.enlarge');
  const params=new URL(location.href).searchParams,motion=matchMedia('(prefers-reduced-motion: reduce)');
  shortcuts(group,t);
  const initial=Number(params.get('seed'));
  group.value=groups.includes(params.get('group'))?params.get('group'):'full';
  seed.value=Number.isInteger(initial)&&initial>=first&&initial<=last?initial:example;
  const lines=program(t),lineFor=Object.fromEntries(lines.map(l=>[l.id,l]));
  const guide=explain($('.bill-guide'),t,lines);
  const raw=originals($('.bill-original'),t,signal);
  const rows=lines.map(l=>{
    const row=document.createElement('div');
    row.innerHTML='<button class="statement"><b>'+(l.index+1)+'</b><code></code></button><p hidden></p>';
    row.querySelector('code').append(pretty(l.statement));
    row.querySelector('p').textContent=l.note;
    row.querySelector('button').onclick=()=>select(l.index);
    $('.listing').append(row);return row;
  });
  const trace=tracePanel(scroll,t,select,{signal,note:t(
    'Select a visit to return to its image or pose. › follows calls. × counts entries since the last stop. R[n] shows recursion depth. MuJoCo groups engine calls. A physics stop can include many 0.5 ms ticks.',
    '选择执行记录可回看图像或姿态。› 表示调用关系，× 表示上次停顿后进入函数的次数。R[n] 表示递归深度。MuJoCo 汇总引擎调用，单次显示可能包含多个 0.5 毫秒的物理步。')});
  const camera=viewer(screen,t,signal,()=>{view.value='orbit'});
  const worker=new Worker(asset('worker.js'),{type:'module'});
  let ready=false,started=false,error='',session=0;
  let events=[],cursor=-1,pin=-1,mode='trace',playing=!motion.matches;
  let timer,pending=false,held,manual=false,jump='',sent=0;
  const current=()=>events[cursor];
  const review=()=>cursor<events.length-1;
  const open=()=>ready&&started&&!error&&!signal.aborted;
  const options=new Map();
  const wave=new Option('','');
  function controls(){
    const e=current(),locked=!open(),done=ended(e);
    const key=playing?'pause':done?'reset':'play';
    if(run.dataset.icon!==key){
      run.dataset.icon=key;
      run.innerHTML=svg(key)+'<span>'+(playing?t('Pause','暂停'):done?t('Rerun','再运行'):t('Run','运行'))+'</span>';
    }
    run.disabled=!!error||!!jump||locked&&!playing;
    step.disabled=locked||!!jump||done||manual;
    const stepText=review()?t('Next visit','下一记录'):t('Step','单步');
    if(step.querySelector('span').textContent!==stepText)step.querySelector('span').textContent=stepText;
    step.title=review()?t('Review the next retained visit','回看下一条执行记录'):t('One expression or one 0.5 ms tick','一个表达式或一个 0.5 毫秒物理步');
    reset.disabled=locked;
    end.disabled=locked||!!jump||done;
    strike.disabled=locked||!!jump||!!hit(e)||done;
    history.disabled=locked||!!jump;
    previous.disabled=+seed.value<=first;next.disabled=+seed.value>=last;
    status.hidden=!locked;
    const message=error?t('Could not load or run the program. Reload to retry.','无法载入或执行程序。请刷新重试。'):
      !ready?t('Loading Python, MuJoCo and the original files…','正在加载 Python、MuJoCo 与原始代码…'):t('Setting up the table…','正在摆球…');
    status.textContent=locked?message:'';status.title=error;
    $('.runstate').textContent=error?t('Unavailable','不可用'):locked?t('Loading…','加载中…'):
      jump?t('Computing…','计算中…'):review()?t('Reviewing','回看中'):done?t('Complete','已完成'):
      playing?t('Running','执行中'):t('Paused','已暂停');
    bench.dataset.operation=e?.id||'loading';bench.dataset.position=cursor+1;
    bench.dataset.tick=e?.state.step||0;
    bench.dataset.mode=mode;
  }
  function reveal(node){
    if(!node||trace.expanded)return;
    const a=node.getBoundingClientRect(),b=scroll.getBoundingClientRect();
    if(a.top<b.top+2||a.bottom>b.bottom-2)scroll.scrollTop+=a.top-b.top-scroll.clientHeight*.36;
  }
  function drawFeedback(e){
    feedback.hidden=!e?.ctrl||view.value==='rgb';
    if(feedback.hidden)return;
    bars.forEach((bar,i)=>{
      const value=Math.max(-1,Math.min(1,e.ctrl[i]/(i<4?87:12)));
      bar.style.height=Math.abs(value)*50+'%';
      bar.style.top=Math.min(50,50-50*value)+'%';
      bar.classList.toggle('bill-negative',value<0);
    });
    feedback.querySelector('pre').textContent=e.cue;
    feedback.setAttribute('aria-label',t('Joint commands and measurements','关节指令及测量值')+' · '+e.cue);
  }
  function display(follow=false){
    const e=current(),active=e?.line??-1,selected=pin===-1?active:pin,row=lines[selected];
    const ops=events.slice(0,cursor+1),visited=lines.map(()=>0),values=[];
    for(const op of ops){visited[op.line]=session;values[op.line]=op.value}
    versions.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.version===mode)));
    $('.listing').hidden=mode!=='trace';$('.bill-guide').hidden=mode!=='guide';$('.bill-original').hidden=mode!=='raw';
    rows.forEach((item,i)=>{
      item.classList.toggle('on',i===active);item.classList.toggle('bill-pin',i===pin);
      item.querySelector('p').hidden=i!==pin;
      item.querySelector('button').setAttribute('aria-expanded',String(i===pin));
      guide[i].classList.toggle('bill-here',i===selected);
    });
    const label='#'+(cursor+1);
    trace.paint({trace:{seq:e?session:0,label,visited,ops,complete:ended(e)},line:active,values},mode==='trace',rows,pin);
    if(mode==='trace')reveal(rows[selected]);
    raw.position(row,follow);
    const value=values[selected]??(pin>=0?t('Not executed yet','尚未执行'):t('Loading…','加载中…'));
    $('.watch span').textContent=row?'L'+(selected+1):'RGB';
    $('.watch output').textContent=value;$('.watch output').title=value;
    $('.bill-link').textContent=mode==='trace'?(row?row.file.split('/').at(-1)+' L'+row.line:t('Source','源码')):t('Live trace','逐行执行');
    metric.hidden=!e;
    $('.bill-verdict').textContent=ended(e)?e.value:'';
    if(e){
      const s=e.state;
      const trail=[];
      for(let k=cursor;k>=0&&events[k].pose&&s.pose.time-events[k].pose.time<.75;k--)trail.push(events[k].pose);
      camera.show(e,s,trail.reverse());
      metric.querySelector('small').textContent=e.title;
      metric.querySelector('b').textContent=e.metric;
      metric.dataset.result=ended(e)?e.ok?'ok':'miss':'';
      metric.title=e.value;
      $('.elapsed').textContent=s.pose.time.toFixed(4)+' s';
      wave.remove();
      if(!options.has(cursor)){
        wave.value=String(cursor);wave.textContent=e.title+' · '+e.step;
        history.add(wave);
      }
      history.value=String(cursor);history.title=history.selectedOptions[0]?.textContent||e.title;
    }else $('.elapsed').textContent='—';
    drawFeedback(e);
    controls();
  }
  function version(next){
    if(next!=='trace')pause();
    mode=next;trace.close();scroll.scrollTop=0;
    display(next==='raw');
  }
  versions.forEach(btn=>btn.onclick=()=>version(btn.dataset.version));
  $('.bill-link').onclick=()=>version(mode==='trace'?'raw':'trace');
  function pause(){
    clearTimeout(timer);playing=false;manual=false;jump='';controls();
  }
  function select(i,n){
    if(jump)return;
    pause();
    const visit=n??events.findLastIndex(e=>e.line===i);
    if(visit>=0)cursor=visit;
    pin=pin===i&&n==null?-1:i;
    display();
  }
  $('.exec-button').addEventListener('click',()=>{if(trace.expanded&&!jump)pause()},{signal});
  history.onchange=()=>{pause();cursor=Number(history.value);pin=-1;display()};
  view.onchange=()=>{camera.set(view.value);drawFeedback(current())};
  function schedule(){
    clearTimeout(timer);
    if(!playing||pending||!open()||ended(current())||document.hidden)return;
    const e=current(),delay=e.kind==='step'?(e.id==='step'?25:255/Number(speed.value)):450/Number(speed.value);
    const ms=e.id==='step'&&!review()?Math.max(0,delay-(performance.now()-sent)):delay;
    timer=setTimeout(advance,ms);
  }
  speed.onchange=schedule;
  function add(packet){
    const e=evaluate(packet,events.at(-1)?.state||{},t,lineFor);
    const i=events.length;
    if(e.id!=='step'||e.step===e.state.steps){
      const title=e.kind==='step'?e.metric+' · '+e.time.toFixed(4)+' s':e.title;
      const option=new Option((i+1)+' · '+title,String(i));
      history.add(option);options.set(i,option);
    }
    events.push(e);
  }
  function accept(packet){
    for(const e of packet.events)add(e);
    cursor=events.length-1;manual=false;
    if(ended(current())){playing=false;jump=''}
    if(jump==='strike'&&hit(current()))jump='';
    if(jump){advance();return}
    display();schedule();
  }
  function advance(){
    clearTimeout(timer);
    if(!open())return;
    pin=-1;
    if(review()){
      if(jump==='strike'){
        const found=events.findIndex(hit);
        cursor=found>=0?found:events.length-1;
      }else cursor=jump?events.length-1:cursor+1;
      manual=false;
      if(ended(current())){playing=false;jump=''}
      if(jump==='strike'&&hit(current()))jump='';
      display();
      if(!jump){schedule();return}
    }
    if(pending||ended(current()))return;
    if(held){const packet=held;held=null;accept(packet);return}
    pending=true;sent=performance.now();
    const batch=manual?1:Math.max(1,Math.round(50*Number(speed.value)));
    worker.postMessage({session,action:jump||'step',batch});controls();
  }
  function prepare(){
    clearTimeout(timer);session++;started=false;pending=false;held=null;manual=false;jump='';
    events=[];cursor=-1;pin=-1;
    options.clear();history.replaceChildren();scroll.scrollTop=0;
    if(ready&&!error)worker.postMessage({session,action:'start',group:group.value,seed:Number(seed.value)});
    display();
  }
  function failure(message){
    if(signal.aborted)return;
    error=message||'Worker error';pause();worker.terminate();console.error('Billiards',error);
  }
  worker.onmessage=({data:q})=>{
    if(signal.aborted||error)return;
    if(q.type==='error'){failure(q.message);return}
    if(q.type==='ready'){
      raw.load(q.sources);ready=true;prepare();return;
    }
    if(q.session!==session)return;
    if(q.type==='start'){
      started=true;camera.start(q);
      add({kind:'layout',source:85,owner:['layout'],calls:q.calls,low:q.low,pose:q.pose,seed:q.seed,group:q.group});
      cursor=0;display();schedule();return;
    }
    if(q.type==='events'){
      pending=false;
      if(!playing&&!manual&&!jump||review()&&!jump){held=q;controls();return}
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
    if(ended(current())){prepare();return}
    controls();advance();
  };
  step.onclick=()=>{activate();pause();manual=true;advance();controls()};
  reset.onclick=()=>{pause();prepare()};
  function fast(action){activate();pause();jump=action;advance();controls()}
  strike.onclick=()=>fast('strike');end.onclick=()=>fast('finish');
  function choose(number){
    if(error)return;
    seed.value=Math.max(first,Math.min(last,Math.round(Number(number)||example)));
    const url=new URL(location.href);
    url.searchParams.set('group',group.value);url.searchParams.set('seed',seed.value);
    window.history.replaceState(null,'',url);
    if(!motion.matches&&ended(current())&&mode!=='guide')playing=true;
    prepare();
  }
  group.onchange=()=>{
    const [,key,n]=group.value.split('/');
    if(key)group.value=key;
    choose(n||seed.value);
  };
  seed.onchange=()=>choose(seed.value);
  seed.onkeydown=e=>{if(e.key==='Enter'){seed.blur();e.preventDefault()}};
  previous.onclick=()=>choose(Number(seed.value)-1);next.onclick=()=>choose(Number(seed.value)+1);
  function expand(on){
    bench.classList.toggle('expanded',on);document.body.classList.toggle('big-lab',on);
    const label=on?t('Exit full screen','退出全屏'):t('Full screen','全屏');
    enlarge.title=label;enlarge.setAttribute('aria-label',label);enlarge.setAttribute('aria-pressed',String(on));
    enlarge.innerHTML=svg('expand');
    if(mode==='trace')reveal(rows[current()?.line]);
  }
  enlarge.onclick=()=>expand(!bench.classList.contains('expanded'));expand(false);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bench.classList.contains('expanded'))expand(false)},{signal});
  document.addEventListener('visibilitychange',schedule,{signal});
  $('.notes').hidden=!window.catalog?.entries?.some(e=>e.id==='billiards');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'billiards'}));
  signal.addEventListener('abort',()=>{worker.terminate();clearTimeout(timer)},{once:true});
  prepare();worker.postMessage({action:'boot'});
}
