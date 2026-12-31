// The summary, expanded list and code margins all consume the same packet
// from the worker. 'Cycle' means one generator invocation, not a video frame.
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const at=(el,k,v)=>{if(el.getAttribute(k)!==v)el.setAttribute(k,v)};
export function tracePanel(scroll,t,focus,options={}){
  const node=(tag,name,parent)=>{
    const el=document.createElement(tag);el.className=name;parent?.append(el);return el;
  };
  const frame=node('div','exec-view');
  scroll.replaceWith(frame);
  const bar=node('div','exec-bar',frame);
  const time=node('b','exec-no',bar),path=node('code','exec-path',bar);
  // Keep a long stack's active callee visible when the bar is narrow.
  // Keep the full left-to-right path for selection and accessible names.
  const value=node('bdi','',path);value.dir='ltr';
  const button=node('button','exec-button',bar);
  button.type='button';button.setAttribute('aria-controls','exec-calls');
  const list=node('div','exec-list',frame);
  list.id='exec-calls';list.tabIndex=0;list.hidden=true;
  const note=node('p','exec-note',list);
  note.textContent=options.note||t('Each row shows a step the browser ran. › follows a call. × counts consecutive calls. Select a row to inspect that visit. Fast loops show the latest cycle.',
    '按运行顺序展示浏览器执行的关键步骤。› 表示调用，× 表示连续调用次数。点击一行查看该次执行的值。快速运行时只保留最近一轮。');
  const events=node('ol','',list);
  frame.append(scroll);
  let last,visible=false,expanded=new URLSearchParams(location.search).get('calls')==='1',rows=[],selected=-1;
  let picked=null;
  const count=c=>c.path+(c.n>1?' ×'+c.n:'');
  // Collapse only adjacent, identical sequences. This keeps a whole row
  // readable even when two solvers alternate every substep.
  function compact(calls){
    const names=[];
    for(let i=0;i<calls.length;){
      let repeats=1,len=1;
      for(let n=2;n<=4&&i+2*n<=calls.length;n++){
        let j=i+n;
        while(j+n<=calls.length){
          let k=0;
          for(;k<n;k++)if(calls[i+k]!==calls[j+k])break;
          if(k<n)break;
          j+=n;
        }
        if(j>i+n){repeats=(j-i)/n;len=n;break}
      }
      names.push(repeats===1?calls[i]:'('+calls.slice(i,i+len).join(' · ')+') ×'+repeats);
      i+=len*repeats;
    }
    return names;
  }
  const tail=v=>v.split(' › ').at(-1);
  function describe(e){
    if(!e.calls?.length)return e.owner;
    const names=compact(e.calls.map(count));
    // Arguments may call a helper before entering a suspended child.
    if(!e.calls.some(c=>c.path===e.owner||c.path.startsWith(e.owner+' › ')))names.push(e.owner);
    return names.join('  ·  ');
  }
  function display(){
    list.hidden=!expanded||!visible;
    scroll.hidden=!list.hidden;
    bar.hidden=!visible;
    button.setAttribute('aria-expanded',String(!list.hidden));
    text(button,t(list.hidden?'Calls':'Code',list.hidden?'调用':'代码'));
  }
  // Returning from Original or Calls can leave the viewport at line one
  // even when every new cycle ends on the same line. Reveal it once when
  // the main listing reopens. Preserve any explicitly selected visit.
  function reveal(){
    const row=rows?.[last?.line];
    if(!row||selected>=0||expanded||!visible||!scroll.classList.contains('scrollcode'))return;
    const r=row.getBoundingClientRect(),s=scroll.getBoundingClientRect();
    if(r.bottom>s.bottom||r.top<s.top)scroll.scrollTop+=r.top-s.top-scroll.clientHeight*.4;
  }
  if(options.signal){
    const resize=new ResizeObserver(reveal);
    resize.observe(scroll);
    options.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  }
  function open(on){
    expanded=on;display();
    if(last)paint(last,visible,rows,selected);
    if(!on)reveal();
  }
  button.onclick=()=>open(!expanded);
  list.onkeydown=button.onkeydown=e=>{
    if(e.key==='Escape'&&expanded){e.preventDefault();e.stopPropagation();open(false);button.focus({preventScroll:true})}
  };
  function jump(i){
    const row=last.trace.ops[i];
    if(!row)return;
    const line=row.line;
    open(false);
    if(!options.python)picked={seq:last.trace.seq,size:last.trace.ops.length,i,row};
    focus(line,i,row);
  }
  function renderList(trace){
    const nearEnd=list.scrollTop+list.clientHeight>=list.scrollHeight-8;
    while(events.children.length>trace.ops.length)events.lastChild.remove();
    trace.ops.forEach((e,i)=>{
      let item=events.children[i];
      if(!item){
        const li=node('li','',events),b=node('button','',li);
        b.type='button';b.onclick=()=>jump(i);
        node('b','',b);node('code','',b);node('output','',b);
        item=li;
      }
      const b=item.firstChild;
      text(b.children[0],'L'+(e.sourceLine??(e.line+1)));
      text(b.children[1],describe(e));text(b.children[2],e.value);
      at(b,'title',rows[e.line]?.querySelector('.statement code')?.textContent||'');
    });
    if(nearEnd&&!trace.complete&&list.scrollTop>0)list.scrollTop=list.scrollHeight;
  }
  function paint(state,on,lines,pinned){
    if(!state?.trace)return;
    last=state;rows=lines;selected=pinned;
    if(visible!==on){visible=on;display();reveal()}
    if(!visible){picked=null;return}
    const trace=state.trace,{seq,ops,visited}=trace;
    // An RK stage or a search iteration may visit a line more than once.
    // Inspect that occurrence until the selection or execution moves on.
    if(picked&&(picked.seq!==seq||picked.size!==ops.length||picked.row.line!==pinned||
        ops[picked.i]?.value!==picked.row.value))picked=null;
    const end=ops.at(-1),idx=picked?.i??(pinned>=0?ops.findLastIndex(e=>e.line===pinned):ops.length-1);
    const chosen=ops[idx];
    const cycle=trace.label||t('Cycle ','第 ')+seq+t('',' 轮');
    text(time,seq?cycle:t('Ready','就绪'));
    let label='';
    if(!end)label=t('Waiting for the first operation','等待第一次执行');
    else if(!chosen)label=visited[pinned]?t('Last ran in cycle ','上次执行在第 ')+visited[pinned]+t('',' 轮'):t('No call yet','尚未执行');
    else if(pinned>=0||!trace.complete||options.python)label=describe(chosen);
    else{
      const names=[];
      for(const op of ops){
        const paths=op.calls?.map(c=>tail(c.path))||[tail(op.owner)];
        for(const name of paths)if(name!=='tick'&&names.at(-1)!==name)names.push(name);
      }
      const path=names.length>3?[names[0],'…',names.at(-1)]:names;
      label=path.join(' → ')||t('Complete','已完成');
    }
    if(picked)label='#'+(idx+1)+'  '+label;
    // The full order stays in the title and the expandable list. When
    // a step has several nested calls, end the summary on the last one.
    const calls=chosen?.calls;
    const brief=options.activeCall&&calls?.length>1&&pinned<0&&!trace.complete;
    text(value,brief?count(calls.at(-1)):label);
    // An operation can invoke many helpers or none at all. The number
    // of rows is an operation count and belongs in the detail text.
    const info=seq?t('Executed ','已执行 ')+ops.length+t(' operations',' 个步骤')+' · '+label:label;
    at(path,'title',info);at(button,'aria-label',(!list.hidden?t('Show program','显示代码'):t('Show calls','显示调用'))+' · '+info);
    at(bar,'data-operations',String(ops.length));
    at(bar,'data-cycle',String(seq));at(bar,'data-complete',String(trace.complete));
    if(!list.hidden)renderList(trace);
    if(lines){
      lines.forEach((r,i)=>{
        const here=!!seq&&visited[i]===seq;
        if(here!==r.classList.contains('ran'))r.classList.toggle('ran',here);
        if(!r.dataset.traceState){
          const n=r.querySelector('.statement b');
          if(n)n.onmouseenter=()=>{
            const v=last.trace.visited[i];
            n.title=v===last.trace.seq?last.values[i]||'':v?t('Last ran in cycle ','上次执行在第 ')+v+t('',' 轮'):t('No call yet','尚未执行');
          };
        }
        const tag=here?'now':String(!!visited[i]);
        if(r.dataset.traceState!==tag)r.dataset.traceState=tag;
      });
    }
    return picked?.row;
  }
  display();
  return {paint,close(){open(false)},get expanded(){return expanded&&visible}};
}

