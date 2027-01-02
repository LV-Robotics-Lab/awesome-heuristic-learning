import {mountFrame,tag} from '../program-view/view.js';
import {total,names,upstream} from './engine.js';
import {editor} from './editor.js';
import {cabinet} from './machine.js';

const id='kori-bandit';
const url=name=>new URL(name,import.meta.url);
function layout(t){
  const scores=names.map((p,i)=>'<button class="kb-card" data-method="'+i+'"><b>'+p+'</b><output>—</output><small></small></button>').join('');
  return {id,style:url('style.css'),link:upstream+'USAGE.md',
    top:'<select class="kb-problem" aria-label="'+t('Payout schedule','出奖率方案')+'"></select>'+
      '<select class="kb-seed" aria-label="'+t('Random seed','随机种子')+'"></select>',
    html:'<div class="kb-wrap">'+
      '<div class="kb-head"><span class="kb-phase"></span><output></output><b class="kb-event"></b><span class="kb-wins"></span></div>'+
      '<div class="kb-legend"><span>'+t('True odds · hidden from policy','真实出奖率 · 对策略保密')+'</span>'+
      '<span>'+t('β · sample','β · 策略抽样')+'</span></div>'+
      '<div class="kb-arcade"></div>'+
      '<div class="kb-jump"><button data-stop="1">'+t('Next shift','下次切换')+' →</button>'+
      '<button data-stop="2">'+t('Retest','重试')+' →</button>'+
      '<button data-stop="3">'+t('Reset event','检测突变')+' →</button><span></span></div>'+
      '<div class="kb-caption"><b>'+t('Regret · lower is better','累积遗憾 · 越低越好')+'</b><button class="kb-open">'+t('Author’s scores','作者成绩')+' ↗</button></div>'+
      '<div class="kb-methods">'+scores+'</div></div>'+
      '<section hidden class="kb-archive"><div><h3>'+t('Published regret','作者的累积遗憾')+'</h3>'+
      '<button class="kb-close">'+t('Back to run','返回仿真')+' ×</button></div>'+
      '<p>'+t('Mean over 128 seeds per schedule. The live simulator uses a separate reward stream. P6 and P7 have no published schedule.',
          '每组 128 个种子取平均。本页仿真使用独立奖励流。P6 和 P7 未公开完整随机调度。')+'</p>'+
      '<table><thead></thead><tbody></tbody></table><p class="kb-context"></p><table class="kb-detail"><tbody></tbody></table>'+
      '<a href="'+upstream+'scores.csv" target="_blank" rel="noopener noreferrer">scores.csv ↗</a></section>'};
}
function archiveTable(panel,archive,problem,seed,t){
  const $=s=>panel.querySelector(s);
  const top=$('.kb-archive thead'),body=$('.kb-archive tbody'),detail=$('.kb-detail tbody');
  function add(parent,key,values,fmt,head=false){
    const row=tag(parent,'tr');
    tag(row,'th','',key).scope=head?'col':'row';
    const min=Math.min(...values);
    values.forEach(v=>tag(row,head?'th':'td',!head&&fmt&&v===min?'kb-best':'',fmt?v.toFixed(1):v));
    return row;
  }
  if(!body.children.length){
    add(top,t('Case','方案'),names,false,true);
    archive.means.forEach((arr,i)=>add(body,'P'+i,arr,true));
  }
  for(const [i,row] of [...body.children].entries())row.classList.toggle('kb-current',i===problem);
  $('.kb-context').textContent=t('Recorded run','作者记录')+' · P'+problem+' · '+seed+' · '+total+t(' pulls',' 轮');
  detail.replaceChildren();
  const row=archive.cases[problem+'-'+seed];
  add(detail,'',names,false,true);
  add(detail,t('Regret','遗憾'),row.map(r=>r.regret),true);
  add(detail,t('Prizes','奖品'),row.map(r=>r.reward));
  add(detail,t('Resets','重置'),row.map(r=>r.resets));
}

