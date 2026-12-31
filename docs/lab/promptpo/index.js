import {view,tag} from '../program-view/view.js?v=pp1';
import {upstream,asset,text} from './assets.js';
import {revision} from './hashes.js';
import {stage} from './stage.js';
import {program,baseName,names,hint,sources,short} from './program.js';
import {inspector} from './inspect.js';

const id='promptpo';
const list=(obj,picked)=>Object.entries(obj).map(([k,v])=>
  '<option value="'+k+'"'+(k===String(picked)?' selected':'')+'>'+v+'</option>').join('');

function top(key,t){
  return '<select class="pp-scene" aria-label="'+t('Gymnasium task','Gymnasium 任务')+'">'+list(names(t),key)+'</select>'+
    '<select class="pp-round" aria-label="'+t('Controller','控制器')+'" disabled>'+
    '<option value="1">PromptPO 1</option><option value="5">PromptPO 5</option>'+
    '<option value="more">'+t('More policies…','其他策略…')+'</option></select>'+
    '<label class="pp-start"><span>'+t('Seed','种子')+'</span><select class="pp-seed" aria-label="'+
    t('Seed','种子')+'" disabled>'+Array.from({length:64},(_,i)=>'<option>'+i+'</option>').join('')+'</select></label>';
}
const choice=key=>key==='ant'||key==='cheetah';
function layout(t,svg,key,arm){
  const home=t('Reset camera','还原视角');
  return '<div class="pp-grid">'+
    '<section class="pp-live">'+
      '<div class="pp-view" aria-label="'+t('MuJoCo scene. Drag to orbit.','MuJoCo 场景。拖动可旋转视角。')+'"></div>'+
      '<div class="pp-top"><span class="pp-clock"></span><span class="pp-track"></span></div>'+
      '<button class="pp-home" aria-label="'+home+'" title="'+home+'">'+svg('target')+'</button>'+
      (choice(key)?'<select class="pp-math" aria-label="'+t('Trigonometric functions','三角函数')+'">'+
        '<option value="numpy">NumPy</option><option value="arm64"'+(arm?' selected':'')+'>'+
        t('Arm64 check','Arm64 对照')+'</option></select>':'')+
      '<span class="pp-end"></span>'+
    '</section>'+
    '<section class="pp-values-panel" hidden></section>'+
    '<section class="pp-strip">'+
      '<div class="pp-bar"><span class="pp-num"></span><span class="pp-label"></span>'+
        '<span class="pp-meter"></span></div>'+
      '<div class="pp-score"><b></b><output></output><small></small></div>'+
    '</section>'+
    '<div class="pp-nav">'+
      '<button class="pp-lines" aria-pressed="false">'+t('By line','逐行播放')+'</button>'+
      '<button class="pp-advance"></button>'+
      '<button class="pp-values" aria-expanded="false">'+t('Values','数值')+'</button>'+
      '<button class="pp-compare"></button>'+
    '</div></div>';
}
function settings(){
  const q=new URLSearchParams(location.search),n=Number(q.get('seed'));
  return {rep:q.get('round')==='1'?1:5,seed:Number.isInteger(n)&&n>=0&&n<64?n:0};
}
function link(scene,{seed,rep},more=false){
  const url=new URL(location.href);
  for(const k of ['control','seed','round','line','episode','policy'])url.searchParams.delete(k);
  if(more||!choice(scene))url.searchParams.delete('trig');
  if(more){
    if(!['ant','double'].includes(scene))url.searchParams.set('control',scene);
    url.hash=scene==='ant'?'ant':'envpool';
  }else{
    url.searchParams.set('control',scene);url.searchParams.set('round',rep);
    url.searchParams.set('seed',seed);url.hash=id;
  }
  return url;
}
function show(e,t){
  const x=e.number;
  if(e.kind==='init')return Object.keys(x).length+' '+t('initial fields','个初始字段');
  if(e.kind==='if')return x?t('True · enter','真 · 进入'):t('False · skip','假 · 跳过');
  if(e.kind==='reward')return 'r '+short(x[0])+' · Gym '+short(x[1]);
  if(e.kind==='total')return 'Σ '+short(x[0])+' · Gym '+short(x[1])+
    (x[2]?t(' · terminated',' · 终止'):'')+(x[3]?t(' · limit',' · 到限'):'');
  return short(x);
}

