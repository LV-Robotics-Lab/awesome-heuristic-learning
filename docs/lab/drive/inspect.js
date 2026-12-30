import {pythonLink,upstream} from './engine.js';
import {release} from './source.js';

function el(parent,tag,cls,text){
  const out=document.createElement(tag);
  if(cls)out.className=cls;
  if(text!=null)out.textContent=text;
  parent.append(out);return out;
}
function anchor(host,url,title){
  const a=el(host,'a','',title);
  a.rel='noopener noreferrer';a.target='_blank';a.href=url;return a;
}
function report(host,t,task){
  const panel=el(host,'section','dr-results');
  el(panel,'strong','',t('Independent track runs','独立赛道实测'));
  const table=el(panel,'table');
  const head=el(el(table,'thead'),'tr');
  for(const col of [t('Seeds','种子'),t('Python','原生'),t('Chrome','浏览器'),'≥900'])el(head,'th','',col);
  const body=el(table,'tbody');
  for(const [label,score,n] of [['0–15','904.7507','9/16'],['1000–1099','895.7781','53/100']]){
    const row=el(body,'tr');
    el(row,'th','',label);
    for(const col of [score,score,n])el(row,'td','',col);
  }
  el(panel,'p','',t('Both columns show mean returns. All 100 held-out scores and lengths matched the release. The development history lists 908.75 on 0–15, above the 904.7507 measured here.',
    '两列均为实测平均回报。留出集 100 局的分数和步数全部吻合原始记录。作者的开发日志在 0–15 号上列出 908.75，高于本次实测的 904.7507。'));
  el(panel,'p','',t('Tracks 2 and 1001 show competing strips. At each decision, the inset keeps the sampled input while the car advances by 20 ms. Speed and Estimate compare the simulator with the controller’s four-number memory.',
    '在 2 号与 1001 号上都能看到两条路面互相干扰。车辆每前进 20 毫秒，小窗保留产生本次动作的采样。“车速”和“估计”可用来对照物理引擎和策略内部的四个记忆量。'));
  const jump=el(panel,'button','dr-loss',t('Find lost road · test 1052','查看丢失路面 · 留出 1052'));
  jump.type='button';
  jump.title=t('Start 1052 and pause when the driver first has no connected strip','运行留出赛道 1052，在第一次找不到连通路面时暂停');
  jump.onclick=()=>task.lostRoad();
  anchor(panel,pythonLink('results/hl_iterations.json'),t('History ↗','迭代记录 ↗'));
  anchor(panel,pythonLink('results/carracing100.csv'),t('Release ↗','原始数据 ↗'));
  anchor(panel,pythonLink('evaluate.py')+'#L144-L172',t('Evaluator ↗','评测器 ↗'));
  return panel;
}

