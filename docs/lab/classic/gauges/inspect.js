import {project,pin,repo,scope} from './runtime.js';
import {meaning,guide} from './explain.js';

function make(tag,text){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  return node;
}
function compact(value){
  if(Array.isArray(value))return '['+value.map(compact).join(', ')+']';
  return typeof value==='number'&&!Number.isInteger(value)?String(+value.toFixed(5)):String(value);
}
function link(file,line=0){
  const url=file.startsWith('gymnasium/')?'https://github.com/Farama-Foundation/Gymnasium/blob/v1.2.3/'+file:
    'https://github.com/'+repo+'/blob/'+pin+'/'+scope+(file==='judge.py'?'task/':'policies/')+file;
  return url+(line?'#L'+line:'');
}
const short=file=>file.split('/').at(-1);
function reveal(box,row){
  if(!row)return;
  const bounds=box.getBoundingClientRect(),at=row.getBoundingClientRect();
  if(at.bottom>bounds.bottom-2||at.top<bounds.top+2)
    box.scrollTop+=at.top-bounds.top-(bounds.height-at.height)*.43;
}
const title=op=>short(op.file)+' · '+op.line;
const path=op=>op.path.join(' › ');
const line=(op,files)=>files[op.file][op.line-1]?.trim();
function helperResult(h){
  if(h.target==='if')return 'if   ✓ '+h.yes+'   × '+(h.n-h.yes);
  if(h.n)return (h.n>1?'×'+h.n+'   ':'')+compact(h.data);
  return compact(h.data);
}