// Python LINE events refer to source numbers and fire before a statement.
// Entered helper frames attach to their caller only after Python resumes.
export function pythonPanel(mid,t,rows,focus){
  const panel=tracePanel(mid,t,focus,{python:true,note:t(
    'Python stops before each highlighted line. Calls appear once a function starts. Choose an event to review it after the run.',
    'Python 在执行高亮行之前暂停。函数实际进入后才记录调用。运行结束后可以点选任意事件回看。')});
  return (events,at,visible,pin,label,finished,describe)=>{
    const lines=[],values=[],visited=[],ops=[];
    rows.forEach((node,n)=>lines[n-1]=node);
    for(let i=0;i<=at&&i<events.length;i++){
      const e=events[i],line=e[0]-1;
      const {owner,value,paths}=describe(e);
      visited[line]=1;values[line]=value;
      // Review stops before the chosen statement just as live stepping does.
      const past=i<at||(finished&&at===events.length-1);
      ops.push({line,value,owner,calls:past&&paths?.length?paths.map(path=>({path,n:1})):null});
    }
    const seq=ops.length?1:0;
    const trace={seq,label,visited,ops,complete:finished&&at===events.length-1};
    if(!visible&&panel.expanded)panel.close();
    panel.paint({trace,line:ops.at(-1)?.line??-1,values},visible,lines,pin?pin-1:-1);
  };
}