// Optional read-only references. Only an explicit menu selection contacts
// GitHub. Verify the response before displaying it as plain text.
async function getReference(name,signal){
  if(!release.files[name]||!globalThis.crypto?.subtle)throw Error('SHA-256 unavailable');
  const url='https://raw.githubusercontent.com/'+upstream+'/'+release.commit+'/'+name;
  const res=await fetch(url,{signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const bytes=await res.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==release.files[name])throw Error('SHA-256');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
function source(raw,scroll,task,files,t,signal,options){
  raw.replaceChildren();raw.classList.add('dr-source');
  const toolbar=el(raw,'span','dr-files'),picker=el(toolbar,'select');
  picker.ariaLabel=t('Live source or request a reference from GitHub','跟随执行或从 GitHub 读取原文');
  for(const [key,name] of options.menu||[
    ['live',t('Follow JS','跟随 JS')],['program.js',t('Driver · JS','策略 · JS')],['car.js',t('Physics · JS','物理 · JS')],
    ['track.js',t('Track · JS','赛道 · JS')],['engine.js',t('Loop · JS','循环 · JS')],
    ['../air-hockey/random.js',t('PCG64 · JS','随机数 · JS')],['policies/carracing.py','GitHub · 996 B'],
    ['policies/readable/carracing_readable.py',t('GitHub · Readable','GitHub · 可读版')],
    ['evaluate.py',t('GitHub · Scoring','GitHub · 评测')],
  ])picker.add(new Option(name,key));
  const caption=el(toolbar,'span');
  const open=anchor(toolbar,'',t('Open ↗','打开 ↗'));
  const body=el(raw,'code','dr-lines');
  const watch=raw.closest('.dr-bench').querySelector('.watch');
  const label=watch.querySelector('span'),value=watch.querySelector('output');
  const start=task.rows.find(r=>r.key==='memory')?.line??task.rows[0].line;
  const local=new Map();
  let current='',last,active,version=0;
  function draw(force=false){
    if(raw.hidden)return;
    const row=task.rows[task.live?.line],follow=picker.value==='live';
    const name=follow?row?.file||options.driver||'program.js':picker.value;
    const remote=name.endsWith('.py'),live=row?.file===name?row:null;
    label.textContent=live?'JS · L'+live.line:remote?t('Reference','参考原文'):t('Source','代码');
    value.textContent=live?task.live.value:remote?t('Python · read only','Python · 只读'):'JavaScript';
    const changed=current!==name;
    if(!force&&!changed&&last===row)return;
    last=row;
    const top=live?live.line:name===(options.driver||'program.js')?start:name==='evaluate.py'?(options.scoring||144):1;
    active?.classList.remove('dr-now');active=null;
    if(changed){
      current=name;const ticket=++version;
      open.href=remote?pythonLink(name)+'#L'+top:new URL((options.prefix||'')+name,import.meta.url).href;
      function present(text){
        if(signal.aborted||ticket!==version||!body.isConnected)return;
        const lines=[];
        for(const [i,part] of text.split('\n').entries()){
          const line=document.createElement('span');
          line.className='dr-row';line.textContent=part||'\u200b';line.dataset.line=i+1;
          lines.push(line);
        }
        body.replaceChildren(...lines);
        if(remote){
          caption.textContent=t('SHA verified','哈希已核对');
          move(top,true);
        }else local.set(name,lines);
      }
      if(remote){
        caption.textContent='GitHub';body.replaceChildren();
        el(body,'span','dr-info',t('Checking SHA-256…','正在核对 SHA-256…'));
        getReference(name,signal).then(present).catch(()=>{
          if(signal.aborted||version!==ticket||!body.isConnected)return;
          body.replaceChildren();
          el(body,'span','dr-info',t('Verification unavailable. Open the pinned file on GitHub with the link above.',
            '无法核对该文件。上方链接可在 GitHub 中打开固定版本。'));
        });
      }else if(local.has(name))body.replaceChildren(...local.get(name));
      else present(files[name]);
    }
    if(remote||!body.children.length)return;
    caption.textContent=name.split('/').at(-1)+(live?' · '+top:'');
    if(live){active=body.children[top-1];active.classList.add('dr-now')}
    if(live||changed||force)move(top,changed||force);
  }
  function move(line,force){
    const target=body.children[line-1];if(!target)return;
    const box=scroll.getBoundingClientRect(),a=target.getBoundingClientRect();
    if(force||a.top<toolbar.getBoundingClientRect().bottom||a.bottom>box.bottom)
      scroll.scrollTop+=a.top-box.top-Math.max(52,box.height*.37);
  }
  picker.onchange=()=>draw(true);
  const resize=new ResizeObserver(()=>{
    if(!raw.hidden&&active?.isConnected)move(Number(active.dataset.line),false);
  });
  resize.observe(scroll);
  return {draw,close(){version++;resize.disconnect();local.clear()}};
}

export function inspector(task,files,t,signal,options={}){
  let draw=()=>{},close=()=>{};
  return {
    mount(raw,scroll){
      close();
      const panel=source(raw,scroll,task,files,t,signal,options);
      const intro=scroll.querySelector('.guide-text');
      const output=raw.closest('.dr-bench').querySelector('.watch output');
      const results=(options.report||report)(intro,t,task,el,anchor);
      close=()=>{panel.close();results.remove()};
      draw=()=>{
        if(!intro.hidden&&!results.isConnected)intro.append(results);
        panel.draw();
        if(output.title!==output.textContent)output.title=output.textContent;
      };
    },
    paint(){draw()},
    close(){close()},
  };
}