export function inspect(q,t,pretty,pause){
  const listing=q('.listing'),scroll=q('.cg-scroll'),calls=q('.rg-calls'),guideBox=q('.cg-guide');
  const original=q('.cg-source'),pick=q('.cg-source select'),src=q('.cg-code'),tabs=q('.version');
  const active=q('.cg-line'),reading=q('.cg-reading output'),why=q('.cg-reading p');
  const follow=q('.rg-follow'),button=q('.exec-button');
  let lane,files={},mode='trace',opened=false,pinFile=null,shown=null,selected,guideKey;
  function show(file,n){
    if(shown!==file){
      const nodes=document.createDocumentFragment();
      files[file].forEach((s,i)=>{
        const item=make('div'),code=make('code');
        code.append(pretty(s));item.append(make('b',i+1),code);nodes.append(item);
      });
      src.replaceChildren(nodes);shown=file;pick.value=file;src.scrollTop=0;
    }
    q('.cg-source a').href=link(file,n);
    selected?.classList.remove('cg-here');
    selected=src.children[n-1];
    if(selected){selected.classList.add('cg-here');reveal(src,selected)}
    follow.setAttribute('aria-pressed',String(!pinFile));
  }
  function details(){
    const root=document.createDocumentFragment();
    const header=s=>root.append(make('b',s));
    const card=(op,kind='')=>{
      const item=make('button');item.type='button';item.dataset.row=op.line;
      const caption=make('code',path(op)+(op.target==='if'?' · if':''));
      const note=helperResult(op);
      item.append(caption,make('small',title(op)+'   '+note));
      item.title=line(op,files)+'\n'+note;
      item.onclick=()=>jump(op);
      if(kind)item.classList.add(kind);
      root.append(item);
    };
    root.append(make('p',t('One decision. Repeated helpers are grouped by call site with the first stack and value.',
      '本拍实测。重复调用按源码位置汇总，显示首次调用栈、返回值及总次数。')));
    if(lane.setup.length){
      header(t('Reset and input verification','初态及输入核验'));
      lane.setup.forEach(c=>card(c));
    }
    header(t('Policy input','程序输入'));lane.image.forEach(c=>card(c));
    if(lane.helpers.length){
      header(t('Helpers and conditions','辅助函数和条件'));
      lane.helpers.forEach(h=>card(h,h.target==='if'?'rg-test':''));
    }
    const decisions=lane.events.filter(e=>e.file===lane.name+'.py');
    if(decisions.length){
      header(t('Selected statements in execution order','按执行顺序列出关键语句'));
      decisions.forEach(e=>card(e));
    }
    if(lane.physics.length){
      header(t('One physical step · returns in order','一次物理推进 · 按返回顺序'));
      lane.physics.forEach(h=>card(h));
    }
    const offset=calls.scrollTop;
    calls.replaceChildren(root);calls.scrollTop=offset;
  }
  function live(){
    const last=lane.events.at(-1);
    q('.exec-no').textContent=lane.name+t(' · step ',' · 第 ')+(lane.steps+Number(!lane.applied))+t('',' 步');
    const label=path(last);
    q('.exec-path bdi').textContent=label;q('.exec-path').title=label;
    if(opened)return details();
    while(listing.children.length>lane.events.length)listing.lastChild.remove();
    lane.events.forEach((op,i)=>{
      let row=listing.children[i];
      if(!row){
        row=make('div');
        const item=make('button'),code=make('code');
        item.className='statement';item.type='button';
        code.append(make('small'),make('output'));item.append(make('b'),code);
        item.onclick=()=>jump(lane.events[i]);
        row.append(item);listing.append(row);
      }
      const [kind,value]=meaning(op,t);
      const btn=row.firstChild,text=title(op)+'   '+line(op,files);
      row.className=i===lane.events.length-1?'on':'';
      row.dataset.phase=op.phase;row.dataset.line=op.line;
      btn.firstChild.textContent=kind;btn.title=path(op)+'\n'+text+'\n'+value;
      btn.lastChild.firstChild.textContent=text;
      btn.lastChild.lastChild.textContent=value;
    });
    reveal(scroll,listing.lastElementChild);
  }
  function paint(now){
    lane=now;
    const op=now.events.at(-1),[,value,explanation]=meaning(op,t);
    q('.program-size').textContent=lane.name+' · '+files[lane.name+'.py'].size+' B';
    active.textContent=title(op);active.title=line(op,files);
    reading.textContent=value;reading.title=value;
    why.textContent=explanation;why.title=explanation;
    if(mode==='source'){
      if(!pinFile)show(op.file,op.line);
      else if(pinFile===op.file)show(pinFile,op.line);
    }else if(mode==='explain'){
      if(guideKey!==now.name){guide(guideBox,now.name,t);guideBox.scrollTop=0;guideKey=now.name}
    }else live();
  }
  function tab(which){
    mode=which;
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.pane===mode));
    guideBox.hidden=mode!=='explain';q('.cg-trace').hidden=mode!=='trace';original.hidden=mode!=='source';
    if(lane)paint(lane);
  }
  function jump(op){
    if(!op)return;
    pause();pinFile=op.file;tab('source');show(op.file,op.line);
  }
  button.onclick=()=>{
    opened=!opened;
    button.setAttribute('aria-expanded',String(opened));
    button.textContent=opened?t('Code','代码'):t('Calls','调用');
    calls.hidden=!opened;scroll.hidden=opened;
    if(lane)live();
  };
  active.onclick=()=>jump(lane?.events.at(-1));
  follow.onclick=()=>{
    pinFile=pinFile?null:shown;
    if(lane){paint(lane);follow.setAttribute('aria-pressed',String(!pinFile))}
  };
  pick.onchange=()=>{pause();pinFile=pick.value;show(pinFile,0)};
  for(const b of tabs.children)b.onclick=()=>{
    const k=b.dataset.pane;
    if(k!=='trace')pause();
    if(k==='source'){
      pinFile=lane?.name+'.py';
      tab(k);
      const op=lane?.events.findLast(e=>e.file===pinFile);
      if(pinFile)show(pinFile,op?.line||0);
    }else tab(k);
  };
  return {
    install(texts){
      const choices=Object.entries(texts).map(([file,text])=>{
        files[file]=text.split('\n');
        files[file].size=new TextEncoder().encode(text).byteLength;
        return new Option(file.startsWith('gymnasium/')?'Gym · '+short(file):file,file);
      });
      pick.replaceChildren(...choices);
    },
    reset(){pinFile=null;tab('trace');calls.scrollTop=0},
    trace(){if(mode!=='trace')tab('trace')},
    paint
  };
}
