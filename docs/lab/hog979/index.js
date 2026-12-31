import {mountFrame} from '../program-view/view.js?v=step7';
import {dataset} from '../mnist/test-set.js?v=ftlc';
import {heading,markup} from './layout.js';
import {scene} from './scene.js';
import {inspector} from './inspect.js';
import {file,sourcePath} from './release.js';

const interval={input:780,axis:460,xy:480,yy:480,slope:820,warp:990,grad:1150,window:920,
  compass:770,project:970,clip:720,cube:870,vertical:740,hist:980,packed:660,radix:470,trits:530,
  weights:920,total:690,features:1050,scores:850,winner:540};

export function mount(context){
  const {panel,tr:t,signal,svg,pretty,digitPicker}=context;
  mountFrame(context,{id:'hog979',style:new URL('./style.css',import.meta.url),link:sourcePath+file,
    top:heading(t),html:markup(t)});
  const $=q=>panel.querySelector(q),all=q=>[...panel.querySelectorAll(q)];
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const bench=$('.bench'),wait=$('.rv-wait'),speed=$('.speed select'),seek=$('.rv-seek');
  const toggle=$('.toggle'),step=$('.step'),next=$('.rv-end'),back=$('.rv-prev'),again=$('.reset'),large=$('.enlarge');
  $('.digit-picker').replaceWith(digitPicker('hog979'));
  $('.program-size').textContent='979 B';
  $('.blurb').textContent=t('Jiufeng Li · Handwriting from gradients. Each window votes in eight directions. The 2,880 coefficients were fitted with labeled digits.',
    'Jiufeng Li · 每个窗口统计八个方向的梯度。2,880 个系数来自带标签的手写数字训练。');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'hog979'}));
  step.ariaLabel=t('Step','单步');again.ariaLabel=t('Reset','重置');back.ariaLabel=back.title;
  let timer,session=0,keys=[],sample,history=[],cursor=-1,pending=false,playing=false,stopAt=-1,failed=false,editingPad=false;
  const active=()=>!!sample&&!editingPad&&!failed&&!signal.aborted;
  const done=()=>history[cursor]?.key==='return';
  const target=()=>stopAt!==-1;
  const code=inspector({$,all,t,signal,pretty,jump,pause});
  const display=scene({$,all,t,signal,pause,go:k=>jump(keys.indexOf(k)),start,
    bytes:code.bytes,editing:on=>{editingPad=on;code.paint(on?[]:history.slice(0,cursor+1));controls()}});
  const locked=b=>all('.hg-nav button,.hg-nav input,.hg-tabs button').forEach(n=>n.disabled=b);
  function controls(){
    const hold=!active(),busy=playing||target();
    bench.dataset.ready=String(!failed&&!!keys.length);
    bench.dataset.cursor=cursor;bench.dataset.done=String(done());
    bench.dataset.op=history[cursor]?.key||'';
    bench.classList.toggle('playing',busy);
    const caption=busy?t('Pause','暂停'):done()?t('Rerun','重新运行'):t('Play','运行');
    toggle.innerHTML=svg(busy?'pause':'play')+'<span>'+caption+'</span>';toggle.ariaLabel=caption;
    toggle.disabled=again.disabled=hold;step.disabled=hold||done()||pending;
    back.disabled=hold||cursor<=0;next.disabled=hold||done()||target();
    seek.disabled=hold||history.length<2;seek.max=Math.max(0,history.length-1);seek.value=Math.max(0,cursor);
    $('.rv-count').textContent=keys.length?(cursor+1)+' / '+keys.length:'—';
    $('.runstate').textContent=failed?t('Stopped','已停止'):!keys.length?t('Loading','加载中'):
      editingPad||!sample?t('Draw','手写'):target()?t('Computing','计算中'):playing?t('Running','运行中'):
      done()?t('Complete','已完成'):cursor<history.length-1?t('Review','回看中'):
      pending?t('Computing','计算中'):t('Paused','已暂停');
    large.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
  }
  function paint(){
    const state=history.slice(0,cursor+1);
    if(!editingPad)code.paint(state);display.paint(state);controls();
  }
  function pause(){
    clearTimeout(timer);playing=false;stopAt=-1;controls();
  }
  function request(count=1){
    if(!active()||pending||done())return;
    pending=true;
    const begin=history.length===0;
    // Only 784 unsigned bytes, never an index, a test label or a filename.
    worker.postMessage({type:begin?'start':'next',id:session,count,image:begin?sample.pixels:undefined});
    controls();
  }
  function start(config,auto=true){
    if(!keys.length||failed)return;
    pause();sample=config;session++;pending=false;history=[];cursor=-1;
    playing=auto;stopAt=0;paint();request();
  }
  function jump(i){
    if(!active()||i<0||i>=keys.length)return;
    pause();
    if(i<history.length){cursor=i;paint();return}
    stopAt=i;if(!pending)request(i+1-history.length);
    controls();
  }
  function schedule(){
    clearTimeout(timer);
    if(done()){pause();return}
    if(playing&&!document.hidden&&!pending)
      timer=setTimeout(advance,(interval[history[cursor]?.key]||550)/+speed.value);
  }
  function advance(){
    clearTimeout(timer);
    if(cursor+1<history.length){cursor++;paint();schedule()}
    else if(!pending){
      if(!playing)stopAt=cursor+1;
      request();
    }
  }
  function got(rows){
    pending=false;
    for(const row of rows){
      if(row.key!==keys[history.length])throw Error('Unexpected stop '+row.key);
      history.push(row);
    }
    if(target()){
      if(stopAt>=history.length){request(stopAt-history.length+1);return}
      cursor=stopAt;stopAt=-1;
    }else if(playing||cursor<0)cursor=history.length-1;
    if(done())playing=false;
    paint();schedule();
  }
  function fail(detail){
    if(signal.aborted||failed)return;
    failed=true;pause();locked(true);worker.terminate();
    wait.hidden=false;
    wait.textContent=t('Could not load or run the verified classifier.','无法加载或运行已核验的分类程序。');
    const msg=document.createElement('small'),retry=document.createElement('button');
    msg.textContent=String(detail).slice(-300);
    retry.textContent=t('Retry','重试');retry.onclick=()=>location.reload();
    wait.append(msg,retry);
  }

  toggle.onclick=()=>{
    if(playing||target()){pause();return}
    if(done()){start(sample);return}
    playing=true;advance();controls();
  };
  step.onclick=()=>{pause();advance()};
  again.onclick=()=>start(sample,false);
  back.onclick=()=>jump(cursor-1);
  next.onclick=()=>jump(keys.length-1);
  seek.oninput=()=>jump(+seek.value);
  speed.onchange=()=>{if(playing)schedule()};
  large.onclick=()=>{
    document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
    controls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&bench.classList.contains('expanded'))large.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else schedule()},{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab');
  },{once:true});
  locked(true);controls();
  wait.textContent=t('Loading Python and the original 979 B file…','加载 Python，获取 979 字节的原始文件…');
  const test=dataset(signal).catch(()=>null);
  worker.onerror=e=>{e.preventDefault();fail(e.message||'Worker')};
  worker.onmessage=async({data})=>{
    if(signal.aborted||data.id!=null&&data.id!==session)return;
    try{
      if(data.type==='progress'){
        wait.textContent=data.name==='packages'?t('Starting NumPy and SciPy…','启动 NumPy 和 SciPy…'):
          t('Verifying Latin-1 source and preparing stops…','核对 Latin-1 源文件，准备单步执行…');
      }else if(data.type==='ready'){
        const set=await test;
        if(signal.aborted)return;
        keys=Object.keys(data.info.spans);code.build(data.info);
        const k=Number(new URL(location.href).searchParams.get('hogIndex')??7);
        locked(false);wait.hidden=true;controls();
        display.ready(data.info,set,Number.isInteger(k)&&k>=0&&k<10000?k:7,
          !matchMedia('(prefers-reduced-motion: reduce)').matches);
      }else if(data.type==='rows')got(data.rows);
      else if(data.type==='error')fail(data.detail);
    }catch(e){fail(e.message);console.error(e)}
  };
  worker.postMessage({type:'boot'});
}
