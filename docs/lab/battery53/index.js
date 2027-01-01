import {mountFrame,tag} from '../program-view/view.js';
import {fixture,pin} from './fixture.js';
import {program,POST,ARCHIVE} from './program.js';

const pct=(x,n=2)=>x==null?'—':x.toFixed(n)+'%';
const n=x=>x.toLocaleString('en-US');
const title=id=>id.replace('_battery-', ' · #');
const clamp=(x,m)=>Math.max(0,Math.min(x,m));
const pageParams=()=>new URLSearchParams(location.search);

export async function mount(ctx){
  const {panel,tr:t,svg,signal,onFrame}=ctx;
  const $=s=>panel.querySelector(s);
  const sets={test:t('MIT · Test','MIT · 测试'),later:t('MIT · 2018','MIT · 2018'),hust:t('HUST · All','HUST · 全部')};
  const top='<b>'+t('Battery','电池健康')+'</b><select class="bc-set" aria-label="'+t('Data','数据集')+'"></select>'+
    '<select class="bc-cell" aria-label="'+t('Cell','电池编号')+'"></select>';
  const inputNames=[
    [t('CC time','恒流时长'),'t',t('Constant current charge time','恒流充电阶段时长')],
    [t('CV charge','恒压充入量'),'q',t('Charge added during constant voltage','恒压阶段充入的电量')],
    [t('CV time','恒压时长'),'s',t('Constant voltage charge time','恒压阶段时长')]
  ];
  const section='<div class="bc-station"><div class="bc-art">'+fixture(t)+'</div><div class="bc-plate">'+
    '<div class="bc-readouts">'+inputNames.map(([name,k,full],j)=>'<button data-input="'+k+'" title="'+full+'"><span><i>'+k+'</i>'+name+'</span><b>—</b></button>').join('')+'</div>'+
    '<div class="bc-report"><span>'+t('State of health','健康度')+'</span><span class="bc-tag">'+t('Capacity ÷ 1.1 Ah','容量 ÷ 1.1 Ah')+'</span></div>'+
    '<div class="bc-values"><div><span>'+t('Estimated','估算')+'</span><output class="bc-estimate">—</output><small class="bc-ah"></small></div>'+
    '<div><span>'+t('Measured','实测')+'</span><output class="bc-actual">—</output><small class="bc-truth"></small></div></div>'+
    '<button class="bc-deviation" disabled><span>'+t('This reading · error','本次相对误差')+'</span><output>—</output></button></div></div>'+
    '<div class="bc-bottom"><button class="bc-results"><b></b><span></span>'+svg('right')+'</button>'+
    '<a target="_blank" rel="noopener noreferrer" href="'+ARCHIVE+'">Wang et al. ↗</a></div>'+
    '<div class="bc-sheet" hidden></div>';
  mountFrame(ctx,{id:'battery53',style:new URL('./style.css?v=rod1',import.meta.url),link:POST,top,html:section});
  onFrame?.();
  const bench=$('.bench'),seek=$('.rv-seek'),wait=$('.rv-wait'),run=$('.toggle'),step=$('.step'),reset=$('.reset'),previous=$('.rv-prev');
  const last=$('.rv-end'),dataset=$('.bc-set'),cell=$('.bc-cell'),speed=$('.speed select'),sheet=$('.bc-sheet'),detail=$('.bc-results');
  for(const [k,name] of Object.entries(sets))dataset.add(new Option(name,k));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker=new Worker(new URL('worker.js',import.meta.url),{type:'module'});
  let id=0,book=null,active=null,ready=false,failed=false,pending=false,r=null,op=0,playing=false,from=0,timer=0;
  const cache=new Map();
  const initial=pageParams();
  const group=initial.get('sampleSet');
  const source=program(ctx,focus);
  const rowDisplay=t('Record','记录');
  const count=$('.rv-count');
  const inputs=[...panel.querySelectorAll('[data-input]')];
  for(const [i,b]of inputs.entries())b.onclick=()=>focus([3,1,5][i]);
  last.innerHTML=t('Last record','末条')+svg('right');
  previous.title=previous.ariaLabel=t('Previous record','上一条');
  seek.ariaLabel=t('Reading in the selected cell','当前电池的记录');
  $('.rv-location').textContent=t('Inputs','输入说明');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'battery53'}));
  const final=()=>ready&&r.index===active.n-1&&op===10;
  let rapid=false;
  function controls(){
    const end=final();
    const label=playing?t('Pause','暂停'):end?t('Replay','重放'):t('Play','运行');
    if(run.ariaLabel!==label){
      run.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';run.ariaLabel=label;
    }
    bench.classList.toggle('playing',playing);
    step.querySelector('span').textContent=t('Step','单步');
    run.disabled=!ready;
    step.disabled=!ready||end;
    reset.disabled=!ready&&!failed;
    previous.disabled=!ready||!r.index;
    last.disabled=!ready||end;
    detail.disabled=dataset.disabled=cell.disabled=seek.disabled=!ready;
    readings.disabled=!ready||op!==10||!r?.trials;
    inputs.forEach(b=>b.disabled=!ready);
    $('.runstate').textContent=failed?t('Error','出错'):!ready?t('Loading','加载中'):end?t('Finished','结束'):
      playing?rapid?t('Testing','逐条计算'):t('Running','运行中'):t('Paused','暂停');
    Object.assign(bench.dataset,{done:end||false,ready,playing});
  }
  function render(reveal=true){
    const complete=op===10,estimate=op>=9;
    const vals=[r.t.toFixed(1)+' s',r.q.toFixed(5)+' Ah',r.s.toFixed(1)+' s'];
    const use=r.ops[op-1]?.slice(3,5)||[];
    for(const [i,node] of inputs.entries()){
      node.querySelector('b').textContent=vals[i];
      node.classList.toggle('reading',op===0||use.includes(node.dataset.input));
      node.title=inputNames[i][2]+' · '+[r.t,r.q,r.s][i];
    }
    pin(panel,'estimate',estimate?r.estimate:null);pin(panel,'actual',complete?r.actual:null);
    $('.bc-estimate').textContent=estimate?pct(100*r.estimate):'—';
    $('.bc-actual').textContent=complete?pct(100*r.actual):'—';
    $('.bc-ah').textContent=estimate?(1.1*r.estimate).toFixed(4)+' Ah':'';
    $('.bc-truth').textContent=complete?r.capacity.toFixed(4)+' Ah':'';
    $('.bc-deviation output').textContent=complete?pct(r.err,3):'—';
    $('.bc-deviation span').textContent=complete&&r.trials?t('Error · compare 10 runs','相对误差 · 对照 10 次预测'):t('This reading · error','本次相对误差');
    count.textContent=rowDisplay+' '+(r.index+1)+' / '+n(active.n);
    count.title=t('Original CSV row ','原表数据行 ')+(r.row+1);seek.value=r.index;
    source.draw(r,op,reveal);
    $('.watch span').textContent=op===0?t('Input','输入'):op===10?t('Error','误差'):t('Op ','运算 ')+op+'/9';
    const z=r.ops[op-1];
    $('.watch output').textContent=op===0?'t, q, s':op===10?pct(r.err,5):z[0]+' → '+Number(z[7].toPrecision(10));
    Object.assign(bench.dataset,{set:dataset.value,cell:active.id,index:r.index,record:r.row+1,op,
      prediction:estimate?r.estimate:'',measured:complete?r.actual:'',error:complete?r.err:''});
    controls();
  }
  function address(){
    if(!ready||signal.aborted)return;
    const u=new URL(location.href);
    for(const [key,v]of [['sampleSet',dataset.value],['cell',active.id],['reading',r.index+1]])u.searchParams.set(key,v);
    history.replaceState(null,'',u);
  }
  function pause(share=false){
    playing=false;clearTimeout(timer);
    if(share)address();
    controls();
  }
  const readings=$('.bc-deviation');
  function closeSheet(){
    sheet.hidden=true;
    for(const b of [detail,readings])b.setAttribute('aria-expanded','false');
  }
  function focus(i){
    if(!ready)return;
    target=null;pause(true);rapid=false;closeSheet();
    if(i!=null){source.trace();op=i;render()}
  }
  function queue(i){
    if(i>=active.n||pending||cache.has(i))return;
    pending=true;worker.postMessage({type:'rows',from:i,count:Math.min(48,active.n-i),token:id});
  }
  let target=null;
  function show(i,here=10,share=true){
    i=clamp(i,active.n-1);
    if(!cache.has(i)){
      target={i,here,share};queue(i);return false;
    }
    target=null;r=cache.get(i);op=here;
    render(!rapid);if(share)address();
    return true;
  }
  function schedule(ms){
    clearTimeout(timer);
    if(playing)timer=setTimeout(tick,Math.max(10,ms/Number(speed.value)));
  }
  function tick(){
    if(!ready||!playing)return;
    if(final()){pause(true);return}
    if(op<10){
      op++;render();
      if(final()){pause(true);return}
      schedule(op===10?1350:op===9?730:440);return;
    }
    rapid=true;
    if(!show(r.index+1,10,false))return;
    if(final()){pause(true);return}
    if(!cache.has(r.index+8))queue(r.index+8);
    schedule(38);
  }
  function resume(){
    if(!ready)return;
    closeSheet();source.trace();playing=true;
    if(final()){
      rapid=false;show(0,0,false);
    }
    controls();
    if(!target)schedule(op<10?480:75);
  }
  function go(i,here=10){
    if(!ready)return;
    closeSheet();pause();rapid=false;source.trace();
    show(i,here);
  }
  function fail(err){
    failed=true;ready=false;pause();
    wait.hidden=false;wait.textContent=t('Data unavailable','无法载入数据');
    tag(wait,'small','',String(err));tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  let auto,shareNext;
  function start(key,name,index,willRun,update){
    ready=false;pause();closeSheet();pending=false;target=null;rapid=false;cache.clear();
    auto=willRun;shareNext=update;dataset.value=Object.hasOwn(sets,key)?key:'test';
    wait.hidden=false;wait.textContent=t('Loading the charging records and Python…','正在载入充电记录与 Python…');
    worker.postMessage({type:'open',group:dataset.value,cell:name,index,token:++id});
  }
  readings.onclick=()=>{
    if(!r?.trials||op!==10||!ready)return;
    if(!sheet.hidden){closeSheet();return}
    pause(true);sheet.replaceChildren();sheet.hidden=false;readings.setAttribute('aria-expanded','true');
    const header=tag(sheet,'div','bc-caption');
    tag(header,'b','',title(active.id)+t(' · CSV row ',' · 原始数据行 ')+(r.row+1));
    const close=tag(header,'button','',t('Close','关闭'));close.onclick=()=>{closeSheet();readings.focus()};
    tag(sheet,'p','',t('Measured ','实测 ')+pct(100*r.actual,4)+t('. Each PINN run supplied one saved prediction. The last row averages the ten errors.','。每次 PINN 实验提供一条归档预测。末行取十次误差的均值。'));
    const grid=tag(sheet,'div','bc-result-list bc-runs');
    const line=(cls,...a)=>{const row=tag(grid,'div',cls);for(const x of a)tag(row,'span','',x)};
    line('bc-columns',t('Run','实验'),t('SOH estimate','估算健康度'),t('Error','相对误差'));
    line('bc-line-result',t('Formula','公式'),pct(100*r.estimate,4),pct(r.err,4));
    let sum=0;
    for(const [i,pred]of r.trials.entries()){
      const score=100*Math.abs(pred/Math.fround(r.actual)-1);sum+=score;
      line('', 'PINN '+(i+1),pct(100*pred,4),pct(score,4));
    }
    line('bc-baseline',t('Mean','均值'),'—',pct(sum/10,4));
    sheet.scrollTop=0;close.focus({preventScroll:true});
  };
  function compare(){
    if(!ready)return;
    if(!sheet.hidden){closeSheet();return}
    pause(true);sheet.replaceChildren();sheet.hidden=false;detail.setAttribute('aria-expanded','true');
    const head=tag(sheet,'div','bc-caption');
    tag(head,'b','',t('Mean absolute percentage error','平均绝对百分比误差'));
    const close=tag(head,'button','',t('Close','关闭'));close.onclick=()=>{closeSheet();detail.focus()};
    let filtered=false;
    const base=book.baseline!==null;
    const explain=base?
      t('The formula has lower error on 20 of 23 cells. The comparison uses ten saved network runs. Select a cell to inspect its readings.',
        '23 块中公式在 20 块上误差更小。基准取归档网络 10 次预测的误差均值。选择一块电池查看原始读数。'):
      t('Every row in this cohort is included. No network comparison is available here with the same selection.',
        '这组使用未经筛选的全部数据行。此处没有采用相同筛选条件的网络对照。');
    tag(sheet,'p','',n(book.n)+t(' readings · ',' 条记录 · ')+explain);
    const filter=tag(sheet,'button','bc-filter');filter.hidden=!base;
    const list=tag(sheet,'div','bc-result-list');
    function populate(){
      filter.textContent=filtered?t('Show all 23','显示全部 23 块'):t('Show 3 where the network wins','查看网络占优的 3 块');
      list.replaceChildren();
      const line=tag(list,'div','bc-columns');
      for(const v of [t('Cell','编号'),t('Records','记录'),t('Formula','公式'),base?'PINN':''])tag(line,'span','',v);
      for(const c of book.cells){
        if(filtered&&c.error<=c.baseline)continue;
        const b=tag(list,'button');b.dataset.id=c.id;
        b.setAttribute('aria-pressed',String(c.id===active.id));
        for(const v of [title(c.id),n(c.n),pct(c.error,3),base?pct(c.baseline,3):''])tag(b,'span','',v);
        if(base)b.children[c.error<c.baseline?2:3].className='lower';
        b.onclick=()=>start(dataset.value,c.id,0,!reduced,true);
      }
    }
    filter.onclick=()=>{filtered=!filtered;populate()};
    populate();sheet.scrollTop=0;close.focus({preventScroll:true});
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.token!==id)return;
    if(m.type==='error'){fail(m.text);return}
    if(m.type==='loaded'){
      book=m.stats;active=book.cells.find(c=>c.id===m.cell);r=m.r;
      cache.set(r.index,r);dataset.value=m.group;cell.replaceChildren();
      for(const c of book.cells)cell.add(new Option(title(c.id),c.id));
      cell.value=active.id;
      seek.max=active.n-1;
      wait.hidden=true;ready=true;
      detail.querySelector('b').textContent=book.cells.length+t(' cells',' 块电池');
      detail.querySelector('span').textContent='MAPE '+pct(book.error,3)+(book.baseline==null?'':' · PINN '+pct(book.baseline,3));
      $('.blurb').textContent=m.group==='test'?
        t('Three charging measurements predict capacity. The two markers compare the estimate with the measured share of 1.1 Ah.',
          '用三项充电数据估算电池容量。两枚标记分别显示估算容量和实测容量占 1.1 Ah 的比例。'):
        m.group==='later'?t('All 2018 records, with six cells also in the MIT test set.','2018 年全部原始记录，其中 6 块电池与 MIT 测试集重叠。'):
        t('HUST varied the discharge protocol. Some cells delivered more than their nominal 1.1 Ah.','HUST 改变放电协议。部分电池的实测容量超过标称的 1.1 Ah。');
      op=0;source.set(m.formula);render();
      if(shareNext)address();
      if(auto)resume();
      return;
    }
    if(m.type==='rows'){
      pending=false;
      for(const x of m.rows)cache.set(x.index,x);
      if(target){
        const {i,here,share}=target;
        if(show(i,here,share)&&playing)schedule(here<10?480:38);
      }
    }
  };
  worker.onerror=e=>fail(e.message);
  run.onclick=()=>playing?pause(true):resume();
  seek.oninput=()=>go(Number(seek.value));
  step.onclick=()=>op===10?go(r.index+1,0):go(r.index,op+1);
  reset.onclick=()=>failed?location.reload():go(0,0);
  previous.onclick=()=>go(r.index-1);
  last.onclick=()=>go(active.n-1);
  detail.onclick=compare;
  dataset.onchange=()=>start(dataset.value,null,0,!reduced,true);
  cell.onchange=()=>start(dataset.value,cell.value,0,!reduced,true);
  const resize=new ResizeObserver(()=>{if(ready&&!signal.aborted)source.reveal()});
  resize.observe($('.scrollcode'));
  const expand=$('.enlarge');
  function zoom(){
    const v=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',v);
    expand.ariaLabel=v?t('Exit full screen','退出全屏'):t('Full screen','全屏');
    requestAnimationFrame(source.reveal);
  }
  expand.ariaLabel=t('Full screen','全屏');expand.onclick=zoom;
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!sheet.hidden){
      const opener=readings.getAttribute('aria-expanded')==='true'?readings:detail;
      closeSheet();opener.focus();
    }
    else if(bench.classList.contains('expanded'))zoom();
  },{signal});
  signal.addEventListener('abort',()=>{resize.disconnect();clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  start(group,initial.get('cell'),(Number(initial.get('reading'))||1)-1,!reduced,false);
}
