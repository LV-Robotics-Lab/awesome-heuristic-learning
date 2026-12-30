import {evaluate,kinds,path,pythonLink} from './engine.js';
import {labels} from './guide.js';
import {upstream} from './upstream.js';

function element(host,tag,style,text){
  const el=document.createElement(tag);
  if(style)el.className=style;
  if(text!=null)el.textContent=text;
  host.append(el);return el;
}
function link(host,url,title){
  const a=element(host,'a','',title);
  a.target='_blank';a.rel='noopener noreferrer';a.href=url;
  return a;
}
const fixed=n=>n.toFixed(4);
const policyFile=kind=>kind==='random'?'policies/base.py':'policies/air_hockey.py';
const firstLine={improved:136,initial:78,random:19};
const environment='air_hockey_env.py';

function compare(intro,task,cache,t){
  const panel=element(intro,'section','ah-report'),{seed,kind}=task.options;
  const names=labels(t);
  function table(titles){
    const table=element(panel,'table');
    const head=element(element(table,'thead'),'tr');
    for(const title of [t('Policy','策略'),...titles])element(head,'th','',title);
    const body=element(table,'tbody');
    return Object.fromEntries(kinds.map(key=>{
      const tr=element(body,'tr',kind===key?'ah-current':'');
      element(tr,'th','',names[key]);
      return [key,titles.map(()=>element(tr,'td','','…'))];
    }));
  }
  element(panel,'h4','',t('Full run · seed ','单局终点 · 种子 ')+seed);
  const trial=table([t('Goal','进球'),t('Hits','触球'),t('Steps','帧数'),t('Return','回报')]);
  element(panel,'h4','',t('Development set · seeds 0–19','开发集 · 种子 0–19'));
  const all=table([t('Goals','进球数'),t('Mean return','平均回报')]);
  const progress=element(panel,'p','ah-progress');
  element(panel,'p','',t('The browser runs fresh simulations separately from the visible arm. A goal earns 10 and a new contact earns 1. Try Chase on seed 17 to see how a timeout can outscore a goal.',
    '浏览器会另起仿真计算这两张表，不改变左侧画面。每进球加 10 分，每次新接触加 1 分。试试 17 号的追球策略，看看超时的总分为何也能超过进球。'));
  link(panel,pythonLink(policyFile(kind))+'#L'+firstLine[kind],t('Policy ↗','策略 ↗'));
  link(panel,pythonLink(environment)+'#L182-L314',t('Environment ↗','仿真环境 ↗'));
  link(panel,pythonLink('evaluate.py'),t('Evaluator ↗','评测器 ↗'));
  const order=[seed,...Array.from({length:20},(_,i)=>i).filter(i=>i!==seed)];
  let job;
  function compute(){
    if(!panel.isConnected||intro.hidden)return;
    const start=performance.now();
    do{
      const n=order.shift();
      if(!cache.has(n))cache.set(n,Object.fromEntries(kinds.map(k=>[k,evaluate(k,n)])));
      if(n===seed)for(const k of kinds){
        const r=cache.get(n)[k];
        const row=[r.goal?t('Yes','是'):t('No','否'),r.hits,r.steps,fixed(r.score)];
        row.forEach((v,i)=>{trial[k][i].textContent=v});
      }
    }while(order.length&&performance.now()-start<6);
    if(order.length){
      progress.textContent=t('Computing ','正在计算 ')+(20-order.length)+' / 20';
      job=requestAnimationFrame(compute);
    }else{
      for(const k of kinds){
        const rows=Array.from(cache.values(),c=>c[k]);
        all[k][0].textContent=rows.filter(r=>r.goal).length+' / 20';
        all[k][1].textContent=fixed(rows.reduce((sum,r)=>sum+r.score,0)/rows.length);
      }
      progress.textContent=t('60 runs computed locally','本地已计算 60 局');
      panel.dataset.ready='true';
    }
  }
  compute();
  return ()=>{cancelAnimationFrame(job);panel.remove()};
}

