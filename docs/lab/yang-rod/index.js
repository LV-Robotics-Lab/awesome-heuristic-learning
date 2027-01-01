import {mountFrame} from '../program-view/view.js';
import {article,dataset,names,methods,DEFAULT,reference,license,measurements} from './data.js';
import {experiment} from './experiment.js';
import {labels,digits} from './guide.js';
import {apparatus} from './apparatus.js';
import {editor,sources} from './editor.js';
import {details} from './details.js';

const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
const query=()=>new URLSearchParams(location.search);
function setup(ctx){
  const {tr:t,svg}=ctx;
  const modelNames=labels(t);
  const top=`<b class="yr-label">${t('Aluminum rod','铝杆传热')}</b>
    <select class="yr-run" aria-label="${t('Heater setting and trial','加热条件与实验编号')}"></select>
    <select class="yr-rate" aria-label="${t('Sensor sampling frequency','传感器采样频率')}">
      <option value="5">5 Hz</option><option value="1">1 Hz</option>
    </select>`;
  const probes=Array.from({length:6},(_,i)=>`<button data-probe="${i}"><b>TC${i+1}</b><output>—</output></button>`).join('');
  const laws=methods.map(k=>`<button data-law="${k}"><span>${modelNames[k]}</span><small>${{none:'k δ²θ',proportional:'− βθ',constant:'− c'}[k]}</small></button>`).join('');
  const html=`<div class="yr-work">
    <div class="yr-head">
      <span class="yr-material">Al 6061-T6 <i>· 5 m/s</i></span>
      <span class="yr-badge"></span>
      <span class="yr-cooling"></span>
      <span class="yr-units"><i>${t('Above ambient','相对环境温升')}</i><b>ΔT</b> · °C</span>
    </div>
    <div class="yr-rig">
      <canvas class="yr-cylinder" aria-label="${t('Insulated heater on the left, aluminum rod and six thermocouples. Schematic.','示意图。左侧加热器、铝杆和六个热电偶。')}"></canvas>
      ${probes}
    </div>
    <div class="yr-legend">
      <strong class="yr-index"></strong>
      <span class="yr-sensor"><b></b><output></output></span>
      <span class="yr-selected"><b></b><output></output></span>
      <button class="yr-other"><b></b><output></output></button>
      <button class="yr-error" aria-label="${t('Show signed error','显示有符号误差')}"></button>
    </div>
    <div class="yr-grapher"><canvas class="yr-plot"></canvas></div>
    <div class="yr-laws" role="group" aria-label="${t('Heat equation','传热方程')}">${laws}</div>
    <div class="yr-tuning">
      <label class="yr-coeff"><span>k</span> <output></output><input type="range" min="-2" max="2" step=".01" value="0" aria-label="${t('Conduction rate','传导速率')} k"></label>
      <label class="yr-loss"><span>β</span> <output></output><input type="range" min="0" max="2" step=".01" value="1" aria-label="${t('Loss rate','散热率')}"></label>
      <button class="yr-restore">${svg('reset')}<span>${t('SciPy','还原')}</span></button>
    </div>
    <div class="yr-tools">
      <div class="yr-score"><b>${t('Trial','本次')} RMSE</b><output>—</output></div>
      <span class="yr-origin"></span>
      <button class="yr-fit">${t('Fit six','拟合 6 组')}</button>
      <button class="yr-test">${t('Test three','检验 3 组')}</button>
    </div>
    <div class="yr-credit">
      <span>${t('Schematic','示意图')} · <i>${t('TC1 & TC6 inputs','两端输入')}</i></span>
      <span><a href="${measurements}" target="_blank" rel="noopener noreferrer">Tomanek &amp; Stutts ↗</a> · <a href="${license}" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></span>
    </div>
  </div>
  <section class="yr-sheet" aria-label="${t('Compute and compare','计算与比较')}" hidden></section>`;
  mountFrame(ctx,{id:'yang-rod',style:new URL('./style.css',import.meta.url),link:article,top,html});
  ctx.onFrame?.();
}

