import {policy,source} from './source.js';
import {explanation,guide} from './guide.js';

function make(tag,text){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  return el;
}
const moduleName=file=>file===policy?'policy':file==='hl_env.py'?'env':'eval';
const label=([file,n])=>moduleName(file)+' · '+n;
const stream=([,,path])=>path.join(' › ');
function format(x){
  if(typeof x==='boolean')return x?'True':'False';
  if(Array.isArray(x))return '['+x.map(format).join(', ')+']';
  return Number.isInteger(x)?String(x):String(+Number(x).toFixed(5));
}
function followLine(box,row){
  if(!row)return;
  const area=box.getBoundingClientRect(),line=row.getBoundingClientRect();
  if(line.bottom>area.bottom-4||line.top<area.top)
    box.scrollTop+=line.top-area.top-(area.height-line.height)*.45;
}

export function trace(q,t,pretty,pause,signal){
  const listing=q('.listing'),scroll=q('.cg-scroll'),summary=q('.cg-reading output');
  const tabs=q('.version'),selector=q('.cg-source select'),src=q('.cg-code'),pin=q('.luo-follow');
  const pages={trace:q('.cg-trace'),source:q('.cg-source'),explain:q('.cg-guide')};
  const cmd=q('.exec-button'),value=q('.cg-line'),why=q('.cg-reading p'),path=q('.exec-path bdi');
  const files={};
  let frame,initial,shown,here,locked=false,mode='trace',calls=false,parameterHead;
  const layout=new ResizeObserver(()=>{
    if(mode==='trace'&&!calls)scroll.scrollTop=scroll.scrollHeight;
    if(mode==='source'&&!locked)followLine(src,here);
  });
  layout.observe(scroll);layout.observe(src);
  signal.addEventListener('abort',()=>layout.disconnect(),{once:true});
  function code([file,n]){
    // Include the entire potential calculation from the multiline return.
    const end=file==='hl_env.py'&&n===48?57:n;
    return files[file].slice(n-1,end).map(s=>s.trim()).join(' ');
  }
  function sourceView(file,n=0){
    if(shown!==file){
      const rows=document.createDocumentFragment();
      files[file].forEach((s,i)=>{
        const row=make('div'),text=make('code');
        text.append(pretty(s));row.append(make('b',i+1),text);rows.append(row);
      });
      src.replaceChildren(rows);shown=file;selector.value=file;src.scrollTop=0;
    }
    here?.classList.remove('cg-here');here=src.children[n-1];
    if(here){here.classList.add('cg-here');followLine(src,here)}
    q('.cg-source a').href=source(file)+(n?'#L'+n:'');
    pin.setAttribute('aria-pressed',String(!locked));
  }
  function describe(op){
    value.textContent=label(op);
    value.title=op[0]+'#L'+op[1];
    summary.textContent=format(op[3]);
    summary.title=String(JSON.stringify(op[3]));
    why.textContent=explanation(op,t);
    value.onclick=()=>jump(op);
  }
  function jump(op){
    pause();locked=true;tab('source');sourceView(op[0],op[1]);describe(op);
  }
  function live(){
    const current=frame.events.at(-1);
    q('.exec-no').textContent=(frame.step||frame.events[0][0]===policy?
      t('Step ','第 ')+(frame.step+Number(!frame.committed))+t('',' 步'):t('Reset','重置'));
    path.textContent=stream(current);path.parentElement.title=path.textContent;
    const list=frame.events;
    while(listing.children.length>list.length)listing.lastChild.remove();
    list.forEach((event,i)=>{
      const [file,n,stack,data]=event;
      const id=file+n+Number(calls);
      let row=listing.children[i];
      if(!row||row.dataset.code!==id){
        const next=make('div'),b=make('button'),codeCell=make('code'),caption=make('b');
        next.dataset.code=id;b.className='statement';
        const statement=code(event);
        codeCell.append(calls?stream(event):pretty(statement));
        caption.append(make('small',label(event)),make('output'));
        b.append(caption,codeCell);next.append(b);
        b.onclick=()=>jump(frame.events[i]);
        if(row)row.replaceWith(next);else listing.append(next);
        row=next;
      }
      row.classList.toggle('on',i===list.length-1);
      row.querySelector('output').textContent=format(data);
      row.title=stack.join(' › ')+' · '+file+'#L'+n+'\n'+code(event)+'\n'+format(data);
    });
    if(!calls)scroll.scrollTop=scroll.scrollHeight;
  }
  function paint(next,isInitial){
    if(initial!==isInitial)parameterHead=null;
    frame=next;initial=isInitial;
    const op=frame.events.at(-1);
    if(mode==='trace')live();
    else if(mode==='source'&&!locked)sourceView(op[0],op[1]);
    else if(mode==='explain'&&!parameterHead)parameterHead=guide(pages.explain,t,frame,initial);
    describe(op);
  }
  function tab(name){
    mode=name;
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.pane===mode));
    for(const [key,node] of Object.entries(pages))node.hidden=key!==mode;
    if(frame)paint(frame,initial);
  }
  for(const b of tabs.children)b.onclick=()=>{
    if(b.dataset.pane==='explain')pause();
    if(b.dataset.pane==='source')locked=false;
    tab(b.dataset.pane);
  };
  cmd.onclick=()=>{
    pause();calls=!calls;cmd.setAttribute('aria-expanded',String(calls));
    if(frame){live();if(calls)scroll.scrollTop=0}
  };
  selector.onchange=()=>{pause();locked=true;sourceView(selector.value)};
  pin.onclick=()=>{locked=false;tab('source')};
  q('.program-size').onclick=()=>{
    pause();tab('explain');
    if(parameterHead)pages.explain.scrollTop+=parameterHead.getBoundingClientRect().top-pages.explain.getBoundingClientRect().top-10;
  };
  return {
    install(texts){
      for(const [name,text] of Object.entries(texts))files[name]=text.split('\n');
      shown=null;
      selector.replaceChildren(...Object.keys(texts).map(k=>new Option(k.split('/').at(-1),k)));
    },
    paint,
    reset(){locked=false;calls=false;cmd.setAttribute('aria-expanded','false');frame=null;tab('trace')},
    follow(){
      if(mode==='explain')tab('trace');
      locked=false;
      if(calls){calls=false;cmd.setAttribute('aria-expanded','false')}
    }
  };
}
