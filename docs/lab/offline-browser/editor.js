import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {variants,link} from './sources.js';
import {labels,explain,summary} from './describe.js';

export function editor({panel,signal,tr:t,pretty},files,{jump,pause}){
  const $=s=>panel.querySelector(s);
  const list=$('.listing'),scroll=$('.scrollcode'),raw=$('.rv-raw'),guide=$('.rv-guide');
  const watch=$('.watch output'),locationButton=$('.rv-location'),picker=$('.rv-raw select');
  const modes=Array.from(panel.querySelectorAll('[data-version]'));
  const sources=Object.fromEntries(Object.entries(files).map(([key,source])=>[key,source.split('\n')]));
  const names=labels(t);
  const trace=tracePanel(scroll,t,(_,i)=>jump(i),{signal,python:true,activeCall:true,note:t(
    'Each row is a reached browser call, return or test boundary. Calls to nested Python functions are shown in order. Select a row to inspect the exact page state captured there.',
    '每行对应实际发生的页面请求、程序返回或评测步骤。嵌套函数按真实调用顺序显示。点选一行可回看当时记录的页面状态。')});
  const requested=new URLSearchParams(location.search).get('view');
  let mode=['guide','raw'].includes(requested)?requested:'trace';
  let stage,rows=[],previous=[],selection=-1,rawKey='',rawRows=[],chosen=false;
  const title=e=>e.op==='tap'?t('Tap','点击坐标'):names[e.op];
  function reveal(node,pad=0){
    if(!node||scroll.hidden)return;
    const r=node.getBoundingClientRect(),s=scroll.getBoundingClientRect();
    if(r.top<s.top+pad||r.bottom>s.bottom)scroll.scrollTop+=r.top-s.top-scroll.clientHeight*.36;
  }
  function sourceRow(key,n,force=false){
    const changed=key!==rawKey;
    if(changed){
      rawKey=picker.value=key;
      const area=$('.rv-raw pre'),frag=document.createDocumentFragment();
      rawRows=[];
      sources[key].forEach((v,i)=>{
        const row=tag(frag,'span','rv-srcrow');
        tag(row,'i','',String(i+1));tag(row,'code','',v||' ');
        rawRows[i+1]=row;
      });
      area.replaceChildren(frag);
    }
    $('.rv-raw a').href=link(key)+(n?'#L'+n:'');
    for(const r of raw.querySelectorAll('.rv-hot'))r.classList.remove('rv-hot');
    if(n){
      rawRows[n]?.classList.add('rv-hot');
      reveal(rawRows[n],46);
    }else if(changed||force)scroll.scrollTop=0;
  }
  function help(e){
    guide.replaceChildren();
    const item=(head,note,ref,pos)=>{
      const section=tag(guide,'section',ref?'rv-hot':'');
      tag(section,'h4','',head);
      tag(section,'p','',note);
      if(ref){
        const a=tag(section,'a','','↗ '+ref+' L'+pos);
        a.href=link(ref)+'#L'+pos;a.target='_blank';a.rel='noopener noreferrer';
      }
    };
    item(title(e)+' · '+summary(e,t),explain(e,t,stage),e.file,e.pos);
    item(t('Compare the same request','对比同一任务'),t(
      'Select Round 2 and then Round 3 on case 43. Watch how the update notice changes the lookup. Switching versions builds a fresh page from the same seed. The marks below the page are results from this visit.',
      '选第 43 例，分别运行第二轮、第三轮，观察更新弹窗对订单查询的影响。切换版本会从同一随机种子创建新页面。页面下方标记只来自本次实际运行。'));
    item(t('Follow the observation','追踪观测'),t(
      'One step advances to the next browser request, return or grade. Inspect a step for the controls, exact pattern matches and Python lines leading to it. A slow step can remove an extra wait because the page runs on real timers.',
      '单步会推进到下一次浏览器请求、返回或判分。打开本步数据可查控件、正则匹配与走过的 Python 行。页面采用真实计时，慢速单步有时会少一次等待。'));
    item(t('Local simulation','本地模拟'),t(
      'This Chinese workbench uses synthetic records. DOM events replace Playwright, and a canvas bitmap with any visible dialog composited over it replaces screen capture. No real account, submission or system download is involved.',
      '中文工作台使用合成记录。浏览器通过 DOM 事件操作页面，画布位图会叠加仍可见的弹窗。这与 Playwright 控制及截屏方式有区别。全程不涉及真实账号、对外提交或系统下载。'));
  }
  function paint(events,cursor){
    previous=events;selection=cursor;
    const e=events[cursor];
    $('.bench').dataset.mode=mode;
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    list.hidden=mode!=='trace';raw.hidden=mode!=='raw';guide.hidden=mode!=='guide';
    const ops=[],visited=[],values=[];
    for(let i=0;i<=cursor;i++){
      const p=events[i],text=summary(p,t);
      if(!rows[i]){
        const row=tag(list,'div','rv-row');
        row.dataset.pos=p.pos;row.dataset.source=p.file;row.dataset.op=p.op;
        const b=tag(row,'button','statement');
        b.title=p.file+' L'+p.pos+' · '+text;
        tag(b,'b','',String(p.pos));
        const labels=tag(b,'span','rv-statement');
        const label=tag(labels,'small','',title(p));
        tag(label,'output','',text);
        const code=tag(labels,'code'),line=sources[p.file][p.pos-1]?.trim();
        if(!line)throw Error('No source line '+p.file+' '+p.pos);
        code.append(pretty(line));code.title=line;
        b.onclick=()=>jump(i);
        // Show a successful name match only when find() really returned the
        // reference used by this operation. Other matches stay in Inspect.
        const match=['click','fill','select'].includes(p.op)&&p.checks.findLast(check=>
          check.name==='find'&&check.result?.ref===p.args[0]);
        if(match){
          const why=tag(row,'button','hc-why','↳ L'+match.at+'  find('+match.pattern+') → #'+
            match.result.ref+' '+match.result.name);
          why.title=why.textContent;
          why.onclick=()=>{jump(i);change('raw');chosen=true;sourceRow(p.file,match.at,true)};
        }
        rows[i]=row;
      }
      values.push(text);visited.push(1);
      ops.push({line:i,sourceLine:p.pos,value:text,owner:p.owner,calls:p.calls});
    }
    rows.forEach((r,i)=>{r.hidden=i>cursor;r.classList.toggle('on',i===cursor)});
    trace.paint({trace:{seq:e?1:0,label:'#'+(cursor+1),ops,visited,complete:!!e?.last},
      line:cursor,values},mode==='trace',rows,-1);
    if(!e)return;
    $('.watch span').textContent=title(e);
    watch.textContent=watch.title=summary(e,t);
    locationButton.textContent=mode==='raw'?t('Trace','执行'):'L'+e.pos;
    if(mode==='trace')reveal(rows[cursor]);
    if(mode==='guide'){help(e);scroll.scrollTop=0}
    if(mode==='raw'&&!chosen)sourceRow(e.file,e.pos);
  }
  function change(next){
    mode=next;chosen=false;
    trace.close();scroll.scrollTop=0;paint(previous,selection);
  }
  for(const b of modes)b.onclick=()=>change(b.dataset.version);
  picker.onchange=()=>{pause();chosen=true;sourceRow(picker.value,0,true)};
  locationButton.onclick=()=>{pause();change(mode==='raw'?'trace':'raw')};
  return {
    paint,
    focus(file,pos){
      pause();change('raw');chosen=true;sourceRow(file,pos,true);
    },
    reset(key){
      stage=key;rows=[];chosen=false;rawKey='';list.replaceChildren();
      raw.querySelector('pre').replaceChildren();guide.replaceChildren();
      picker.replaceChildren();
      const active=variants[stage];
      for(const name of [active,...Object.keys(sources).filter(k=>k!==active)]){
        picker.add(new Option(name,name));
      }
      $('.bench').dataset.file=active;
      $('.program-size').textContent=new TextEncoder().encode(files[active]).length.toLocaleString('en-US')+' B';
      $('.original-link').href=link(active);scroll.scrollTop=0;
      $('.watch span').textContent=t('Request','任务');watch.textContent='—';
      paint([],-1);
    }
  };
}