export async function mount(ctx){
  const {panel,tr:t,svg,signal}=ctx;
  setup(ctx);
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),seek=$('.rv-seek'),toggle=$('.toggle'),step=$('.step'),reset=$('.reset');
  const prev=$('.rv-prev'),end=$('.rv-end'),speed=$('.speed select'),enlarge=$('.enlarge');
  const trial=$('.yr-run'),rate=$('.yr-rate'),coeff=$('.yr-coeff input'),loss=$('.yr-loss input');
  const wait=$('.rv-wait'),runLabel=$('.yr-badge'),focus=$('.yr-error');
  const centerButtons=all('[data-probe]'),modelButtons=all('button[data-law]');
  const params=query(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active=methods.includes(params.get('rodModel'))?params.get('rodModel'):DEFAULT;
  let compare=methods.includes(params.get('rodRef'))?params.get('rodRef'):null;
  const comparator=()=>compare&&compare!==active?compare:active==='none'?'proportional':'none';
  let hz=params.get('rodHz')==='1'?1:5;
  let sensor=clamp(parseInt(params.get('rodTC'),10)||3,1,6)-1;
  let residual=params.get('rodPlot')==='error';
  let playing=false,timer=0,urlTimer=0,ready=false,failed=false,run,sim,source,dialog;
  let defaults=reference(hz),models=reference(hz),kind='scipy',open;
  const next=document.createElement('button');
  next.className='yr-forward';next.innerHTML=svg('right');seek.after(next);
  prev.title=prev.ariaLabel=t('Previous sample','上个样点');
  next.title=next.ariaLabel=t('Complete one sample','完成一个样点');
  step.title=step.ariaLabel=t('Step through one statement','执行一条语句');
  reset.title=reset.ariaLabel=t('Restart with the same coefficients','保留系数，从头运行');
  $('.yr-restore').title=$('.yr-restore').ariaLabel=t('Restore all three independent SciPy fits','还原三种模型的独立 SciPy 拟合');
  seek.ariaLabel=t('Run to time','算至指定时刻');
  $('.original-link').textContent=t('Yang’s report','Yang 原文')+' ↗';
  $('.program-size').textContent=t('Local solver','独立求解器');
  $('.blurb').textContent=t('Can heat diffusion alone explain a heated rod? Tap a probe to compare the predicted rise with the measured signal. Only TC1 and TC6 drive the model after the start. The local code reconstructs Yang’s test on the first 300 seconds of each experiment.',
    '只靠导热能解释铝杆的温升吗？点击热电偶，比较预测与实测信号。初始化后只输入 TC1 和 TC6。本页独立实现 Yang 描述的检验，使用每次实验的前 300 秒。');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'yang-rod'}));
  for(const [label,values]of [[t('Held out','留出检验'),names.slice(6)],[t('Fit','用于拟合'),names.slice(0,6)]]){
    const group=document.createElement('optgroup');group.label=label;
    for(const name of values){
      const [temp,n]=name.split('al');
      group.append(new Option(temp+' °C · #'+n,name));
    }
    trial.append(group);
  }
  trial.value=names.includes(params.get('rodRun'))?params.get('rodRun'):'100al1';
  rate.value=String(hz);
  speed.replaceChildren(new Option(t('Line','逐行'),'line'),...[1,5,20,60].map(s=>new Option(s+'×',s)));
  speed.value=['line','1','5','20','60'].includes(params.get('rodSpeed'))?params.get('rodSpeed'):'20';

  const set=(s,v)=>{const x=$(s);if(x.textContent!==v)x.textContent=v};
  const origin=()=>({scipy:'SciPy',custom:t('Manual','手调'),js:t('JS fit','本机拟合'),wide:t('Wide fit','宽搜索')})[kind];
  const currentTime=()=>sim?sim.n/run.hz:0;
  function controls(){
    const done=sim?.done??false;
    const label=playing?t('Pause','暂停'):done?t('Run again','重跑'):t('Play','运行');
    if(toggle.ariaLabel!==label){
      toggle.ariaLabel=label;toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    }
    bench.classList.toggle('playing',playing);
    toggle.disabled=!ready;step.disabled=end.disabled=next.disabled=!ready||done;
    prev.disabled=!ready||!sim?.n;reset.disabled=!ready&&!failed;
    for(const x of [seek,speed,trial,rate])x.disabled=!ready;
    const state=failed?t('Error','出错'):!ready?t('Loading','加载中'):done?t('Finished','完成'):playing?t('Running','运行中'):t('Paused','暂停');
    set('.runstate',state);
    Object.assign(bench.dataset,{ready,done,playing});
  }
  function pause(){
    if(!playing)return;
    playing=false;cancelAnimationFrame(timer);controls();syncSoon();
  }
  function restoreParams(){
    defaults=reference(hz);models=reference(hz);kind='scipy';
  }
  function syncSoon(){
    clearTimeout(urlTimer);
    urlTimer=setTimeout(syncParams,80);
  }
  function syncParams(){
    if(signal.aborted||!sim)return;
    const url=new URL(location.href);
    const put=(key,value,initial)=>{if(value===initial)url.searchParams.delete(key);else url.searchParams.set(key,value)};
    put('rodRun',trial.value,'100al1');put('rodModel',active,DEFAULT);put('rodTC',sensor+1,3);
    put('rodHz',hz,5);put('rodPlot',residual?'error':'','');put('rodSpeed',speed.value,'20');
    put('rodAt',currentTime(),0);put('rodRef',compare,null);
    const tuned=[models.none.k,models.proportional.k,models.proportional.loss,models.constant.k,models.constant.loss];
    put('rodTune',kind==='scipy'?'':tuned.join(','),'');
    history.replaceState(history.state,'',url);
  }
  const view=apparatus(panel,t,signal,index=>{
    if(!ready||dialog?.visible)return;
    pause();source.live();sim.seek(index);draw();
  });
  function draw(){
    if(signal.aborted||!ready)return;
    const packet=sim.view(),{frame,trace}=packet;
    view.draw(packet,run,active,sensor,residual,comparator());
    source.render(trace);
    const score=frame.states[active]?.rmse;
    set('.yr-score output',Number.isFinite(score)?digits(score,3)+' °C':'—');
    set('.rv-count',(frame.n/hz).toFixed(hz===5?1:0)+' / 300 s');
    seek.max=String(run.count);seek.value=String(frame.n);seek.ariaValueText=$('.rv-count').textContent;
    Object.assign(bench.dataset,{time:frame.n/hz,law:active,hz,trial:run.name,sensor:sensor+1,rmse:score??'',
      origin:kind,compare:comparator(),pending:sim.pending,sample:sim.n,operations:trace.ops.length});
    controls();
    if(!playing)syncSoon();
  }
  function reflect(){
    const {k,loss:amount}=models[active];
    const base=defaults[active];
    const uniform=active==='constant';
    coeff.value=String(Math.log2(k/base.k));loss.value=active==='none'?'1':String(amount/base.loss);
    const K=digits(k,4)+' s⁻¹',L=digits(amount,4)+(uniform?' °C/s':' s⁻¹');
    set('.yr-coeff output',K);set('.yr-loss output',L);
    coeff.ariaValueText=K;loss.ariaValueText=L;
    coeff.title='k = '+k+' s⁻¹';loss.title=(uniform?'c = ':'β = ')+amount+(uniform?' °C/s':' s⁻¹');
    $('.yr-loss').hidden=active==='none';
    set('.yr-loss span',uniform?'c':'β');
    set('.yr-origin',origin());
    for(const b of modelButtons)b.setAttribute('aria-pressed',String(b.dataset.law===active));
    const fit=run.train?t('Fit','训练'):t('Held out','留出');
    if(runLabel.textContent!==fit)runLabel.textContent=fit;
    runLabel.classList.toggle('training',run.train);
  }
  function change(time=currentTime()){
    const partial=sim?.pending?sim.view().trace.ops.length:0;
    pause();dialog.close(false);source.live();run=open(trial.value,hz);
    reflect();sim=experiment(run,models,active);
    const at=clamp(Math.round(time*hz),0,run.count);
    if(partial&&at>0){
      sim.seek(at-1);
      for(let i=0;i<partial;i++)sim.line();
    }else sim.seek(at);
    draw();
  }
  function manual(){
    const base=defaults[active];
    models[active]={law:active,k:base.k*2**Number(coeff.value),
      loss:active==='none'?0:base.loss*Number(loss.value)};
    kind='custom';change();
  }
  function useFit(results,wide){
    const fresh=Object.fromEntries(methods.map(law=>{
      const {k,loss}=results[law];
      return [law,{law,k,loss}];
    }));
    defaults=structuredClone(fresh);models=fresh;kind=wide?'wide':'js';change();
  }
  function restoreTuning(){
    const saved=params.get('rodTune');
    if(!saved)return;
    const row=saved.split(',').map(Number);
    if(row.length!==5||row.some(x=>!Number.isFinite(x)||x<0||x>1e8))return;
    if([row[0],row[1],row[3]].some(k=>k<1e-6||k>5e7))return;
    const [diffusion,air,beta,fixed,c]=row;
    models={none:{law:'none',k:diffusion,loss:0},
      proportional:{law:'proportional',k:air,loss:beta},constant:{law:'constant',k:fixed,loss:c}};
    defaults=structuredClone(models);kind='custom';
    for(const law of ['proportional','constant']){
      if(!models[law].loss)defaults[law].loss=reference(hz)[law].loss;
    }
  }

  function go(action){
    if(!ready)return;
    pause();dialog.close(false);source.live();action();draw();
  }
  // Expose a few causal stops on the first pass, then advance on the
  // measurement clock. Fast updates still integrate every intervening sample.
  function play(){
    if(!ready)return;
    if(playing){pause();return}
    dialog.close(false);source.live();
    if(sim.done)sim.reset();
    const stops=['read','beta','none','constant','prediction','cooling','truth','errors','record'];
    let preview=!sim.n&&speed.value!=='line',credit=0;
    let clock=performance.now(),nextAt=clock;
    playing=true;draw();
    function animate(now){
      if(!playing||signal.aborted)return;
      const dt=clamp(now-clock,0,120);clock=now;
      let changed=false;
      if(speed.value==='line'||preview){
        if(now>=nextAt){
          const byLine=speed.value==='line';
          let tag;
          do{tag=sim.line()}while(!byLine&&sim.pending&&!stops.includes(tag));
          nextAt=now+(byLine?300:155);
          preview=preview&&sim.pending;
          if(!preview&&!byLine)clock=now;
          changed=true;
        }
      }else{
        credit+=dt*Number(speed.value)*hz/1000;
        if(credit>=1){
          const samples=Math.floor(credit);credit-=samples;
          if(sim.pending)sim.next();
          sim.seek(sim.n+samples);changed=true;
        }
      }
      if(sim.done)playing=false;
      if(changed)draw();
      if(playing)timer=requestAnimationFrame(animate);
    }
    timer=requestAnimationFrame(animate);
  }

  centerButtons.forEach((button,index)=>button.onclick=()=>{
    sensor=index;draw();
  });
  modelButtons.forEach(button=>button.onclick=()=>{
    active=button.dataset.law;if(active===compare)compare=null;change();
  });
  $('.yr-other').onclick=()=>{
    compare=methods.find(law=>law!==active&&law!==comparator());
    draw();
  };
  focus.onclick=()=>{residual=!residual;draw()};
  toggle.onclick=play;
  seek.oninput=()=>go(()=>sim.seek(Number(seek.value)));
  step.onclick=()=>go(()=>sim.line());
  next.onclick=()=>go(()=>sim.next());
  prev.onclick=()=>go(()=>sim.seek(sim.n-1));
  end.onclick=()=>go(()=>sim.seek(run.count));
  reset.onclick=()=>failed?location.reload():go(()=>sim.reset());
  speed.onchange=()=>{if(playing){pause();play()}else syncParams()};
  trial.onchange=()=>change();
  rate.onchange=()=>{hz=Number(rate.value);restoreParams();change()};
  $('.yr-restore').onclick=()=>{restoreParams();change()};
  for(const knob of [coeff,loss])knob.oninput=manual;
  enlarge.ariaLabel=t('Full screen','全屏');
  function zoom(){
    const expanded=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',expanded);
    enlarge.ariaLabel=expanded?t('Exit full screen','退出全屏'):t('Full screen','全屏');
  }
  enlarge.onclick=zoom;
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(dialog?.visible)dialog.close();
    else if(bench.classList.contains('expanded'))zoom();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{
    playing=false;cancelAnimationFrame(timer);clearTimeout(urlTimer);
    document.body.classList.remove('big-lab');
  },{once:true});
  wait.textContent=t('Checking the thermocouple data…','正在核验热电偶数据…');
  controls();
  try{
    const [reader,files]=await Promise.all([dataset(signal),sources(signal)]);
    if(signal.aborted)return;
    open=reader;restoreTuning();
    source=editor(ctx,files,i=>{pause();sim.revisit(i);draw()},pause);
    dialog=details(ctx,source,()=>({hz,models,origin:origin()}),useFit,pause);
    $('.exec-button').addEventListener('click',pause,{signal,capture:true});
    ready=true;wait.hidden=true;
    const start=clamp(Number(params.get('rodAt'))||0,0,300);
    change(start);
    if(!start&&!reduced&&params.get('rodSpeed')!=='line'&&params.get('calls')!=='1')play();
  }catch(e){
    if(signal.aborted)return;
    ready=false;failed=true;wait.hidden=false;controls();
    wait.textContent=t('Unable to open the experiment','实验加载失败');
    const msg=document.createElement('small');msg.textContent=e.message;wait.append(msg);
    console.error(e);
  }
}