// Optional read-only source viewer. The browser requests Python directly
// after a user selects a reference. No remote code is evaluated or stored.
async function reference(name,signal){
  const filename=path(name);
  const id=upstream.files[filename];
  if(!id||!globalThis.crypto?.subtle)throw Error('SHA-256 unavailable');
  const url='https://raw.githubusercontent.com/study-overflow/Robotics-Final-HeuristicAirhockey/'+upstream.commit+'/'+filename;
  const res=await fetch(url,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const bytes=await res.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==id)throw Error('SHA-256');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

function source(raw,scroll,task,files,t,signal){
  raw.replaceChildren();
  raw.classList.add('ah-source');
  const toolbar=element(raw,'span','ah-files');
  const picker=element(toolbar,'select');
  picker.ariaLabel=t('Local implementation or request Python from GitHub','本地实现或从 GitHub 读取 Python 原文');
  const {kind}=task.options,policy=policyFile(kind);
  for(const [name,title] of [
    ['kernel.js',t('Live JS','执行中的 JS')],['random.js',t('RNG · JS','随机数 · JS')],
    ['bearing.js',t('Angles · JS','角度 · JS')],[policy,t('GitHub · Policy','GitHub · 策略')],
    [environment,t('GitHub · Simulator','GitHub · 仿真')],['evaluate.py',t('GitHub · Scoring','GitHub · 计分')],
  ])picker.add(new Option(title,name));
  const caption=element(toolbar,'span');
  const go=link(toolbar,'',t('Open ↗','打开 ↗'));
  const body=element(raw,'code','ah-lines');
  const watch=raw.closest('.ah-bench').querySelector('.watch');
  const label=watch.querySelector('span'),value=watch.querySelector('output');
  const start=task.rows.find(r=>r.fn===kind).line;
  let current='',last,active,version=0;
  function show(force=false){
    if(raw.hidden)return;
    const name=picker.value,row=task.rows[task.live?.line],live=name==='kernel.js'&&row;
    const remote=name.endsWith('.py');
    label.textContent=live?'JS · L'+live.line:remote?t('Reference','参考原文'):t('Source','代码');
    value.textContent=live?task.live.value:remote?t('Python · read only','Python · 只读'):'JavaScript';
    if(!force&&row===last&&current===name)return;
    last=row;
    const top=live?live.line:name==='kernel.js'?start:name===policy?firstLine[kind]:name===environment?182:1;
    const changed=current!==name;
    if(changed){
      current=name;version++;
      const ticket=version;
      active=null;
      go.href=remote?pythonLink(name)+'#L'+top:new URL('./'+name,import.meta.url).href;
      function display(text){
        if(signal.aborted||version!==ticket||!body.isConnected)return;
        caption.textContent=remote?t('Python · verified','Python · 已核对'):name;
        const block=document.createDocumentFragment();
        for(const [i,row] of text.split('\n').entries()){
          const span=element(block,'span','ah-row',row||'\u200b');span.dataset.line=i+1;
        }
        body.replaceChildren(block);
        if(remote)move(top,true);
      }
      if(remote){
        caption.textContent='GitHub';
        body.replaceChildren();
        element(body,'span','ah-info',t('Fetching and checking against SHA-256…','正在读取并核对 SHA-256…'));
        reference(name,signal).then(display).catch(()=>{
          if(signal.aborted||version!==ticket||!body.isConnected)return;
          body.replaceChildren();
          element(body,'span','ah-info',t('Could not verify the requested file. Open its pinned GitHub page with the link above.',
            '无法核对该文件。可用上方链接打开 GitHub 上的固定版本。'));
        });
      }else display(files[name]);
    }
    if(remote||!body.children.length)return;
    active?.classList.remove('ah-now');
    active=null;
    if(live){
      active=body.children[top-1];active.classList.add('ah-now');caption.textContent=name+' · '+top;
    }else caption.textContent=name;
    if(live||changed||force)move(top,changed||force);
  }
  function move(line,force){
    const row=body.children[line-1];if(!row)return;
    const v=scroll.getBoundingClientRect(),a=row.getBoundingClientRect();
    if(force||a.top<toolbar.getBoundingClientRect().bottom||a.bottom>v.bottom)
      scroll.scrollTop+=a.top-v.top-Math.max(48,v.height*.37);
  }
  picker.onchange=()=>show(true);
  const resize=new ResizeObserver(()=>{
    if(!raw.hidden&&active&&active.isConnected)move(Number(active.dataset.line),false);
  });
  resize.observe(scroll);
  return {show,close(){resize.disconnect();version++}};
}

export function inspector(task,files,t,signal){
  const cache=new Map();
  let render=()=>{},stop=()=>{},clear;
  function remove(){
    if(clear){clear();clear=null}
  }
  return {
    mount(raw,scroll){
      remove();stop();
      const panel=source(raw,scroll,task,files,t,signal),intro=scroll.querySelector('.guide-text');
      const output=raw.closest('.ah-bench').querySelector('.watch output');
      stop=panel.close;
      render=()=>{
        if(intro.hidden)remove();
        else if(!clear)clear=compare(intro,task,cache,t);
        panel.show();
        if(output.title!==output.textContent)output.title=output.textContent;
      };
    },
    paint(){render()},
    close(){remove();stop();cache.clear()},
  };
}
