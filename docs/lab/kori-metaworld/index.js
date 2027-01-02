import {view} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {listing} from './lines.js';
import {tasks,phases,explain} from './guide.js';

const id='kori-metaworld';
const root='https://github.com/koriyoshi2041/heuristic-learning-experiments/';
const commit='1eee18e784b768a96a762386da5f245502f4fa72';
const env='https://github.com/Farama-Foundation/Metaworld/blob/7ea2b501c4a698c8533cdc55a396fe2734e2649d/metaworld/policies/';
const link=f=>f.startsWith('sawyer_')?env+f:f.endsWith('.py')?root+'blob/'+commit+'/extensions/metaworld/'+f:
  'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/'+id+'/'+f;
const number=(n,d=3)=>Number(n).toFixed(d);
function display(x){
  if(x==null)return '—';
  if(typeof x==='number')return Number.isInteger(x)?String(x):number(x,4);
  if(ArrayBuffer.isView(x)||Array.isArray(x))return '['+Array.from(x,display).join(', ')+']';
  if(typeof x==='object')return Object.entries(x).map(([k,v])=>k+' '+display(v)).join(' · ');
  return String(x);
}
const mm=x=>number(x*1000,1)+' mm';
export function mount(context){
  const {tr:t}=context;
  const select=(key,title,body='')=>'<select class="km-'+key+'" aria-label="'+title+'">'+body+'</select>';
  const opts=[['work',t('Workspace','桌面')],['arm',t('Full arm','全景')],['grip',t('Gripper','跟随夹爪')],['top',t('Top','俯视')]];
  view(context,{
    id,style:new URL('./style.css',import.meta.url),link:root+'tree/'+commit+'/extensions/metaworld',
    top:'<span class="km-picker"></span>'+select('task',t('Task','任务'))+select('version',t('Controller','控制器'))+select('seed',t('Start seed','开局种子')),
    html:`<div class="km-view">
      <canvas aria-label="${t('Sawyer arm and task objects. Drag to orbit or scroll to zoom.','Sawyer 机械臂和操作物体。拖动旋转，滚动缩放。')}"></canvas>
      <div class="km-head">
        <output class="km-clock"></output><output class="km-stage"></output>
        ${select('mode',t('Camera','相机'),opts.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join(''))}
        <button class="km-home" title="${t('Recenter camera','重置视角')}" aria-label="${t('Recenter camera','重置视角')}">⌖</button>
      </div>
      <div class="km-badges">
        <span class="km-key">${t('Goal','目标')}</span>
        <output class="km-error"></output><output class="km-now"></output>
      </div>
    </div>
    <div class="km-stats">
      <div class="km-action">${['Δx','Δy','Δz',t('Grip','夹爪')].map((a,i)=>'<div><span>'+a+'</span><output>—</output><i><b></b></i></div>').join('')}</div>
      <div class="km-chart"><canvas width="1000" height="16" aria-label="${t('Each green interval shows successful steps. The last band is steps 451 to 500.','绿色区间是已达标步。右边一段是第 451 至 500 步。')}"></canvas></div>
      <div class="km-jumps">
        <button class="km-first" disabled>${t('First hit','首次达标')}<output></output></button>
        <button class="km-final" disabled>${t('Last 50','末 50 步')}<output></output></button>
        <label><input type="checkbox">${t('By line','逐条播放')}</label>
      </div>
    </div>`,
    loading:t('Loading the Sawyer arm and Meta-World controllers…','加载 Sawyer 机械臂与 Meta-World 控制器…'),
    note:t('Compare the expert and the revised controller on the same start.','在同一开局上比较专家脚本和改进策略。'),
    traceNote:t('Each decision reads the 39-element state. The browser runs the translated Python branches, then advances MuJoCo by five steps. Green intervals mark success. Select a call to inspect that instant.',
      '每次决策读取 39 维状态。浏览器执行从 Python 翻译的分支，再推进五个物理步。绿色区间表示达标。点击调用可以回看当时的状态。'),
    worker:new URL('./worker.js',import.meta.url),cycles:true,followFiles:true,showInitial:true,delay:14,chunk:1024,seekChunk:512,bind
  });
}

