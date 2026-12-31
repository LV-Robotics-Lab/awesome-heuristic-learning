import {createHistory,skill,xy,pct} from './timeline.js';
import {scene,raster} from './scene.js';
import {inspector} from './inspector.js?v=golf1';
import {pushT} from '../pusht/profile.js?v=golf1';
import {markup} from './markup.js';

const inside=n=>Number.isInteger(n)&&(n>=1000&&n<1500||n>=100000&&n<100050);
const set=(node,value)=>{if(node.textContent!==value)node.textContent=value};

function style(){
  if(document.getElementById('pcp-style'))return;
  const link=document.createElement('link');
  link.id='pcp-style';link.rel='stylesheet';
  link.href=new URL('./view.css',import.meta.url).href;
  document.head.append(link);
}

export async function mount({panel,signal,svg,tr:t,pretty,switchPush}){
  style();
  const q=path=>panel.querySelector(path);
  panel.innerHTML=markup(t,svg);
  const profile=pushT(q,t,switchPush);
  const worker=new Worker(profile?.worker||new URL('./worker.js',import.meta.url),{type:'module'});
  const bench=q('.bench'),status=q('.runstate'),toggle=q('.toggle'),call=q('.pcp-call'),step=q('.pcp-command');
  const waiting=q('.pcp-waiting'),picker=q('.seed select'),range=q('.pcp-history input'),speed=q('.speed select');
  const modes=[...panel.querySelectorAll('.pcp-channel button')];
  const historyLog=(profile?.createHistory||createHistory)(),log=historyLog.log;
  const showScene=scene(q('.pcp-scene')),input=raster(q('.pcp-input'));
  const read=inspector({panel,signal,t,pretty,seek,stop,log,profile});
  let generation=0,position=-1,ready=false,blocked=true,failed=false,mode='',timer=0,delta=false;
  let reviewUntil=-1;
  const valid=profile?.inside||inside;
  const fallback=profile?.defaultSeed??1000;
  let seed=Number(new URL(location.href).searchParams.get('pushSeed')||fallback);
  if(!valid(seed))seed=fallback;
  if(profile)profile.seedMenu(picker,seed,t);
  else for(const [start,total,label] of [[1000,500,t('Holdout','留出集')],[100000,50,t('Diffusion Policy','扩散策略基准')]]){
    const group=document.createElement('optgroup');
    group.label=label;
    for(let i=0;i<total;i++)group.append(new Option(String(start+i),String(start+i)));
    picker.append(group);
  }
  picker.value=String(seed);

  function controls(){
    const s=log[position],running=mode==='play'||mode==='cross'||mode==='end',available=ready&&!!s&&!failed;
    picker.disabled=q('.pcp-next').disabled=!ready||failed;
    for(const node of panel.querySelectorAll('[data-pcp-view],.pcp-at,.pcp-channel button'))node.disabled=!available;
    modes[1].disabled=!available||!s?.evidence;
    toggle.disabled=!available;
    step.disabled=call.disabled=!available||!!s?.end;
    q('.reset').disabled=speed.disabled=!ready||failed;
    range.max=String(Math.max(0,log.length-1));
    range.value=String(Math.max(0,position));
    range.disabled=!available||log.length<2;
    const count=available?(position+1)+' / '+log.length:'—';
    range.setAttribute('aria-valuetext',count);
    set(q('.pcp-count'),count);
    const label=running?t('Pause','暂停'):s?.end?t('Replay','回放'):t('Run','运行');
    if(toggle.getAttribute('aria-label')!==label){
      toggle.title=label;toggle.setAttribute('aria-label',label);
      toggle.innerHTML=svg(running?'pause':'play')+'<span>'+label+'</span>';
    }
    bench.classList.toggle('playing',running);
    const review=position<reviewUntil;
    set(status,failed?t('Error','出错'):!available?t('Loading','加载中'):
      s.end?s.end.success?t('Success','已成功'):s.end.invalid?t('Invalid XY','指令无效'):s.hold?t('Not held','未保持'):t('Limit reached','步数用尽'):
      running?review?t('Review','回看中'):t('Running','运行中'):
      mode?t('Computing','计算中'):review?t('Review','回看'):s.issued||profile&&s.op.key!=='reset'?t('Paused','已暂停'):t('Ready','就绪'));
    bench.setAttribute('aria-busy',String(blocked));
    profile?.controls?.(available?s:null,!!mode,blocked);
  }
  function paint(){
    const s=log[position];
    if(!s){controls();return}
    bench.dataset.seed=String(seed);
    bench.dataset.issued=String(s.issued);
    bench.dataset.event=s.op.key;
    bench.dataset.complete=String(!!s.end);
    bench.dataset.success=String(!!s.end?.success);
    q('.pcp-input').dataset.camera=String(s.camera);
    showScene(s);
    profile?.drawContacts(q('.pcp-scene'),s);
    const mask=delta&&s.evidence;
    input(mask||s.input);
    modes.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===Number(!!mask))));
    set(q('.pcp-camera small span'),'#'+s.camera);
    set(q('.pcp-disc b'),xy(s.physical));
    set(q('.pcp-goal b'),xy(s.target||s.chunk?.[0]));
    set(q('.pcp-status b'),s.end?s.end.success?t('Success','成功'):s.end.invalid?t('Invalid XY','指令无效'):s.hold?t('Not held','未保持'):t('Timeout','超时'):(profile?.skill||skill)(s.skill,t));
    set(q('.pcp-score'),pct(s.coverage));
    q('.pcp-score').title=String(s.coverage);
    q('.pcp-meter i').style.width=(100*s.coverage)+'%';
    set(q('.pcp-steps b'),s.issued+' / 300');
    read.paint(position);
    profile?.paint?.(s,seed,position);
    controls();
  }
  function stop(){
    clearTimeout(timer);
    mode='';
    controls();
  }
  function seek(i){
    if(!log[i])return;
    stop();position=i;reviewUntil=log.length-1;paint();
  }
  function drive(){
    if(!mode||signal.aborted)return;
    if(position>=log.length-1){
      if(log[position]?.end){stop();return}
      if(!blocked){
        blocked=true;
        controls();
        worker.postMessage({kind:'advance',epoch:generation});
      }
      return;
    }
    position++;
    if(mode==='target'){
      while(position+1<log.length&&log[position].op.key!=='step')position++;
    }else if(mode==='cross'){
      while(position+1<log.length&&!log[position].first)position++;
    }else if(mode==='end'||mode==='play'&&speed.value==='finish'){
      position=log.length-1;
    }
    const s=log[position];
    if(mode==='call'||s.end||(mode==='cross'&&s.first)||(mode==='target'&&s.op.key==='step'))mode='';
    paint();
    if(!mode)return;
    const pace=speed.value;
    const motion=['model_step','_propagate','on_action_issued','step'].includes(s.op.key);
    const delay=mode!=='play'||pace==='finish'?0:pace==='slow'?360:
      (profile?(s.op.key==='step'?60:14):motion?s.op.key==='step'?43:19:42)/(pace==='fast'?3:1);
    timer=setTimeout(drive,delay);
  }
  function request(next){
    stop();
    if(!log[position]||failed)return;
    if(next==='play'&&log[position].end){
      position=-1;
      reviewUntil=log.length-1;
      if(speed.value==='finish')speed.value='play';
    }
    mode=next;
    controls();drive();
  }
  function begin(n){
    stop();
    seed=valid(n)?n:fallback;
    picker.value=String(seed);
    position=-1;
    generation++;
    reviewUntil=-1;
    bench.classList.add('pcp-starting');
    log.length=0;
    blocked=true;
    waiting.hidden=false;
    set(q('.pcp-waiting b'),profile?.loading||t('Reading the first camera frame…','正在读取第一帧图像…'));
    set(q('.pcp-waiting span'),'Push-T · '+t('Seed ','种子 ')+seed);
    controls();
    worker.postMessage({kind:'start',seed,epoch:generation});
  }
  function change(){
    const url=new URL(location.href);
    url.searchParams.set('pushSeed',picker.value);
    url.searchParams.delete('frame');
    history.replaceState(null,'',url);
    begin(Number(picker.value));
  }
  function fail(message){
    if(signal.aborted||failed)return;
    failed=true;stop();blocked=false;
    waiting.hidden=false;
    set(q('.pcp-waiting b'),t('Could not run Push-T','无法运行 Push-T'));
    set(q('.pcp-waiting span'),String(message).split('\n').slice(-2).join(' ').slice(0,220));
    controls();worker.terminate();profile?.fail();
  }
  worker.onmessage=({data:d})=>{
    if(signal.aborted||failed)return;
    try{
      if(d.kind==='progress'){
        set(q('.pcp-waiting b'),profile?profile.progress(d.stage):d.stage==='packages'?t('Loading NumPy, OpenCV and SciPy…','正在加载 NumPy、OpenCV 与 SciPy…'):
          t('Starting the released policy…','正在启动原版策略…'));return;
      }
      if(d.kind==='failure'){if(!d.epoch||d.epoch===generation)fail(d.message);return}
      if(d.kind==='ready'){
        read.init(d.source,d.commit);
        ready=true;begin(seed);return;
      }
      if(d.epoch!==generation)return;
      if(d.kind==='trial'){profile?.trial?.(d);return}
      if(d.kind!=='events')return;
      blocked=false;
      for(const item of d.items){
        if(item.kind==='reset')read.background(item.background);
        historyLog.accept(item);
      }
      if(position<0){
        position=log.length-1;
        waiting.hidden=true;
        bench.classList.remove('pcp-starting');
        paint();
      }else if(mode)drive();
      else controls();
    }catch(error){console.error(error);fail(error)}
  };
  worker.onerror=e=>fail(e.message);
  function expand(){
    const wide=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',wide);
    const b=q('.enlarge');
    b.title=wide?t('Collapse','收起'):t('Expand demo','放大实验');
    b.setAttribute('aria-label',b.title);
  }
  q('.enlarge').onclick=expand;
  if(q('.notes'))q('.notes').onclick=()=>{
    stop();
    window.dispatchEvent(new CustomEvent('notes',{detail:'pixel'}));
  };
  toggle.onclick=()=>mode==='play'||mode==='cross'||mode==='end'?stop():request('play');
  step.onclick=()=>request('target');
  call.onclick=()=>request('call');
  q('.reset').onclick=()=>begin(seed);
  q('.pcp-next').onclick=()=>{
    picker.selectedIndex=(picker.selectedIndex+1)%picker.options.length;
    change();
  };
  picker.onchange=change;
  range.oninput=()=>seek(Number(range.value));
  modes.forEach((button,i)=>button.onclick=()=>{delta=!!i;paint()});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&bench.classList.contains('expanded'))expand();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();
    document.body.classList.remove('big-lab');
  },{once:true});
  profile?.connect?.({signal,log,seek,stop,request,change,current:()=>log[position],cursor:()=>position,
    send:d=>worker.postMessage({...d,epoch:generation})});
  controls();
  worker.postMessage({kind:'load'});
}
