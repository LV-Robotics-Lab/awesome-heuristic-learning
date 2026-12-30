import {physics,fetchLog,sourceURL,sourceSpec,logURL} from './engine.js';
import {controller,outcome,mm} from './trace.js';
import {court} from './court.js';
import {explain} from './guide.js';

function styles(){
  if(document.querySelector('link[data-tiny-return]'))return;
  const node=document.createElement('link');
  node.href=new URL('court.css',import.meta.url).href;
  node.dataset.tinyReturn='';node.rel='stylesheet';
  document.head.append(node);
}

const sourceLines={strike:[2,3],estimate:[4,10],meet:[11,18],pulse:[19,30],iteration:[63,63],
  solve:[64,74],limit:[75,93],test:[94,98],commit:[99,99],bounce:[2,4]};
function sourceView(signal){
  let raw,scroller,highlight,op,shown;
  const display=(current,force=false)=>{
    op=current;
    if(!raw||raw.hidden||(!force&&current===shown))return;
    shown=current;
    const lines=sourceLines[current];
    if(highlight){
      highlight.replaceWith(...highlight.childNodes);
      highlight=null;
    }
    if(!lines)return;
    const [start,end]=lines;
    highlight=document.createElement('mark');highlight.className='tt-line';
    const items=Array.from(raw.querySelectorAll('[data-src]')).slice(start-1,end);
    items[0].before(highlight);highlight.append(...items);
    const a=highlight.getBoundingClientRect(),b=scroller.getBoundingClientRect();
    if(a.top<b.top+3||a.bottom>b.bottom-4)scroller.scrollTop+=a.top-b.top-Math.max(10,(b.height-a.height)/2);
  };
  const observer=new ResizeObserver(()=>display(op,true));
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  const originals=(pre,el)=>{
    observer.disconnect();shown=null;highlight=null;raw=null;
    const text=pre.firstChild;
    if(text?.nodeType!==3||!text.textContent.includes('void act('))return;
    raw=pre;scroller=el;
    const block=document.createElement('span');
    for(const match of text.textContent.matchAll(/[^\n]+\n?|\n/g)){
      const line=document.createElement('span');
      line.dataset.src='';line.textContent=match[0];block.append(line);
    }
    text.replaceWith(block);observer.observe(scroller);
    requestAnimationFrame(()=>display(op,true));
  };
  return {originals,display};
}

function phase(s,t){
  const e=s.event||{},key=s.op;
  const attempt=['iteration','limit','solve','test'].includes(key);
  const which=s.seen<2?t('First plan','首次规划'):t('Correction','修正挥拍');
  if(attempt){
    const delta=key==='test'?(e.accepted?t('Accepted','采纳'):t('Rejected','拒绝')):t('Search','求解');
    return [which+'  '+e.step+' / 18',delta];
  }
  const time=s.ms+' ms';
  switch(key){
    case 'ready':case 'strike':return [t('Opponent strikes','对手击球'),t('Reading 1 / 2','观测 1 / 2')];
    case 'estimate':return [t('Bounce estimate','预判落点'),e.start+' ms'];
    case 'meet':return [t('Find contact','预测击球'),e.h+' ms'];
    case 'pulse':return [which,'+'+e.count+t(' pulses',' 段脉冲')];
    case 'commit':return [t('Commit swing','提交挥拍'),t('Loss ','误差 ')+e.loss.toFixed(3)];
    case 'approach':return [t('Incoming ball','来球'),t('First plan','首次规划')];
    case 'bounce':return [t('Measured bounce','实测落台'),t('Reading 2 / 2','观测 2 / 2')+' · Δ '+mm(s.bounceError)];
    case 'follow':return [t('Swing','挥拍'),time];
    case 'second':return [t('Second bounce','二次落台'),time];
    case 'cross':return [t('At the blade','到达拍面'),mm(s.offset)];
    case 'hit':return [t('Contact','触球'),time];
    case 'return':return [t('Return flight','回球飞行'),time];
    case 'net':return [t('Net clearance','过网余量'),mm(s.clearance)];
    case 'land':return [t('Landing','落点'),s.landing.slice(0,2).map(x=>x.toFixed(2)).join(', ')+' m'];
    case 'brake':return [t('Braking','制动'),time];
    case 'bounds':return [t('Limit check','约束检查'),(100*s.peakRatio).toFixed(1)+'%'];
    case 'audit':return [t('Contact check','碰撞检查'),s.audited+t(' frames',' 帧')];
    case 'result':return [outcome(s.result,t),s.foulView?t('Inspecting ','查看 ')+s.ms+' ms':s.collision>=0?t('Collision at ','碰撞于 ')+s.collision+' ms':s.result==='in'?s.landing.slice(0,2).map(x=>x.toFixed(2)).join(', ')+' m':t('Try another shot','试试其他来球')];
  }
}

