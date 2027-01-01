import {upstream,names} from './source.js';
import {captions,nameOf} from './labels.js';
import {records} from './report.js';
import {put} from './ui.js';
import {tag} from '../program-view/view.js';

export function pane(ctx,pause,seek,select){
  const {panel,tr:t,pretty}=ctx;
  const $=q=>panel.querySelector(q);
  const scroll=$('.scrollcode'),area=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw');
  const file=raw.querySelector('select'),link=raw.querySelector('a'),original=raw.querySelector('pre');
  const title=$('.program-size'),watch=$('.watch span'),value=$('.watch output'),where=$('.rv-location');
  const switches=[...panel.querySelectorAll('[data-version]')];
  const cap=captions(t);
  const head=document.createElement('div');head.className='ant-live';scroll.before(head);
  const number=tag(head,'span'),path=tag(head,'code'),calls=tag(head,'button');
  const stack=tag(scroll,'div','ant-stack');
  const logs=tag(area,'details','ant-vars'),logName=tag(logs,'summary'),logValues=tag(logs,'pre');
  const weights=tag(logs,'button','ant-parameters',t('Inspect all parameters ↗','查看全部参数 ↗'));
  weights.onclick=()=>{
    switchTo('raw');
    showOriginal(run.version===10?'H10 · C, W':'H9 · V');
  };
  const windowCode=tag(area,'div','ant-src');
  const sourceLink='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/patch-antenna/';
  const hint=t('Select a starting board, then run both models.',
    '选一块起始板，再运行两个模型。');
  const hintNode=tag(scroll,'div','ant-empty');
  const intro=tag(hintNode,'p','',hint);
  const options=tag(hintNode,'div','ant-options');
  const heading=tag(options,'div');
  tag(heading,'span','',t('Chrome results · Power RMSE','Chrome 复测 · 功率 RMSE'));
  tag(heading,'span','','H9');tag(heading,'span','','H10');
  const samples=[
    [3,'U',t('A slot redirects the current','开槽改变电流路径')],
    [20,'E',t('Both miss the 0.1 threshold','两版误差都超过 0.1')],
    [36,'E',t('H9 has the lower error','H9 误差更小')],
    [28,'parasitics',t('Low power error hides a large phase error','功率误差小，相位误差大')]
  ];
  const presets=samples.map(([k,shape,summary])=>{
    const line=tag(options,'button');
    const label=nameOf(t,['historical',k,shape]);
    const card=tag(line,'span');
    tag(card,'b','',label);tag(card,'small','',summary);
    const values=[tag(line,'span','','—'),tag(line,'span','','—')];
    line.onclick=()=>select(k);
    return {k,label,line,values};
  });
  records(ctx.signal).then(data=>{
    if(ctx.signal.aborted)return;
    for(const {k,values} of presets){
      values.forEach((node,n)=>{
        put(node,data[k][n].toFixed(5));
        node.classList.toggle('ant-miss',data[k][n]>=.1);
      });
    }
  }).catch(()=>{options.hidden=true});
  function preview(i,loading){
    let title=(i<64?t('Original','原'):t('New','新'))+' '+String(i%64).padStart(2,'0');
    for(const {k,line,label} of presets){
      line.disabled=loading;
      line.setAttribute('aria-pressed',String(i===k));
      if(k===i)title=label;
    }
    return title;
  }
  const files=tag(hintNode,'div','ant-review');
  for(const key of names){
    const a=tag(files,'a','',key.split('/').at(-1)+' ↗');
    a.href=upstream+key;a.target='_blank';a.rel='noreferrer';
  }
  let info,run,at=0,mode='trace',tree=false,events,seen,mark={};
  function init(meta){
    info=meta;
    file.replaceChildren(...Object.keys({...info.source,...info.parameters}).map(n=>new Option(n,n)));
  }
  function showOriginal(target,line){
    if(!info)return;
    if(target)file.value=target;
    const key=file.value;
    const source=info.source[key]??info.parameters[key];
    const lines=source.split('\n');
    const url=key==='score.py'?sourceLink+key:key.startsWith('H9')?
      upstream+'results/antenna/stage1.csv':upstream+'src/antenna/'+(key.startsWith('H10')?'stage2.py':key);
    link.href=url+(line?'#L'+line:'');
    original.replaceChildren();
    let active;
    if(!line)original.textContent=source;
    else{
      original.append(lines.slice(0,line-1).join('\n')+'\n');
      active=tag(original,'mark','',lines[line-1]||' ');
      original.append('\n'+lines.slice(line).join('\n'));
    }
    put(watch,key);put(value,line?'L'+line:lines.length+' '+t('lines','行'));
    scroll.scrollTop=0;
    if(active)center(active);
  }
  function center(n){
    const box=n.getBoundingClientRect(),p=scroll.getBoundingClientRect();
    if(box.bottom>p.bottom-7||box.top<p.top+7)scroll.scrollTop+=box.top-p.top-(p.height-box.height)*.45;
  }
  function reset(){
    at=0;run=events=seen=null;mark={};tree=false;mode='trace';
    file.selectedIndex=0;put(title,'H9 / H10');render();
  }
  function use(result){
    run=result;events=run.events;
    put(title,'H'+run.version);
    seen=new Map();
    events.forEach(([id,n,op],i)=>{
      if(op==='in'||op==='line'){
        const key=run.calls[id][1]+'/'+n;
        if(!seen.has(key))seen.set(key,[]);
        seen.get(key).push(i);
      }
    });
  }
  function switchTo(next){
    if(next!=='trace')pause();
    mode=next;tree=false;render();
  }
  function drawTree(current){
    if(!stack.childElementCount||stack._run!==run){
      stack._run=run;stack.replaceChildren();
      const top=tag(stack,'div','ant-stack-title');
      tag(top,'b','',t('Python calls','Python 调用'));
      tag(top,'span','',t('Enter','进入'));tag(top,'span','',t('Exit','退出'));
      const depth=[];
      for(const [i,[par,src,name,l,r,caller]] of run.calls.entries()){
        const row=tag(stack,'div');
        depth[i]=par===-1?0:depth[par]+1;
        const fn=tag(row,'button','',depth[i]?'↳ '+name:name);
        fn.style.paddingLeft=Math.min(64,depth[i]*11)+'px';
        fn.title=src+' · '+(par<0?t('entry','入口'):run.calls[par][2]+' L'+caller);
        const enter=tag(row,'button','',String(l+1));
        const leave=tag(row,'button','',(events[r][2]==='yield'?'↥ ':'')+String(r+1));
        fn.onclick=enter.onclick=()=>{tree=false;seek(l)};
        leave.onclick=()=>{tree=false;seek(r)};
      }
    }
    for(const [i,call] of run.calls.entries()){
      const line=stack.children[i+1],exit=line.lastElementChild;
      line.hidden=call[3]>at;
      exit.disabled=call[4]>at;
      put(exit,exit.disabled?'…':(events[call[4]][2]==='yield'?'↥ ':'')+String(call[4]+1));
    }
    stack.querySelector('.on')?.classList.remove('on');
    const active=stack.children[current+1];
    active.classList.add('on');center(active);
  }
  function drawLine(src,n,op,note){
    const lines=info.source[src].split('\n');
    const j0=Math.max(0,n-7),j1=Math.min(lines.length,n+8);
    const items=document.createDocumentFragment();
    let active;
    for(let j=j0;j<j1;j++){
      if(!lines[j].trim())continue;
      const current=j===n-1,list=seen.get(src+'/'+(j+1));
      const row=tag(items,'div',current?'on':list?'':'ant-skip');
      const btn=tag(row,'button','statement');
      tag(btn,'b','',String(j+1));
      const code=tag(btn,'code');
      // H9 line 3 is an encoded payload. It remains intact in Original.
      if(src==='stage1.py'&&j===2)put(code,'V   ·   993 × float64');
      else code.append(pretty(lines[j]));
      if(current)active=btn;
      if(!list)btn.disabled=true;
      else{
        btn.title=t('Inspect this executed line','查看这一行的实际执行状态');
        btn.onclick=()=>seek(list.find(x=>x>at)??list[0]);
      }
    }
    windowCode.replaceChildren(items);
    put(logName,src+' · L'+n+'   '+eventName(op));
    put(logValues,note?note.split('  ·  ').join('\n'):t('No assignment on this line.','此行没有变量赋值。'));
    logs.hidden=false;
    if(active)center(active);
  }
  function eventName(op){
    return {in:t('Enter','进入'),out:t('Return','返回'),yield:t('Yield','产出'),line:t('Executed','已执行')}[op];
  }
  function explain(){
    const notes=[
      [t('What is computed?','在计算什么？'),
        t('At 5 GHz the program estimates two complex electric field components in 456 directions. The only input that varies is a 64 × 64 binary mask. The ground, 1.524 mm substrate and centered 50 Ω feed stay fixed.',
          '程序预测 5 GHz 下 456 个方向的两个复电场分量。唯一变化的输入是 64 × 64 二值掩膜，接地层、1.524 毫米基板和中央 50 Ω 馈点固定。')],
      [t('What did the search learn?','搜索改进了什么？'),
        t('H9 estimates current from geometry. H10 solves for propagation and fits the effect of exposed edges. Four rounds compared 156 radiation configurations on 271 training boards. A separate 64 boards guided the final choice.',
          'H9 由几何结构估算电流。H10 求解传播过程，拟合裸露边缘的影响。作者进行了四轮搜索，在 271 块训练板上比较 156 种辐射配置，另用 64 块验证板选择最终版本。')],
      [t('How to read this trace','怎么读执行记录？'),
        t('Play moves between measured checkpoints. Step visits each recorded Python event. Lines show values after the statement has run. Calls lists entries, returns and generator resumptions, excluding library internals. An array preview gives its shape and first element.',
          '自动播放依次经过实测节点。单步逐项查看 Python 事件。行值在语句执行后记录。调用表包含进入、返回和生成器恢复，不展开库内实现。数组预览列出形状和首元素。')],
      [t('Where are the parameters?','参数在哪里？'),
        t('Original includes the source, 993 decoded H9 values and seven constants. H10 has six shared parameters, 26 complex coefficients C, 144 complex weights W and 144 integer link IDs. The reference field is used only after predict returns.',
          '原始代码页可查看源文件、H9 的 993 个压缩数值和 7 个公式常量。H10 另有 6 个共享参数、26 个复系数 C、144 个复权重 W 和 144 个连接编号。预测返回后才用参考场评分。')],
      [t('What is the reference?','参考值是什么？'),
        t('The white mesh is a stored finite-difference time-domain simulation. Its substrate spans only one grid cell. The program never runs this expensive simulation here. Test boards are symmetric, with a solid 4 × 4 center pad.',
          '白色网格来自已保存的时域有限差分仿真，基板厚度只占一格。页面直接读取该参考场。测试掩膜满足对称约束，中央 4 × 4 区域全为金属。')]
    ];
    if(mark.tag)notes.unshift(cap[mark.tag]);
    guide.replaceChildren();
    for(const [label,body] of notes){
      const section=tag(guide,'section');
      tag(section,'strong','',label);tag(section,'p','',body);
    }
    if(info){
      const foot=tag(guide,'section');
      tag(foot,'p','',t('H9 unpacks its original LZMA payload and checks all 993 values against the published CSV.','H9 解压原始 LZMA 参数，并与作者 CSV 逐项核对 993 个数值。'));
      tag(foot,'small','','Python '+info.versions[0]+' · NumPy '+info.versions[1]+' · SciPy '+info.versions[2]);
      const more=tag(foot,'a','',t('Search and ablations ↗','搜索和消融实验 ↗'));
      more.href=upstream+'ANTENNA.md#L200-L225';more.target='_blank';more.rel='noreferrer';
    }
    scroll.scrollTop=0;
  }
  function render(){
    switches.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.version===mode)));
    const live=mode==='trace';
    head.hidden=!live||!run;
    area.hidden=!live||tree||!run;stack.hidden=!live||!tree||!run;
    guide.hidden=mode!=='guide';raw.hidden=mode!=='raw'||!info;
    hintNode.hidden=!!run||mode==='guide'||(mode==='raw'&&info);
    files.hidden=mode!=='raw';options.hidden=mode!=='trace';
    put(intro,mode==='raw'?t('Open any file at the fixed revision. Load both models to inspect parameters in this panel.',
      '可单独打开固定版本的原件。加载两版模型后，这里也能查看全部参数。'):hint);
    where.hidden=!run||mode==='raw';
    $('.editor').classList.toggle('ant-on',!head.hidden);
    if(mode==='guide'){explain();put(watch,t('Guide','讲解'));put(value,mark.tag?cap[mark.tag][0]:'');return}
    if(mode==='raw'&&info){
      const e=run?.events[at];showOriginal(e?run.calls[e[0]][1]:'stage2.py',e?.[1]);return;
    }
    if(!run){
      put(watch,t('Input','输入'));put(value,'64 × 64  ·  5 GHz');
      return;
    }
    const [cur,n,op,note]=events[at],parts=[];
    for(let i=cur;i>=0;i=run.calls[i][0])parts.unshift(run.calls[i][2]);
    put(number,(at+1)+' / '+events.length);
    put(path,parts.join(' › '));path.title=path.textContent;path.scrollLeft=path.scrollWidth;
    put(calls,tree?t('Code','代码'):t('Calls','调用')+' · '+run.calls.filter(c=>c[3]<=at).length);
    put(watch,eventName(op));
    put(value,note||parts.at(-1));value.title=note;
    put(where,'L'+n);where.title=t('View the original line','定位原始语句');
    if(tree)drawTree(cur);else drawLine(run.calls[cur][1],n,op,note);
  }
  for(const b of switches)b.onclick=()=>switchTo(b.dataset.version);
  calls.onclick=()=>{pause();tree=!tree;render()};
  file.onchange=()=>showOriginal();
  where.onclick=()=>switchTo('raw');
  logs.addEventListener('toggle',()=>{if(logs.open){pause();scroll.scrollTop=0}});
  value.onclick=()=>{if(mode==='trace'){tree=false;logs.open=true;render();scroll.scrollTop=0}};
  reset();
  return {init,reset,use,preview,
    live(){mode='trace';tree=false;logs.open=false},
    show(i,m){at=i;mark=m;render()}
  };
}