function bind(api,key,note){
  const {$,t,signal,bench,start,pause,forwardTo}=api;
  const picker=$('.pp-scene'),round=$('.pp-round'),seed=$('.pp-seed');
  const skip=$('.pp-advance'),compare=$('.pp-compare'),lines=$('.pp-lines');
  const progress=$('.pp-clock'),status=$('.pp-end'),track=$('.pp-track');
  const motors=$('.pp-meter'),label=$('.pp-label'),index=$('.pp-num');
  const score=$('.pp-score output'),scoreTitle=$('.pp-score b'),against=$('.pp-score small');
  const results=new Map();
  const slot=(n,r)=>n+'-'+r;
  let detail,stage3d,buttons,info,meta,c,state,code,ends={},fine=false;
  let selected,table;
  function compareScore(e){
    const title=(msg)=>api.note(msg?msg+' '+note:note);
    const was=selected;
    selected=e;
    if(!e?.last){
      if(was?.last)title();
      return;
    }
    // Only the view knows these native measurements, and only after a real
    // terminal. The solver and both policies have no access to this table.
    table??=asset('returns.json',signal).then(b=>JSON.parse(text(b)),()=>null);
    const {rep,seed:n}=c;
    table.then(data=>{
      if(!data||signal.aborted||selected!==e)return;
      const [value,count,end,limit]=data[key][rep][n];
      const [local,,a,b]=e.state.score,d=local-value;
      const match=count===e.state.n&&end===Number(a)&&limit===Number(b);
      e.native={value,count,end,limit};
      const delta=d===0?'0':d.toPrecision(4);
      title(t('Browser '+local.toFixed(5)+' · native Python '+value.toFixed(5)+' · Δ '+delta+
              (match?'. Same stop.':'. Different stop.'),
              '浏览器 '+local.toFixed(5)+' · 原生 Python '+value.toFixed(5)+' · 差值 '+delta+
              (match?'。停止步数和原因相同。':'。停止步数或原因有差异。')));
      bench.dataset.reference=String(value);
      detail(e);
    });
  }
  const advance=e=>!e||e.kind==='total'?[t('To action','算出动作'),'act']:
    e.kind==='act'?[t('Apply action','执行动作'),'step']:
    ['step','next','reward'].includes(e.kind)?[t('Score step','本步计分'),'total']:
    [t('To action','算出动作'),'act'];
  function restart(rep,n){
    pause();
    const payload={seed:n,rep};
    history.replaceState(null,'',link(key,payload));
    start(payload,!matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  const maths=$('.pp-math');
  if(maths)maths.onchange=()=>{
    pause();
    const url=link(key,c||settings());
    if(maths.value==='arm64')url.searchParams.set('trig','arm64');
    else url.searchParams.delete('trig');
    location.assign(url);
  };
  picker.onchange=()=>{pause();location.assign(link(picker.value,c||settings()))};
  round.onchange=()=>{
    if(round.value==='more'){pause();location.assign(link(key,c,true))}
    else restart(+round.value,c.seed);
  };
  seed.onchange=()=>restart(c.rep,+seed.value);
  compare.onclick=()=>restart(6-c.rep,c.seed);
  lines.onclick=()=>{fine=!fine;lines.setAttribute('aria-pressed',String(fine))};
  skip.onclick=()=>{const k=skip.dataset.stop;forwardTo(e=>e.kind===k)};
  $('.pp-home').onclick=()=>stage3d?.home();
  function summary(e){
    const kind=e.kind,v=e.number;
    if(kind==='reset'){
      state={rep:c.rep,n:0,score:[0,0,false,false],obs:null,params:null};
    }
    if(e.pose){
      // Keep references only to immutable data emitted at this exact stop.
      const {pose,time,contacts,record}=e;
      state={...state,world:{pose,time,contacts,record},n:kind==='reset'?0:e.cycle};
      if(kind==='step')state={...state,command:{...state.command,pending:false},reward:null};
    }
    if(kind==='init')state={...state,params:v};
    if(kind==='fill'||kind==='next')state={...state,obs:e.record,obsFrom:state.n};
    if(kind==='act')state={...state,command:{pending:true,n:e.cycle,value:v}};
    if(kind==='reward')state={...state,reward:v};
    if(kind==='total'){
      state={...state,score:v};
      if(e.last)results.set(slot(c.seed,c.rep),v[0]);
    }
    e.state=state;
  }
  function frame(e){
    delete bench.dataset.reference;
    compareScore(e);
    if(!e||!e.state)return;
    const s=e.state,{world,command}=s;
    bench.dataset.stop=e.kind;bench.dataset.frame=s.n;
    bench.dataset.cycle=e.cycle;bench.dataset.line=e.pos;
    progress.textContent='#'+s.n+'/'+meta.cap+' · '+world.time.toFixed(3)+' s';
    track.textContent=stage3d.metric(world,t).join(' ');
    stage3d.pose(world);
    status.hidden=!e.last;
    status.textContent=s.score[2]?t('Task terminated','任务终止'):t('Time limit','达到步数上限');
    scoreTitle.textContent='R'+c.rep+' · '+t('Return','累计奖励');
    score.textContent=s.score[0].toFixed(4);score.title=String(s.score[0]);
    const paired=results.get(slot(c.seed,6-c.rep));
    against.textContent='R'+(6-c.rep)+' · '+(paired==null?'—':paired.toFixed(4));
    if(command){
      index.textContent='#'+command.n;
      label.textContent=command.pending?t('Ready','将发送'):t('Applied','已发送');
      label.dataset.queued=command.pending;
    }else{
      index.textContent=t('Motors','电机');
      label.textContent=t('Waiting','待命');
      label.dataset.queued='false';
    }
    for(const [i,[b,out,fill]] of buttons.entries()){
      const u=command?.value[i]??0;
      out.textContent=command?u.toFixed(2):'—';
      b.title=meta.motors[i]+' · '+(command?u:'—');
      fill.style.width=(Math.min(1,Math.abs(u))*50)+'%';
      fill.style.left=u<0?(50-Math.min(1,-u)*50)+'%':'50%';
      fill.dataset.negative=u<0;
    }
    const [title,kind]=advance(e);
    skip.textContent=title;skip.dataset.stop=kind;skip.disabled=!!e.last;
    detail(e);
  }
  return {
    files(i){return sources(i,t)},
    ready(i){
      info=i;meta=i.meta;
      stage3d=stage($('.pp-view'),meta,signal);
      detail=inspector(api,$('.pp-values-panel'),info);
      round.disabled=seed.disabled=false;
      motors.style.setProperty('--motors',meta.nu);
      buttons=meta.motors.map((name,k)=>{
        const b=tag(motors,'span');
        const out=tag(b,'output');
        const line=tag(b,'i');
        return [b,out,tag(line,'b')];
      });
      bench.dataset.task=key;bench.dataset.motors=meta.nu;bench.dataset.trig=meta.arm?'arm64':'numpy';
      return settings();
    },
    program(payload){
      c=payload;state=null;
      code=info.files[baseName(meta.programs[c.rep])].text.split('\n');
      ends=Object.fromEntries(info.policies[c.rep].map(s=>[s.pos,s.end]));
      round.value=c.rep;seed.value=c.seed;
      bench.dataset.rep=c.rep;bench.dataset.seed=c.seed;
      const other=6-c.rep;
      compare.textContent=t('Run R','运行第 ')+other+t('',' 轮');
      compare.title=t('Run the other policy from the same seed','用相同种子运行另一轮策略');
      return program(info,c,t);
    },
    statement(pos,path){
      if(path==='bridge.py')return info.files[path].text.split('\n')[pos-1].split('  # @')[0].trim();
      if(ends[pos]>pos)return code.slice(pos-1,ends[pos]).map(line=>line.trim()).join('\n');
    },
    received:summary,
    value:e=>show(e,t),
    paint:frame,
    byLine:()=>fine,
    delay:()=>fine?260:({reach:86,double:340,hopper:15,swim:31,ant:37,cheetah:35})[key]
  };
}

export function mount(context){
  const {tr:t,svg}=context;
  const requested=new URLSearchParams(location.search).get('control');
  const key=Object.hasOwn(names(t),requested)?requested:'reach';
  const arm=choice(key)&&new URLSearchParams(location.search).get('trig')==='arm64';
  const note=!arm?hint(key,t):key==='ant'?
    t('Arm64 check uses the gallery’s sine and cosine for policy phases. Select NumPy for the standard browser run. The difference in full trajectories has no confirmed single cause.',
      'Arm64 对照在策略计算相位时使用本站的正余弦实现。选 NumPy 可回到标准浏览器运行。两端轨迹差异尚未确定单一原因。'):
    t('Arm64 check changes the policy’s phase functions and the solver’s large-angle sine and cosine. Select NumPy for the standard browser run.',
      'Arm64 对照同时切换策略的相位函数与求解器的大角度正余弦计算。选 NumPy 可回到标准浏览器运行。');
  view(context,{
    id,boot:{key,arm},style:new URL('./style.css',import.meta.url),
    top:top(key,t),html:layout(t,svg,key,arm),link:upstream+'/tree/'+revision+'/representitive_policies',
    loading:t('Checking four PromptPO files and starting NumPy and MuJoCo…','正在校验四个 PromptPO 文件，启动 NumPy 和 MuJoCo…'),
    note,cycles:true,showInitial:true,followFiles:true,chunk:1200,seekChunk:1,
    traceNote:t('Each row is an executed stop. act* pauses inside the line-instrumented copy. The policy method runs separately and must agree before every MuJoCo step. Click a visit to review it.',
      '每行是一次真实暂停。act* 显示逐行执行副本，原作 act 独立计算。两者必须逐值相同，才会推进 MuJoCo。点击任意一次调用可回看现场。'),
    bind:api=>bind(api,key,note)
  });
}