export async function load({view,zh,signal,restart,refresh,seekTo}){
  styles();
  const t=(en,cn)=>zh?cn:en;
  let collection=new URL(location.href).searchParams.get('match')==='elite'?'elite':'pro';
  const [engine,shots]=await Promise.all([physics(signal),fetchLog(signal)]);
  if(signal.aborted)return;
  function numbers(){return shots[collection]}
  const initial=Number(new URL(location.href).searchParams.get('shot')??'16');
  let index=Number.isInteger(initial)&&initial>=0&&initial<numbers().length?initial:16;
  const task=controller(engine,numbers()[index],t),code=sourceView(signal);
  const block=document.createElement('div');
  block.className='tt-player';
  block.innerHTML=`
    <div class="tt-top">
      <select class="tt-set" aria-label="${t('Match group','比赛组别')}"><option value="pro">${t('Pro · 217','职业 · 217')}</option><option value="elite">${t('Elite · 393','精英 · 393')}</option></select>
      <button class="tt-prev" aria-label="${t('Previous shot','上一球')}">‹</button>
      <select class="tt-index" aria-label="${t('Shot number','来球编号')}"></select>
      <button class="tt-next" aria-label="${t('Next shot','下一球')}">›</button>
      <select class="tt-angle" aria-label="${t('Camera angle','相机视角')}">
        <option value="side">${t('Table','球桌')}</option><option value="bat">${t('Racket','球拍')}</option><option value="top">${t('Top','俯视')}</option>
      </select>
    </div>
    <div class="tt-scene">
      <canvas aria-label="${t('Eight-axis arm at a table tennis table. Drag to orbit.','球桌旁的八轴机械臂。拖动旋转视角。')}"></canvas>
      <div class="tt-status"><b></b><span></span></div>
      <div class="tt-key"><span>${t('Trial','预判')}</span><span>${t('Ball','球路')}</span></div>
    </div>
    <div class="tt-bottom">
      <a href="${logURL}" target="_blank" rel="noopener noreferrer">${t('Match data','比赛数据')} ↗</a>
      <button class="tt-bounce">${t('Bounce','落台')}</button>
      <button class="tt-hit">${t('Swing','挥拍')}</button>
      <button class="tt-end">${t('Finish','完成')}</button>
    </div>`;
  view.append(block);
  const q=s=>block.querySelector(s);
  const scene=court(q('canvas'));
  const set=q('.tt-set'),selected=q('.tt-index'),angle=q('.tt-angle');
  function updateOptions(){
    set.value=collection;
    selected.replaceChildren(...numbers().map((shot,i)=>new Option('#'+i+' · '+shot.player,String(i))));
    selected.value=String(index);
  }
  function open(i){
    index=(i+numbers().length)%numbers().length;selected.value=String(index);
    const url=new URL(location.href);
    url.searchParams.set('match',collection);
    url.searchParams.set('shot',index);url.searchParams.delete('line');
    history.replaceState(null,'',url);
    task.reset(numbers()[index]);restart();
  }
  updateOptions();
  set.onchange=()=>{collection=set.value;updateOptions();open(index)};
  selected.onchange=()=>open(Number(selected.value));
  q('.tt-next').onclick=()=>open(index+1);
  q('.tt-prev').onclick=()=>open(index-1);
  angle.onchange=()=>scene.camera(angle.value);
  const jump=arr=>{task.reset();seekTo(()=>arr.includes(task.detail().op))};
  q('.tt-bounce').onclick=()=>jump(['bounce']);
  q('.tt-hit').onclick=()=>jump(['hit','second','brake','bounds']);
  q('.tt-end').onclick=()=>{
    const s=task.detail();
    if(s.collision>=0&&s.result){
      s.foulView=!s.foulView;refresh();
    }else seekTo(()=>false,true);
  };

  return Object.assign(task,{
    source:sourceURL,sourceSpec,language:'C++ · Brotli 864 B',raw:'',guide:explain(t),
    liveSource:true,originals:code.originals,
    draw(){
      const s=task.viewState(),[label,number]=phase(s,t);
      scene.paint(s);code.display(s.op);
      block.dataset.step=s.op;block.dataset.seen=s.seen;
      block.dataset.result=s.result||'';
      block.dataset.index=index;block.dataset.ms=s.ms;
      q('.tt-status b').textContent=label;q('.tt-status span').textContent=number;
      q('.tt-end').textContent=s.collision>=0&&s.result?
        (s.foulView?t('Final pose','末态'):t('Collision','碰撞')):t('Finish','完成');
      const trial=q('.tt-key').firstChild;
      const planning=['test','solve','limit','iteration','commit'].includes(s.op)&&s.ghost;
      trial.hidden=!planning&&!['estimate','meet','pulse','approach','bounce'].includes(s.op);
      trial.textContent=planning?t('Trial','预判'):t('Estimate','预测');
    },
    destroy(){scene.destroy()}
  });
}
