import {mountFrame} from '../program-view/view.js?v=line2';
import {editor,url} from './editor.js';
import {graph,tasks,seeds} from './kernel.js';
import {sceneView} from './scene.js';
import {packet,visible,chapters,num} from './trace.js';

const id='kori-graphs',defaults={color:['queen12_12',6],clique:['brock200_1',3]};
const options=pairs=>pairs.map(([v,title])=>'<option value="'+v+'">'+title+'</option>').join('');
const menu=(name,title,pairs=[])=>'<select class="kg-'+name+'" aria-label="'+title+'">'+options(pairs)+'</select>';

function frame(t){
  return {
    id,style:new URL('./style.css',import.meta.url),link:url('color.cpp'),
    top:'<span class="kg-picker"></span>'+menu('task',t('Objective','任务'),[['color',t('Coloring','图着色')],['clique',t('Clique','最大团')]])+
      menu('graph',t('Graph','图实例'))+menu('seed',t('Seed','种子'),seeds.map(n=>[n,'#'+n])),
    html:`<div class="kg-panel">
      <div class="kg-results">
        <div class="kg-label"><span>${t('Mode','方法')}</span><b>${t('Browser','浏览器')}</b><span>${t('Author','作者')}</span></div>
        <div class="kg-modes"></div>
      </div>
      <div class="kg-toolbar">
        <div class="kg-view"><button data-view="steps">${t('Decisions','决策')}</button><button data-view="lines">${t('By line','逐行')}</button></div>
        ${menu('chapter',t('Search phase','搜索阶段'))}
      </div>
      <div class="kg-main">
        <canvas class="kg-canvas" role="img"></canvas>
        <div class="kg-info">
          <div class="kg-stats">${'<section><span></span><b></b></section>'.repeat(3)}</div>
          <span class="kg-focus"></span>
          <span class="kg-caption"></span>
        </div>
      </div>
      <div class="kg-bottom"><span class="kg-ref"></span><span class="kg-time"></span></div>
    </div>`
  };
}
export function mount(ctx){
  const {panel,signal,tr:t,svg,logisticsPicker}=ctx;
  mountFrame(ctx,frame(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),task=$('.kg-task'),choice=$('.kg-graph'),seed=$('.kg-seed'),chapter=$('.kg-chapter');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),prev=$('.rv-prev'),seek=$('.rv-seek'),end=$('.rv-end');
  const speed=$('.speed select'),expand=$('.enlarge'),wait=$('.rv-wait'),tabs=all('.kg-view button');
  const q=new URLSearchParams(location.search),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('.kg-picker').replaceWith(logisticsPicker(id));
  task.value=q.get('kgTask')==='clique'?'clique':'color';
  seed.value=seeds.includes(+q.get('kgSeed'))?q.get('kgSeed'):seeds[0];
  const byTask={color:{0:'DSATUR',1:'TabuCol',6:t('Hybrid','混合')},clique:{0:'GRASP',1:t('Local','局部'),4:t('Mixed','混合'),3:t('Spectral','谱筛选')}};
  let mode=q.has('kgMode')&&tasks[task.value].includes(+q.get('kgMode'))?+q.get('kgMode'):defaults[task.value][1];
  let cue=q.get('kgCue'),lines=cue==='lines',playing=false,failed=false,timer;
  let epoch=0,worker,dimensions,bytes,edges,refs,ref,table={},run,clips,part,pos,line,current,show;
  const display=sceneView(ctx);
  const ready=()=>!!run&&!failed&&!signal.aborted;
  const finished=()=>ready()&&part===clips.length-1&&(!lines||line===current.rows.length-1);
  const base=()=>clips.slice(0,part).reduce((a,c)=>a+c.count,0);
  const total=()=>clips.reduce((s,c)=>s+c.count,0);

  function controls(){
    const lock=!ready(),done=finished();
    bench.dataset.ready=String(!lock);bench.dataset.done=String(done);bench.classList.toggle('playing',playing);
    bench.dataset.playback=lines?'lines':'steps';
    const title=playing?t('Pause','暂停'):done?t('Replay','重播'):t('Play','播放');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';toggle.setAttribute('aria-label',title);
    const action=lines?t('Step line','下一行'):t('Next step','下一步');
    $('.step span').textContent=action;step.setAttribute('aria-label',action);
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    seek.disabled=toggle.disabled=chapter.disabled=reset.disabled=lock;
    step.disabled=end.disabled=lock||done;prev.disabled=lock||(!part&&!pos&&(!lines||!line));
    tabs.forEach(b=>{b.disabled=lock;b.setAttribute('aria-pressed',String((b.dataset.view==='lines')===lines))});
    all('.kg-modes button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.kgMode===mode)));
    $('.runstate').textContent=failed?t('Error','错误'):lock?t('Searching','搜索中'):playing?t('Running','运行中'):done?t('Complete','完成'):t('Paused','暂停');
    if(lock)return;
    seek.max=total()-1;seek.value=base()+pos;
    $('.rv-count').textContent=num(+seek.value+1)+' / '+num(total());
  }
  function pause(){clearTimeout(timer);playing=false;controls()}
  function fail(err){
    if(signal.aborted)return;
    failed=true;pause();wait.hidden=false;wait.textContent=t('Search failed.','搜索失败。');
    const small=document.createElement('small');small.textContent=String(err);wait.append(small);
  }
  function draw(){
    if(!ready())return;
    const row=current.rows[line];
    const colors=visible(current,line);
    display(edges,run,current,colors,choice.value.startsWith('queen'));
    show(row);chapter.value=String(part);
    Object.assign(bench.dataset,{objective:task.value,graph:choice.value,versionId:String(mode),score:String(run.score),
      phase:String(current.kind),cursor:String(base()+pos),line:String(row.n),file:row.file,step:String(pos),part:String(part)});
    controls();
  }
  function choose(which,index,where){
    if(!ready())return;
    part=which;pos=index;current=packet(edges,run,clips[part],pos,t);
    line=where==='start'?0:current.rows.length-1;draw();
  }
  function goto(k,where){
    if(!ready())return;
    k=Math.max(0,Math.min(total()-1,k));
    let i=0;while(k>=clips[i].count){k-=clips[i].count;i++}
    choose(i,k,where);
  }
  function advance(dir,sample=false){
    if(lines&&line+dir>=0&&line+dir<current.rows.length){
      line+=dir;draw();return;
    }
    let delta=dir;
    if(sample&&!lines&&pos<clips[part].count-1){
      delta=Math.min(clips[part].count-pos-1,Math.max(1,Math.ceil(clips[part].count/100)));
    }
    goto(base()+pos+delta,lines&&dir>0?'start':'end');
  }
  function play(){
    if(!ready())return;
    if(playing){pause();return}
    if(finished())goto(0,lines?'start':'end');
    playing=true;controls();
    function tick(){
      if(!ready()||!playing)return;
      advance(1,true);
      if(finished()){pause();return}
      schedule();
    }
    function schedule(){
      const c=clips[part];
      const delay=lines?195:pos===c.count-1?665:Math.max(56,Math.min(245,5200/c.count));
      timer=setTimeout(tick,delay/Number(speed.value));
    }
    schedule();
  }
  function startMode(){
    pause();failed=false;run=table[mode];
    $('.program-size').textContent=byTask[task.value][mode]+' · C++';
    if(!run){
      wait.hidden=false;wait.textContent=t('Searching the graph…','正在搜索图…');controls();return;
    }
    wait.hidden=true;
    clips=chapters(run,t);
    chapter.innerHTML=options(clips.map((clip,i)=>[i,clip.label]));
    const budget=task.value==='color'?150:180;
    $('.kg-time').textContent=t('Time ','用时 ')+(run.us/1000).toFixed(1)+' / '+budget+' ms';
    $('.kg-time').title=num(run.starts)+t(' attempts · ',' 次尝试 · ')+num(run.steps)+t(' updates',' 次更新');
    $('.kg-ref').textContent=(task.value==='color'?t('Fewer colors','颜色越少越好'):t('Larger clique','团越大越好'))+
      (ref?t(' · Target ',' · 目标 ')+ref.target:t(' · Extra trial',' · 额外试验'));
    $('.blurb').textContent=task.value==='color'?
      t('Keep adjacent vertices apart by color. Choose a phase to inspect an attempt. The final answer keeps the best legal coloring.',
        '相邻顶点不能同色。切换阶段可查看一次尝试，最终展示保留的最佳合法着色。'):
      t('Every pair in a clique must share an edge. Switch between attempts to inspect new members and one-for-one exchanges.',
        '团内任意两点都必须相连。切换尝试可查看新成员加入和一对一交换。');
    goto(cue==='end'?total()-1:0,lines&&cue!=='end'?'start':'end');
    if(cue!=='end'&&cue!=='first'&&!reduce)play();
    cue=null;
  }
  function save(){
    const p=new URL(location.href);
    for(const [k,v] of [['kgTask',task.value],['kgGraph',choice.value],['kgMode',mode],['kgSeed',seed.value]])p.searchParams.set(k,v);
    p.searchParams.delete('kgCue');history.replaceState(history.state,'',p);
  }
  function solve(){
    const selected=task.value,name=choice.value,meta=dimensions[name],modes=tasks[selected],id=++epoch;
    edges=graph(meta,bytes);table={};ref=refs[selected][name]?.[seed.value];
    $('.original-link').href=url(selected==='color'?'color.cpp':'search.cpp');
    $('.kg-modes').innerHTML=modes.map(m=>'<button data-kg-mode="'+m+'"><span>'+byTask[selected][m]+'</span><output>…</output><span>'+
      (ref?.[m]??'—')+'</span></button>').join('');
    all('.kg-modes button').forEach(b=>{
      b.onclick=()=>{mode=+b.dataset.kgMode;save();startMode()};
    });
    startMode();
    worker?.terminate();
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onerror=e=>{if(id===epoch)fail(e.message)};
    worker.onmessage=({data})=>{
      if(data.id!==epoch||signal.aborted)return;
      if(data.error){fail(data.error);return}
      const result=data.run;table[result.mode]=result;
      const b=$('[data-kg-mode="'+result.mode+'"]');
      b.querySelector('output').textContent=String(result.score);
      b.title=t('Mode ','模式 ')+result.mode+' · '+num(result.starts)+t(' attempts',' 次尝试');
      if(result.mode===mode)startMode();
      if(modes.every(m=>table[m]))worker.terminate();
    };
    worker.postMessage({task:selected,id,selected:mode,meta:{...meta,offset:0},bytes:edges.bits.slice(),seed:+seed.value});
  }
  function populate(name){
    choice.replaceChildren();
    for(const normal of [true,false]){
      const group=document.createElement('optgroup');
      group.label=normal?t('Published set','原题集'):t('Other graphs · extra trials','其他图 · 额外试验');
      for(const [key,d] of Object.entries(dimensions))if((d.task===task.value)===normal)group.append(new Option(key,key));
      choice.append(group);
    }
    choice.value=Object.hasOwn(dimensions,name)?name:defaults[task.value][0];
  }
  seed.onchange=choice.onchange=()=>{if(dimensions){save();solve()}};
  task.onchange=()=>{if(dimensions){mode=defaults[task.value][1];populate();save();solve()}};
  chapter.onchange=()=>{pause();choose(+chapter.value,0,lines?'start':'end')};
  toggle.onclick=play;step.onclick=()=>{pause();advance(1)};prev.onclick=()=>{pause();advance(-1)};
  reset.onclick=()=>{pause();goto(0,lines?'start':'end')};end.onclick=()=>{pause();goto(total()-1,'end')};
  seek.oninput=()=>{const i=+seek.value;pause();goto(i,lines?'start':'end')};
  for(const tab of tabs)tab.onclick=()=>{
    if(tab.getAttribute('aria-pressed')==='true')return;
    pause();lines=tab.dataset.view==='lines';line=lines?0:current.rows.length-1;draw();
  };
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');document.body.classList.toggle('big-lab',big);controls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker?.terminate();document.body.classList.remove('big-lab');
  },{once:true});
  wait.textContent=t('Loading graphs…','正在加载图…');controls();
  function csv(task,contents){
    const out={};
    for(const line of contents.trim().split(/\r?\n/).slice(1)){
      const r=line.split(','),[name,seed,mode]=r,color=task==='color';
      out[name]??={};out[name][seed]??={target:+r[color?5:3]};out[name][seed][mode]=+r[color?7:4];
    }
    return out;
  }
  async function load(f){
    const r=await fetch(new URL(f,import.meta.url),{signal});
    if(!r.ok)throw Error(f+' · '+r.status);
    return f.endsWith('.bin')?new Uint8Array(await r.arrayBuffer()):r.text();
  }
  const files=['color.cpp','board.hpp','orbit.hpp','partial.hpp','search.cpp','band.hpp'];
  Promise.all(['graphs.json','adjacency.bin','color.csv','clique.csv',...files.map(f=>f+'.txt')].map(load)).then(([raw,adj,color,clique,...src])=>{
    if(signal.aborted)return;
    dimensions=JSON.parse(raw);bytes=adj;refs={color:csv('color',color),clique:csv('clique',clique)};
    show=editor(ctx,Object.fromEntries(files.map((name,i)=>[name,src[i]])),i=>{pause();lines=true;line=i;draw()},pause);
    populate(q.get('kgGraph'));solve();
  }).catch(fail);
}