export function mount(ctx){
  const {tr:t,panel,svg,signal}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  $('.stage-head').prepend(ctx.onlinePicker(id));
  $('.blurb').textContent=t('Pick the machine most likely to pay. Jump to a shift and see how long each rule needs to notice. Four original C++ policies share a new reward stream.',
    '选出最容易中奖的扭蛋机。跳到下一次概率切换，观察哪条规则最快发现变化。四种原始 C++ 策略共享本站生成的奖励流。');
  const bench=$('.bench'),worker=new Worker(url('worker.js'),{type:'module'});
  const scene=cabinet(ctx,sample),wait=$('.rv-wait'),problem=$('.kb-problem'),seed=$('.kb-seed');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev');
  const speed=$('.speed select'),seek=$('.rv-seek'),resize=$('.enlarge');
  const jumps=all('[data-stop]'),cards=all('.kb-card');
  const table=$('.kb-archive'),opener=$('.kb-open'),back=$('.kb-close');
  const u=new URL(location.href).searchParams,reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const titles=[t('Quiet switch','隐蔽切换'),t('Leader drops','领先者下滑'),t('Crossing odds','概率交叉'),t('Reversals','反复切换'),t('Late changes','后期变化'),t('Rare prizes','稀疏奖励')];
  titles.forEach((s,i)=>problem.add(new Option('P'+i+' · '+s,i)));
  for(let s=9600;s<=9727;s++)seed.add(new Option(t('Seed ','种子 ')+s,s));
  const set=(el,key)=>{const value=u.get(key);if([...el.options].some(o=>o.value===value))el.value=value};
  set(problem,'banditProblem');set(seed,'banditSeed');
  let side=Math.max(0,names.indexOf(u.get('banditPolicy'))),pane,record,frame,op=0,session=0,idle=0;
  let playing=false,pending=false,failed=false,timer=0,fast=false,forcedStep=false,request=0,jump=0;
  const current=()=>frame.players[side],last=()=>current().events.length-1;
  const ready=()=>!!frame&&!failed&&!signal.aborted;
  const done=()=>ready()&&frame.index===total&&op===last();
  function controls(){
    const active=ready(),lock=!active||!table.hidden;
    bench.classList.toggle('playing',playing);
    Object.assign(bench.dataset,{done:String(done()),ready:String(active),
      cursor:active?(frame.index-1)*160+op:0,round:frame?.index||0,operation:op,policy:names[side]});
    const label=playing?t('Pause','暂停'):done()?t('Rerun','重新运行'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';toggle.ariaLabel=label;
    step.ariaLabel=t('Step one operation','执行一步');reset.ariaLabel=t('Reset','重置');
    seek.ariaLabel=t('Pull','拉杆轮次');prev.ariaLabel=prev.title;
    toggle.disabled=reset.disabled=seek.disabled=lock;step.disabled=finish.disabled=lock||done();
    prev.disabled=lock||frame.index===1;problem.disabled=seed.disabled=lock;
    speed.disabled=lock;
    seek.min=1;seek.max=total;seek.value=frame?.index||1;
    $('.rv-count').textContent=(frame?.index||0)+' / '+total;
    $('.runstate').textContent=failed?t('Error','出错'):!frame?t('Loading','加载中'):playing?t('Running','运行中'):
      done()?t('Complete','已完成'):t('Paused','已暂停');
    resize.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
    const changes=[4,4,4,3,4,8][+problem.value];
    jumps[0].disabled=lock||current().phase===changes;
    jumps[1].hidden=side!==0&&side!==2;
    jumps[2].hidden=side===3;
    jumps[1].disabled=jumps[2].disabled=lock||frame.index===total;
    opener.disabled=lock;
    cards.forEach(b=>b.disabled=lock);
  }
  function save(){
    const u=new URL(location.href);
    for(const [k,v] of Object.entries({banditProblem:problem.value,banditSeed:seed.value,banditPolicy:names[side]}))u.searchParams.set(k,v);
    history.replaceState(history.state,'',u);
  }
  function pause(){
    clearTimeout(timer);playing=false;
    if(pending&&frame){request++;pending=false}
    controls();
  }
  function show(){
    scene.paint(frame.players,side,op);pane.paint(current(),side,op);
    if(done())playing=false;
    controls();
  }
  function fail(reason){
    failed=true;pause();wait.hidden=false;
    wait.textContent=t('This run could not start.','运行未能启动。');
    tag(wait,'small','',reason);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function go(target,stop=0,first=false,restart=false){
    pending=true;forcedStep=first;jump=stop;
    worker.postMessage({type:restart?'start':'seek',problem:+problem.value,seed:+seed.value,side,session,target,stop,request:++request});
  }
  function rerun(auto,first=false){
    clearTimeout(timer);frame=null;session++;playing=auto;fast=false;idle=0;
    $('.kb-jump span').textContent='';
    controls();go(1,0,first,true);
  }
  function inspect(visit){
    if(!ready()||visit<0)return;
    pause();op=visit;show();
  }
  function sample(i){inspect(current().events.findIndex(([n,j])=>n===56&&i===j))}
  function advance(){
    if(!ready()||pending)return;
    if(op<last()){
      op++;show();if(playing)queue();
    }else if(frame.index<total){
      const skip=fast&&playing?Math.min(total-frame.index,76):1;
      go(frame.index+skip,fast&&playing?1:0,!playing);
    }
  }
  function queue(){
    clearTimeout(timer);
    if(!playing||!ready()||pending||done())return;
    const delay=idle||(op<last()?155:fast?72:380);
    idle=0;timer=setTimeout(advance,Math.max(16,delay/+speed.value));
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.session!=null&&m.session!==session)return;
    if(m.type==='ready'){
      record=m.archive;pane=editor(ctx,m.text,inspect,pause);
      rerun(!reduced.matches&&bench.dataset.mode==='trace'&&u.get('calls')!=='1',true);
      return;
    }
    if(m.type==='error'){fail(m.why);return}
    if(m.request!==request)return;
    const changed=frame&&current().phase!==m.players[side].phase;
    frame=m;pending=false;op=forcedStep?0:last();
    if(changed&&playing)idle=1150;
    if(jump&&!playing){
      const stop=jump===1?0:current().events.findIndex(([n])=>n===(jump===2?41:100));
      if(stop>=0)op=stop;
      else $('.kb-jump span').textContent=t('None left','无后续事件');
    }
    fast=m.index>=8;wait.hidden=true;show();queue();
  };
  worker.onerror=e=>fail(e.message);
  toggle.onclick=()=>{
    if(playing){pause();return}
    if(done()){rerun(true,true);return}
    playing=true;controls();queue();
  };
  step.onclick=()=>{pause();advance()};
  reset.onclick=()=>rerun(false,true);
  const jumpTo=(x,stop=0)=>{pause();$('.kb-jump span').textContent='';go(x,stop)};
  prev.onclick=()=>jumpTo(frame.index-1);
  finish.onclick=()=>jumpTo(total);
  seek.oninput=()=>jumpTo(+seek.value);
  speed.onchange=()=>queue();
  for(const button of jumps)button.onclick=()=>jumpTo(total,+button.dataset.stop);
  for(const [i,b] of cards.entries())b.onclick=()=>{
    pause();side=i;op=last();save();$('.kb-jump span').textContent='';show();
  };
  problem.onchange=seed.onchange=()=>{save();rerun(!reduced.matches&&bench.dataset.mode==='trace',true)};
  opener.onclick=()=>{
    pause();archiveTable(panel,record,+problem.value,+seed.value,t);table.hidden=false;
    $('.kb-wrap').inert=true;controls();back.focus({preventScroll:true});
  };
  back.onclick=()=>{table.hidden=true;$('.kb-wrap').inert=false;controls();opener.focus({preventScroll:true})};
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!table.hidden)back.click();
    else if(bench.classList.contains('expanded'))resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();
  wait.textContent=t('Loading the C++ policies…','正在载入 C++ 策略…');
  ctx.onFrame?.();
  worker.postMessage({type:'boot'});
}