function bind({$,all,t,start,seekTo,signal,note,tablePicker,bench}){
  const query=new URLSearchParams(location.search),labels=tasks(t),names=phases(t);
  const task=$('.km-task'),seed=$('.km-seed'),version=$('.km-version'),mode=$('.km-mode');
  const canvas=$('.km-view canvas'),clock=$('.km-clock'),status=$('.km-now'),error=$('.km-error'),stage=$('.km-stage');
  const first=$('.km-first'),final=$('.km-final'),slow=$('.km-jumps input'),chart=$('.km-chart canvas').getContext('2d');
  const readouts=all('.km-action output'),bars=all('.km-action b');
  const scores=new Uint8Array(500);
  let meta,files,rows,scene,current,order,rendered,visible;
  $('.km-picker').replaceWith(tablePicker(id));
  for(const [name,[,label]] of Object.entries(labels))task.add(new Option(label,name));
  function populate(kind,variant,init){
    const {versions,seeds}=meta[kind];
    task.value=kind;
    version.replaceChildren(...versions.map(v=>new Option(v==='expert'?t('Expert','专家'):v.toUpperCase(),v)));
    version.value=versions.includes(variant)?variant:labels[kind][0];
    seed.replaceChildren(...seeds.map(s=>new Option(t('Seed ','种子 ')+s,s)));
    seed.value=seeds.includes(+init)?init:seeds[0];
    return {task:kind,version:version.value,seed:+seed.value};
  }
  function change(){
    const c=populate(task.value,this===task?null:version.value,seed.value);
    const url=new URL(location.href);
    url.searchParams.set('kmTask',c.task);url.searchParams.set('kmVersion',c.version);url.searchParams.set('kmSeed',c.seed);
    for(const k of ['kmCue','kmStep'])url.searchParams.delete(k);
    history.replaceState(history.state,'',url);
    start(c);
  }
  task.onchange=version.onchange=seed.onchange=change;
  const hit=e=>e.cycleEnd&&e.score.pass;
  const at=n=>e=>e.cycleEnd&&e.cycle===n;
  first.onclick=()=>seekTo(hit);
  final.onclick=()=>seekTo(at(451));
  mode.onchange=()=>{if(current)scene.update(current,mode.value)};
  $('.km-home').onclick=()=>scene?.home();

  function value(e){
    const {v,marker}=e;
    if(marker==='physics')return number(v,4)+' s';
    if(marker==='grade')return (v.pass?t('Pass','达标'):t('Miss','未达标'))+' · '+mm(v.error);
    if(marker==='read'||marker==='observe')return 'XYZ '+display(v.slice(0,3))+' m · '+t('open ','开度 ')+number(v[3]);
    return display(v);
  }
  function progress(turn){
    if(turn===visible)return;
    visible=turn;
    chart.clearRect(0,0,1000,16);
    let last=0;
    for(let i=1;i<=turn;i++){
      if(i<turn&&scores[i]===scores[last])continue;
      chart.fillStyle=scores[last]?'#8bdbbb':'#839289';
      chart.fillRect(2*last,0,2*(i-last),16);last=i;
    }
    chart.fillStyle='#14251d';chart.fillRect(898,0,4,16);
    if(turn){chart.fillStyle='#fff';chart.fillRect(turn*2-3,0,3,16)}
  }
  function paint(e,c){
    current=e;
    canvas.style.visibility=e?'':'hidden';
    first.disabled=final.disabled=!e;
    const score=e?.score;
    clock.textContent=(e?.cycle||0)+' / 500';
    stage.textContent=names[e?.stage]||t('Read state','读状态');
    status.dataset.pass=score?String(score.pass):'';
    status.textContent=score?(score.pass?t('Pass','达标'):t('Miss','未达标')):'—';
    const distance=c.task==='disassemble'?t('Height Δ','高度差'):c.task==='assembly'?t('XY gap','水平距离'):
      c.task.startsWith('peg')?t('Weighted','加权误差'):t('Gap','距离');
    error.textContent=distance+' '+(score?mm(score.error):'—');
    first.querySelector('output').textContent=score?.first?'#'+score.first:'—';
    const window=score?.turn>450?score.turn-450:0;
    const held=Math.min(window,score?.streak||0);
    final.querySelector('output').textContent=window?held+'/50':'—';
    final.dataset.pass=e?.last?String(held===50):'';
    progress(score?.turn||0);
    for(let i=0;i<4;i++){
      const v=e?.action?.[i],x=Math.min(1,Math.max(-1,v||0));
      readouts[i].textContent=v==null?'—':number(v,2);
      bars[i].style.left=(x<0?50+x*50:50)+'%';
      bars[i].style.width=Math.abs(x)*50+'%';
    }
    if(!e)return;
    scene.update(e,mode.value);
    // A branch can enter an expert or a parent class before it returns.
    // Place statements in the order they were first reached in this cycle.
    if(!rendered||rendered!==e.order||rendered.count!==e.order.size){
      rendered=e.order;rendered.count=e.order.size;
      for(const [pos,i] of e.order)rows[pos-1].node.style.order=i;
    }
    bench.dataset.kmCycle=e.cycle;bench.dataset.kmStop=e.marker||'policy';
  }
  return {
    files(info){
      files=info.files;
      return Object.fromEntries(Object.entries(files).map(([name,text])=>[name,{title:name,text,link:link(name)}]));
    },
    ready(info){
      meta=info.tasks;
      scene=studio(canvas,signal);
      const key=query.get('kmTask');
      return populate(Object.hasOwn(labels,key)?key:'stick-push',query.get('kmVersion'),query.get('kmSeed'));
    },
    program({task,version}){
      const src=listing(task,version,files);
      rows=src.entries;order=rendered=null;scores.fill(0);visible=-1;
      note(labels[task][2]);
      return {size:version==='expert'?t('Expert','专家')+' · 80 Hz':version.toUpperCase()+' · 80 Hz',
        file:src.main,lines:rows.map(r=>[r.pos,...explain(t,r,task),r.file])};
    },
    statement(i){return rows[i-1].snippet},
    sourceLine(i){return rows[i-1].n},
    byLine(){return slow.checked},
    delay(){return slow.checked?225:13},
    landmark(){
      const step=Number(query.get('kmStep')),cue=query.get('kmCue');
      if(Number.isInteger(step)&&step>0&&step<=500)return at(step);
      return cue==='first'?hit:cue==='end'?at(500):null;
    },
    value,
    received(e,c){
      if(e.geometry){
        scene.prepare(c.task,e.geometry);delete e.geometry;
        for(const node of all('.rv-row'))rows[+node.dataset.pos-1].node=node;
      }
      if(e.marker==='read')order=new Map();
      if(!order.has(e.pos))order.set(e.pos,order.size);
      e.order=order;
      if(e.cycleEnd)scores[e.cycle-1]=+e.score.pass;
    },
    paint
  };
}
