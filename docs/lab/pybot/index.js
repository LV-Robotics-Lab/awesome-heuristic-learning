import {pythonPanel} from '../trace-panel.js';
// Text input and all intermediate candidates stay in this tab.
const source='https://github.com/huggingface/pybot/blob/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e/bot/';
const nextExample=["hi, i'm Sam","my kettle is full of limescale, how do i get rid of it?","how long does that take","what's my name?"];
const choices=[nextExample[0],'Why is the sky blue?','What is 6 times 7?'];
const outside='target="_blank" rel="noopener noreferrer"';
function explain(line,t){
  if(line<84)return t('The message and conversation memory enter turn().','turn() 接收一条消息和当前对话记忆。');
  if(line<87)return t('Observers update shared facts before any module proposes a reply.','先让观察模块更新共享记忆，此时还没有候选回复。');
  if(line===89)return t('Start two lists for replies and the memory each one would keep.','用两个列表分别保存候选回复和对应的记忆副本。');
  if(line===90)return t('Ask each of the 97 response modules in priority order.','按优先级依次询问 97 个回复模块。');
  if(line===91)return t('Give this module its own copy of the conversation state.','给当前模块一份独立的对话记忆。');
  if([87,88,94,95,110,111].includes(line))return t('Skip a failed module and move to the next.','跳过出错的模块，继续尝试下一个。');
  if(line<96)return t('This module may answer or decline. The input is the same message.','当前模块可以回答或跳过，各模块收到的用户消息相同。');
  if(line<99)return t('Keep a nonempty answer with its source and proposed state.','保存非空回答、提供回答的模块及其记忆副本。');
  if(line===99)return t('Check whether any replies survived.','检查是否有可用的候选回复。');
  if(line===100)return t('One answer wins automatically. With several, the arbiter can choose a lower-priority reply.','只有一条回答时直接采用。有多条时，仲裁器可以选优先级较低的回答。');
  if(line===101)return t('Read the text and module at the chosen index.','读取选中位置的回复及其模块名称。');
  if(line<106)return t('Only the selected module’s changes to memory survive.','只保留选中模块对记忆所做的改动。');
  if(line===106)return t('Use the fixed fallback when no one replies.','所有模块都没有作答时，使用预设的兜底回复。');
  if(line<112)return t('Two final hooks can update memory using the selected reply.','两个后处理模块可以根据选中的回复更新记忆。');
  if(line<116)return t('Store the turn so a later question can refer back to it.','记下本轮问答，后续问题可以引用这段对话。');
  return t('Return the chosen answer, module and all candidate replies.','返回选中的回答、模块名称和全部候选回复。');
}
function tag(name,cls,text){
  const e=document.createElement(name);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  return e;
}
export async function mount({panel,signal,svg,tr:t,pretty}){
  const res=await fetch(new URL('runtime.txt',import.meta.url),{signal});
  if(!res.ok)throw Error('runtime.txt');
  const lines=(await res.text()).trimEnd().split('\n');
  if(signal.aborted)return;
  const submit=t('Send','发送');
  const ask=t('Ask in English','请用英语提问');
  const reset=t('Reset chat','重置对话');
  const step=t('Step line','逐行');
  const inspect=t('Select a line to see what it does.','点击代码行查看注释。');
  const label=t('PyBot uses English rules. Enter a message or choose an example.','PyBot 使用英文规则。输入英文消息，或选择下方示例。');
  const via=t('Reply from','回复模块');
  const $=s=>panel.querySelector(s);
  const btn=(action,label,icon)=>'<button type="button" class="'+action+'" title="'+label+'" aria-label="'+label+'">'+svg(icon)+'<span>'+label+'</span></button>';
  panel.innerHTML=`
  <div class="bench pybot">
    <section class="stage" aria-label="PyBot">
      <div class="stage-head"><strong>PyBot</strong><span class="py-author">Hugging Face</span>
        <span class="py-turns"></span></div>
      <div class="py-feed">
        <div class="py-welcome">
          <h3>${t('Which reply will it choose?','它会选哪条回复？')}</h3>
          <p>${label}</p>
          <div class="py-starters"></div>
          <small>${t('First message loads 26 MB. The conversation stays in this tab.','首条消息需加载 26 MB。对话只保留在当前标签页。')}</small>
        </div>
        <div class="py-history" role="log" aria-label="${t('Chat','对话')}"></div>
        <div class="py-activity" role="status" hidden></div>
        <button class="py-suggest" type="button" hidden></button>
      </div>
      <form class="py-form" autocomplete="off">
        <input type="text" maxlength="320" aria-label="${ask}" placeholder="${ask}…" spellcheck="false" autocomplete="off">
        <button type="submit" aria-label="${submit}" title="${submit}"><span>${submit}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg></button>
      </form>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>turn()</strong>
        <div class="version" role="group" aria-label="${t('Inspect PyBot','查看 PyBot')}">
          <button data-view="trace" aria-pressed="true">${t('Live trace','逐行执行')}</button>
          <button data-view="replies" aria-pressed="false">${t('Candidates','候选回复')} <b>0</b></button>
          <button data-view="file" aria-pressed="false">${t('Original','原始代码')}</button>
        </div>
      </div>
      <div class="py-mid">
        <div class="py-pane py-trace listing" tabindex="0" aria-label="runtime.py · turn()"></div>
        <div class="py-pane py-replies" hidden></div>
        <pre class="py-pane py-file compact" tabindex="0" hidden></pre>
      </div>
      <div class="py-readout"><div><b></b><output></output></div><p></p></div>
    </section>
    <div class="tools">
      <button class="toggle"></button>
      ${btn('step',step,'step')}
      ${btn('reset',reset,'reset')}
      <label class="py-rewind" hidden><span></span><input type="range" min="0" step="1" aria-label="${t('Review line events','查看本轮执行记录')}"></label>
      <span class="runstate"></span>
      ${btn('enlarge',t('Expand demo','放大实验'),'expand')}
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption">${t('The public Python release runs locally. Try asking for your name a few turns later.','本地运行公开发布的 Python 程序。告诉它名字，隔几轮再问一次。')}</div>
    <span class="references">
      <button class="notes">${t('Project details','项目资料')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream original-link" ${outside} href="${source}runtime.py#L82-L116">${t('Source','原始出处')} ↗</a>
    </span>
  </div>`;
  const bench=$('.bench'),feed=$('.py-feed'),messages=$('.py-history'),suggest=$('.py-suggest');
  const input=$('.py-form input'),toggle=$('.toggle'),range=$('.py-rewind input');
  const trace=$('.py-trace'),replies=$('.py-replies'),monitor=$('.py-readout output');
  const busyLabel=$('.py-activity'),state=$('.runstate');
  const views={trace,replies,file:$('.py-file')};
  const buttons=[...panel.querySelectorAll('.version button')];
  const rows=new Map();
  const historyView=pythonPanel($('.py-mid'),t,rows,(i,pos)=>{
    if(!busy)review(pos);
    else inspectLine(i+1);
  });
  const live=[];
  function record(){
    const list=busy?live:events;
    historyView(list,busy?list.length-1:cursor,view==='trace',0,
      t('Turn ','第 ')+(busy?count+1:count)+t('',' 轮'),!!result&&!busy,
      ([line,name,n,idx,seen,paths])=>({owner:'turn',paths,value:name||t('Replies ','候选 ')+n}));
  }
  let worker=null,ready=false,busy=false,hold=false,canPause=true,view='trace';
  let count=0,tutorial=0,events=[],options=[],result=null,cursor=0,current=null,pinned=0;
  let timeout,failed=false,draft='',pending=false,suspended=false;
  const drawTurns=()=>{$('.py-turns').textContent=count?t('Turns','轮数')+'  '+count:t('English','英语')};
  function example(){
    return input.value.trim()||nextExample[tutorial]||choices[0];
  }
  function bottom(){feed.scrollTop=feed.scrollHeight}
  function message(by,body,module){
    const line=tag('div','py-bubble py-'+by);
    line.append(tag('p','',body));
    if(by==='bot'){
      const link=tag('button','py-module',(module||'fallback')+'  ·  '+t('See candidates','查看候选')+' ↗');
      link.title=via+' '+(module||'fallback');
      line.append(link);link.onclick=()=>select('replies');
    }
    messages.append(line);bottom();
  }
  function select(name){
    view=name;record();
    for(const k of Object.keys(views))views[k].hidden=k!==name;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.view===name));
    if(name==='trace')showEvent(current);
    if(name==='replies'){showOptions();showEvent(current)}
    if(name==='file'){
      $('.py-readout b').textContent='runtime.py';monitor.textContent='7d63c7f';
      $('.py-readout p').textContent=t('The original 120 lines. turn() starts on line 82.','原文件共 120 行。主函数 turn() 从第 82 行开始。');
    }
  }
  function showOptions(){
    $('.version b').textContent=current?.[2]||0;
    const n=current?.[2]||0, chosen=current?.[3]??-1;
    const key=count+'-'+n+'-'+chosen;
    if(replies.dataset.list===key)return;
    replies.dataset.list=key;
    const rows=options.slice(0,n);
    replies.replaceChildren();
    replies.append(tag('p','py-intro',n?
      t('The modules run in priority order. If several reply, the arbiter can choose between them.','各模块按优先级依次运行。若有多个候选，仲裁器可以从中选择。'):
      t('Modules can choose to stay silent. Submitted replies appear here.','模块可以不回答。提出的候选回复会显示在这里。')));
    for(const [i,o] of rows.entries()){
      const article=tag('div',i===chosen?'py-entry py-picked':'py-entry');
      const line=tag('div','py-meta');
      const a=tag('a','',o.module+' ↗');
      a.href=source+'modules/'+encodeURIComponent(o.module)+'.py';a.target='_blank';a.rel='noopener noreferrer';
      line.append(a,tag('span','','PRIORITY '+o.priority));
      if(i===chosen)line.append(tag('b','',t('Chosen','被选中')));
      article.append(line,tag('p','',o.reply));replies.append(article);
    }
  }
  function showEvent(ev){
    current=ev;record();
    $('.version b').textContent=ev?.[2]||0;
    if(view==='file')return;
    const [line,name,n,pick,seen]=ev||[82,'',0,-1,0];
    if(view==='trace'){
      for(const [i,node] of rows){
        node.classList.toggle('on',i===line&&ev!=null);
        node.classList.toggle('py-pinned',pinned===i);
      }
      const node=rows.get(line);
      if(node&&!pinned&&ev){
        const y=node.offsetTop-trace.offsetTop;
        if(y<trace.scrollTop+3||y+node.offsetHeight>trace.scrollTop+trace.clientHeight-4)
          trace.scrollTop=Math.max(0,y-trace.clientHeight*.33);
      }
      $('.py-readout b').textContent=ev?t('Line ','第 ')+line+t('',' 行'):t('Input','输入');
      monitor.textContent=name||((ev&&pick>=0)?options[pick]?.module||'':ev?t('Proposals','候选')+'  '+n:'runtime.py');
      monitor.title=pinned?t('Click the line to unpin','再次点击取消固定'):monitor.textContent;
      $('.py-readout p').textContent=pinned?'L'+pinned+' · '+explain(pinned,t):ev?explain(line,t):inspect;
      $('.py-readout').classList.toggle('py-unpin',!!pinned);
    }else{
      $('.py-readout b').textContent=seen+' / 97';
      monitor.textContent=t('modules consulted','已查询模块');
      $('.py-readout p').textContent=pick<0?t('Each reply carries a private copy of memory.','每个候选回答都携带一份独立的记忆副本。'):
        t('The selected module keeps its changes to the conversation.','只有被选中的模块会保留它对对话记忆的修改。');
    }
  }
  // Inspecting a note should not advance the program or replace the
  // current line, module and call path with those of a future visit.
  function inspectLine(i){
    if(busy&&!hold&&canPause&&ready)setHold(true);
    pinned=i;showEvent(current);
  }
  for(let i=82;i<=116;i++){
    const row=tag('div'),b=tag('button','statement'),c=tag('code');
    b.dataset.line=i;b.title=explain(i,t);
    c.append(pretty(lines[i-1]));
    b.append(tag('b','',i),c);row.append(b);trace.append(row);rows.set(i,row);
    b.onclick=()=>inspectLine(pinned===i?0:i);
  }
  $('.py-readout').onclick=()=>{pinned=0;showEvent(current)};
  views.file.textContent=lines.join('\n');
  for(const b of buttons)b.onclick=()=>select(b.dataset.view);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'pybot'}));
  function draw(){
    const label=busy?(hold?t('Resume','继续'):t('Pause','暂停')):failed?t('Retry','重试'):
        input.value.trim()?submit:count&&nextExample[tutorial]?t('Follow up','追问'):t('Try example','试一条');
    toggle.innerHTML=svg(busy&&!hold?'pause':'play')+label;
    toggle.disabled=busy&&(!canPause||!ready);
    $('.step').disabled=busy&&(!canPause||!ready||hold&&!suspended);
    input.disabled=busy;
    $('.py-form button').disabled=busy||!input.value.trim();
    bench.classList.toggle('playing',busy&&!hold);
    $('.py-rewind').hidden=!events.length;
    if(events.length){
      range.max=events.length-1;range.value=cursor;
      $('.py-rewind span').textContent=t('Trace ','记录 ')+(cursor+1)+' / '+events.length;
    }
    state.textContent=busy?(!ready?t('Loading','加载中'):hold?(suspended?t('Paused','暂停'):t('Pausing…','暂停中…')):t('Running','运行中')):
      failed?t('Interrupted','已中断'):events.length&&cursor<events.length-1?t('Review','回看'):t('Ready','就绪');
    drawTurns();
  }
  function announce(text){
    busyLabel.textContent=text;busyLabel.hidden=!text;
    bottom();
  }
  function watchdog(){
    clearTimeout(timeout);
    if(busy&&(!hold||!suspended))timeout=setTimeout(()=>problem(t('The program timed out.','程序运行超时。')),100000);
  }
  function problem(text){
    if(signal.aborted)return;
    worker?.terminate();worker=null;ready=busy=hold=false;
    failed=true;clearTimeout(timeout);
    if(pending)messages.lastElementChild?.remove();
    pending=false;
    input.value=draft;draw();
    announce(text+' '+t('Retry starts a new conversation.','重试会重新开始对话。'));
  }
  function create(){
    const w=worker=new Worker(new URL('./worker.js?v=paths',import.meta.url),{type:'module'});
    w.onmessage=({data:d})=>{
      if(signal.aborted||worker!==w)return;
      if(d.type==='error'){console.warn('PyBot',d.message);problem(t('Could not run PyBot.','PyBot 运行失败。'));return}
      if(d.type==='importing')announce(t('Loading the Python modules…','正在导入 Python 模块…'));
      if(d.type==='ready'){
        ready=true;canPause=d.monitor;
        if(!canPause){
          hold=false;
          $('.lab-caption').textContent=t('In this browser, use Step line after the answer to review the Python trace.','此浏览器可在生成回复后点击逐行按钮回看 Python 的实际执行记录。');
        }
        draw();watchdog();
        announce(t('Reading your message…','正在读取消息…'));
      }
      if(d.type==='proposal'){
        options.push(d.value);
      }
      if(d.type==='line'){
        const e=d.event,n=e[4];
        for(const [i,row] of d.chunk.entries())live[d.start+i]=row;
        suspended=!!d.paused&&hold;
        showEvent(e);
        if(suspended){draw();watchdog()}
        if(view==='replies')showOptions();
        if(d.paused||n>0)announce(suspended?t('Paused before line ','暂停在第 ')+e[0]+t('',' 行'):
          e[0]>=99?t('Choosing a reply…','正在选择回复…'):t('Checking modules','查询模块')+'   '+n+' / 97');
        return;
      }
      if(d.type!=='answer')return;
      clearTimeout(timeout);busy=hold=pending=false;result=d.result;count++;
      pinned=0;events=d.history;cursor=events.length-1;options=result.candidates;
      showEvent(events[cursor]);showOptions();announce('');
      message('bot',result.reply,result.module);
      if(tutorial>=0&&draft===nextExample[tutorial])tutorial++;else tutorial=-1;
      suggest.hidden=!nextExample[tutorial];suggest.textContent=nextExample[tutorial]||'';
      draw();
      if(!canPause)state.textContent=t('Review available','可回看');
      bottom();
    };
    w.onerror=()=>{if(w===worker)problem(t('The Python worker could not start.','Python 未能启动。'))};
  }
  function send(text,paused=false){
    if(busy||!text)return;
    if(failed)resetAll();
    if(result)messages.lastElementChild.hidden=false;
    const link=messages.querySelector('.py-module');
    if(link)link.replaceWith(tag('small','',result.module||'fallback'));
    input.value='';draft=text;busy=true;hold=paused;pending=true;
    suspended=false;pinned=0;live.length=0;events=[];options=[];result=null;current=null;
    replies.dataset.list='';
    $('.py-welcome').hidden=suggest.hidden=true;
    select('trace');showEvent(null);trace.scrollTop=0;showOptions();
    message('user',text);
    announce(ready?t('Reading your message…','正在读取消息…'):t('Loading Python and PyBot…','正在加载 Python 和 PyBot…'));
    draw();watchdog();
    try{
      if(!worker)create();
      worker.postMessage({type:'ask',text,paused});
    }catch{problem(t('Could not start Python.','无法启动 Python。'))}
  }
  function review(at){
    if(!events.length)return;
    pinned=0;cursor=at;
    const end=at===events.length-1;
    if(result){
      messages.lastElementChild.hidden=!end;
      suggest.hidden=!end||!nextExample[tutorial];
      announce(end?'':t('Reviewing before line ','回看到第 ')+events[at][0]+t(' · replies so far ',' 行执行前 · 已收到候选 ')+events[at][2]);
    }
    if(view==='file')select('trace');
    showEvent(events[at]);if(view==='replies')showOptions();
    draw();
  }
  function resetAll(){
    clearTimeout(timeout);
    if(busy||failed){worker?.terminate();worker=null;ready=false;canPause=true}
    else worker?.postMessage({type:'reset'});
    busy=hold=failed=pending=false;
    messages.replaceChildren();input.value=draft='';
    count=tutorial=pinned=cursor=0;events=[];options=[];current=result=null;
    $('.py-welcome').hidden=false;suggest.hidden=true;
    select('trace');showOptions();announce('');trace.scrollTop=0;draw();feed.scrollTop=0;
  }
  for(const x of choices){
    const b=tag('button','',x);b.onclick=()=>send(x);$('.py-starters').append(b);
  }
  suggest.onclick=()=>send(suggest.textContent);
  $('.py-form').onsubmit=e=>{e.preventDefault();if(!input.matches(':disabled'))send(input.value.trim())};
  input.oninput=draw;
  function setHold(value){
    suspended=false;hold=value;
    if(!hold&&pinned){pinned=0;showEvent(current)}
    worker.postMessage({type:hold?'pause':'play'});draw();watchdog();
  }
  toggle.onclick=()=>busy?setHold(!hold):send(example());
  $('.step').onclick=()=>{
    if(!busy){
      if(input.value.trim()||!events.length)send(example(),true);
      else review((cursor+1)%events.length);
      return;
    }
    suspended=false;pinned=0;select('trace');hold=true;worker.postMessage({type:'step'});draw();watchdog();
  };
  range.oninput=()=>review(Number(range.value));
  $('.reset').onclick=resetAll;
  function expand(){
    const open=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',open);
    const b=$('.enlarge');b.title=open?t('Exit full screen','退出全屏'):t('Expand demo','放大实验');
    b.setAttribute('aria-label',b.title);
    showEvent(current);
  }
  $('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))expand();
  },{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timeout);worker?.terminate()},{once:true});
  resetAll();
}
