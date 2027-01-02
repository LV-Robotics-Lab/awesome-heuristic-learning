import {mountFrame} from '../program-view/view.js?v=line2';
import {editor,url} from './editor.js';
import {boardView} from './board.js';
import {trace,at,number} from './trace.js';

const id='kori-puzzle15',versions=[1,2,4];
const opts=pairs=>pairs.map(([v,title])=>'<option value="'+v+'">'+title+'</option>').join('');
const menu=(name,label,pairs=[])=>'<select class="fp-'+name+'" aria-label="'+label+'">'+opts(pairs)+'</select>';
function ui(t){
  const names=[t('1 · Lines','1 · 线性冲突'),t('2 · One split','2 · 单分组'),t('4 · Three splits','4 · 三分组')];
  return {
    id,style:new URL('./style.css',import.meta.url),link:url('solve.cpp'),
    top:'<span class="fp-picker"></span>'+menu('set',t('Board set','题集'),[['korf','Korf'],['generated',t('Generated','随机生成')]])+
      menu('case',t('Puzzle number','题号'),Array.from({length:100},(_,i)=>[i+1,'#'+(i+1)])),
    html:`<div class="fp-stage">
      <div class="fp-variants" role="group" aria-label="${t('C++ expansions by version','各版本 C++ 节点扩展数')}">
        ${versions.map((v,i)=>'<button data-v="'+v+'"><span>'+names[i]+'</span><output>…</output></button>').join('')}
      </div>
      <div class="fp-controls">
        <div class="fp-view"><button data-play="moves">${t('Moves','走法')}</button><button data-play="lines">${t('By line','逐行')}</button></div>
        <label>${t('Threshold','阈值')} ${menu('round',t('IDA* threshold','IDA* 阈值'))}</label>
        <output class="fp-move"></output>
      </div>
      <div class="fp-main">
        <div class="fp-desk"><div class="fp-tiles" role="img"></div></div>
        <div class="fp-side">
          <section><span>${t('Depth + estimate','深度 + 估计')}</span><output class="fp-bound"></output></section>
          <section><span class="fp-metric-label"></span><div class="fp-partitions"></div>
            <div class="fp-breakdown"></div><div class="fp-caption"></div></section>
          <section><span>${t('Expanded / total','已展开 / 总计')}</span><output class="fp-viewcount"></output></section>
        </div>
      </div>
      <div class="fp-branch"><b class="fp-branch-title"></b><span></span></div>
      <div class="fp-siblings" role="group" aria-label="${t('Tried alternatives','尝试过的其他分支')}"></div>
    </div>`
  };
}
export function mount(ctx){
  const {panel,signal,svg,tr:t,logisticsPicker}=ctx;
  mountFrame(ctx,ui(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),q=new URLSearchParams(location.search),set=$('.fp-set'),choice=$('.fp-case'),round=$('.fp-round');
  const variants=all('[data-v]'),tabs=all('[data-play]'),speed=$('.speed select'),expand=$('.enlarge');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),prev=$('.rv-prev'),seek=$('.rv-seek'),end=$('.rv-end');
  const wait=$('.rv-wait'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  $('.fp-picker').replaceWith(logisticsPicker(id));
  $('.program-size').textContent='IDA* · C++';
  set.value=q.get('p15Set')==='generated'?'generated':'korf';
  choice.value=choice.querySelectorAll('option')[+q.get('p15Case')-1]?.value||'1';
  let version=versions.includes(+q.get('p15Mode'))?+q.get('p15Mode'):4;
  let run,program,data,show,board,cue=q.get('p15Cue'),table={},epoch=0,pos=0,timer;
  let playing=false,failed=false,lines=cue==='lines';
  const active=()=>program&&!failed&&!signal.aborted;
  const current=()=>lines?pos:at(program,pos).g;
  const max=()=>lines?program.events.length-1:program.moves.length-1;
  const finished=()=>!!program&&current()>=max();
  function updateControls(){
    const lock=!active(),complete=finished();
    bench.dataset.ready=String(!lock);bench.dataset.done=String(complete);
    bench.dataset.mode=lines?'lines':'moves';bench.classList.toggle('playing',playing);
    const label=playing?t('Pause','暂停'):complete?t('Replay','重播'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    toggle.setAttribute('aria-label',label);prev.setAttribute('aria-label',prev.title);
    step.setAttribute('aria-label',lines?t('Step line','下一行'):t('Step move','下一步'));
    $('.step span').textContent=lines?t('Step line','下一行'):t('Next move','下一步');
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    prev.disabled=lock||current()===0;step.disabled=end.disabled=lock||complete;
    seek.disabled=toggle.disabled=reset.disabled=round.disabled=lock;
    for(const tab of tabs){
      tab.disabled=lock;tab.setAttribute('aria-pressed',String((tab.dataset.play==='lines')===lines));
    }
    for(const btn of variants)btn.setAttribute('aria-pressed',String(+btn.dataset.v===version));
    $('.runstate').textContent=failed?t('Error','错误'):lock?t('Searching','搜索中'):playing?t('Running','运行中'):
      complete?t('Complete','完成'):t('Paused','暂停');
    if(lock)return;
    seek.max=max();seek.value=current();seek.setAttribute('aria-label',lines?t('Source stop','源码停点'):t('Move','步数'));
    $('.rv-count').textContent=lines?(pos+1)+' / '+program.events.length:current()+' / '+max();
  }
  function pause(){
    clearTimeout(timer);playing=false;updateControls();
  }
  function fail(error){
    if(signal.aborted)return;
    failed=true;pause();wait.hidden=false;wait.textContent=t('Search failed.','求解失败。');
    const small=document.createElement('small');small.textContent=error;wait.append(small);
  }
  function draw(animate=false){
    if(!active())return;
    const scene=at(program,pos);
    board.display(program,scene,animate);show(scene.event);
    bench.dataset.cursor=String(pos);bench.dataset.depth=String(scene.g);
    bench.dataset.steps=String(run.steps);bench.dataset.expanded=String(run.expanded);
    bench.dataset.limit=String(program.limit);bench.dataset.status=scene.node.status;
    bench.dataset.versionId=String(version);
    $('.fp-branch span').textContent=program.solved?t('Solution','成功路径'):
      program.round.end===4000000?t('Last attempt · limit','最后一次尝试 · 预算尽'):t('Last attempt','最后一次尝试');
    updateControls();
  }
  function jump(i,animate=false){
    if(!active())return;
    pause();pos=Math.min(program.events.length-1,Math.max(0,i));draw(animate);
  }
  function goTo(i,animate=true){
    if(!active())return;
    const k=Math.min(max(),Math.max(0,i));
    jump(lines?k:program.moves[k],animate);
  }
  function chooseSibling(dir){
    if(typeof dir==='number'){lines=false;goTo(dir,false);return}
    const d=at(program,pos).node.depth;
    const j=program.neighbors[d][dir];
    if(j===undefined)return;
    lines=true;jump(j,true);
  }
  function play(){
    if(!active())return;
    if(playing){pause();return}
    if(finished())goTo(0,false);
    playing=true;updateControls();
    // In move playback, show the actual swap stop before the recursive call.
    // The retained branch then advances one slide. By line also shows failed siblings.
    let second=0;
    function next(){
      if(!active()||!playing)return;
      if(second){pos=second;second=0}
      else if(lines)pos++;
      else{
        const dest=program.moves[current()+1];
        const e=program.events[dest];
        const swap=e.packet.rows.find(r=>r.n===68&&r.file==='solve.cpp');
        if(swap&&dest<program.moves.at(-1)){pos=swap.pos;second=dest}
        else pos=dest;
      }
      if(finished())playing=false;
      draw(!reduce);
      if(playing)schedule();
    }
    function schedule(){
      const ms=(lines?180:second?245:300)/Number(speed.value);
      bench.style.setProperty('--fp-duration',Math.min(ms*.88,240)+'ms');
      timer=setTimeout(next,ms);
    }
    schedule();
  }
  function chooseRound(){
    pause();
    const row=run.rounds[Number(round.value)];
    program=trace(run,row,t);
    board.reset();
    pos=lines?0:program.moves[0];
    wait.hidden=true;draw();
  }
  function showVersion(){
    pause();failed=false;
    if(!table[version]){
      wait.hidden=false;wait.textContent=version===1?t('Searching with linear conflicts…','正在计算线性冲突并搜索…'):
        t('Building five-tile tables and searching…','正在生成五滑块表并搜索…');
      program=null;updateControls();return;
    }
    run=table[version];
    round.innerHTML=opts(run.rounds.map((r,i)=>[i,String(r.limit)]));
    round.value=run.rounds.length-1;
    round.title=run.rounds.map(r=>r.limit+' · '+number(r.end-r.start)).join('\n');
    $('.blurb').textContent=t('Compare expansion counts. Choose a threshold and select an explored move. The blank belongs in the upper left.',
      '同一题对比各版扩展次数。切换阈值，点选已探索走法。目标空格在左上。');
    chooseRound();
    if(cue==='end')goTo(max(),false);
    else if(cue!=='first'&&!reduce)play();
    cue=null;
  }
  function solve(){
    const id=++epoch;
    table={};for(const b of variants)b.querySelector('output').textContent='…';
    showVersion();
    for(const v of [version,...versions.filter(v=>v!==version)]){
      worker.postMessage({id,board:data[set.value][Number(choice.value)-1],version:v});
    }
  }
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data:{id,run:reply,error}})=>{
    if(signal.aborted||id!==epoch)return;
    if(error){fail(error);return}
    table[reply.version]=reply;
    const button=variants.find(b=>Number(b.dataset.v)===reply.version);
    button.querySelector('output').textContent=reply.steps<0?t('4M · limit','400万 · 预算尽'):number(reply.expanded);
    button.title=number(reply.expanded)+t(' expansions · ',' 次展开 · ')+(reply.steps<0?t('Unresolved','未解出'):reply.steps+t(' moves',' 步'));
    if(reply.version===version)showVersion();
  };
  function saveQuery(){
    const u=new URL(location.href);
    for(const [k,v] of [['p15Set',set.value],['p15Case',choice.value],['p15Mode',version]])u.searchParams.set(k,v);
    u.searchParams.delete('p15Cue');history.replaceState(history.state,'',u);
  }
  for(const which of [set,choice])which.onchange=()=>{if(data){saveQuery();solve()}};
  for(const b of variants)b.onclick=()=>{if(data){version=+b.dataset.v;saveQuery();showVersion()}};
  for(const b of tabs)b.onclick=()=>{
    if(!active()||b.getAttribute('aria-pressed')==='true')return;
    pause();const depth=at(program,pos).g;
    lines=b.dataset.play==='lines';
    if(lines)jump(0);else goTo(depth,false);
  };
  round.onchange=chooseRound;
  toggle.onclick=play;step.onclick=()=>goTo(current()+1);prev.onclick=()=>goTo(current()-1);
  reset.onclick=()=>goTo(0,false);end.onclick=()=>goTo(max(),false);seek.oninput=()=>goTo(+seek.value,false);
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');document.body.classList.toggle('big-lab',big);updateControls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab');
  },{once:true});
  wait.textContent=t('Loading boards…','加载题目…');updateControls();
  async function load(name){
    const r=await fetch(new URL(name,import.meta.url),{signal});
    if(!r.ok)throw Error(name+' · '+r.status);return r.text();
  }
  Promise.all(['boards.json','solve.cpp.txt','patterns.h.txt'].map(load)).then(([raw,src,patterns])=>{
    if(signal.aborted)return;
    data=JSON.parse(raw);board=boardView(ctx,patterns,chooseSibling,pause);
    show=editor(ctx,{'solve.cpp':src,'patterns.h':patterns},i=>{lines=true;jump(i)},pause);
    solve();
  }).catch(e=>fail(e.message));
}
