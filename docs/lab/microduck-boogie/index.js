import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {model,terms,hardware,files,validMesh,bytes} from '../microduck-repair/assets.js';
import {sources} from './engine.js';
import {room} from './scene.js';
import {project,editor,extract} from './trace.js';
import {scores,fellAfter} from './scores.js';

const id='microduck-boogie',limit=1152,modes=['normal','hard','blind'];
const set=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const signed=x=>x==null?'—':(x>0?'+':'')+x.toFixed(3);
const link=(href,s)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+s+' ↗</a>';
function layout(t){
  const top=`<b class="dz-title">Microduck</b>
    <select class="db-seed" aria-label="${t('Random seed','随机种子')}"></select>`;
  const html=`<div class="db-viewport">
    <div class="db-room">
      <div class="db-modes" role="group" aria-label="${t('Balance test','平衡测试')}">
        <button data-db-mode="normal">${t('Normal','正常')}</button>
        <button data-db-mode="hard">${t('Hard','高扰动')}</button>
        <button data-db-mode="blind">${t('IMU off','关 IMU')}</button>
      </div>
      <button class="db-camera" title="${t('Reset camera','重置视角')}" aria-label="${t('Reset camera','重置视角')}">⌖</button>
      <output class="db-time"></output>
      <button class="db-results">${t('Scores','成绩')} ↗</button>
      <div class="db-status" hidden></div>
    </div>
    <div class="db-notes">
      <div class="db-read">
        <label>${t('Beat','节拍')}<output class="db-beat"></output></label>
        <label>${t('Pose','姿势列')}<output class="db-pose"></output></label>
        <label>${t('Ankle · rad','脚踝 · 弧度')}<output class="db-ankle"></output></label>
        <label>${t('Hip · rad','髋部 · 弧度')}<output class="db-hip"></output></label>
      </div>
      <div class="db-track" aria-label="${t('Jump to beat','跳至节拍')}"></div>
    </div>
  </div>
  <div class="db-entry">
    <strong>${t('Can a 244-byte dance keep its balance?','244 字节的舞步能让机器鸭站稳吗？')}</strong>
    <p>${t('Try the same dance with and without the robot’s balance sensors. A run ends if the robot tips too far or sinks below 5 cm.','用同一种子，对比打开与关闭平衡反馈的舞步。机身倾斜过大或底座低于 5 厘米时结束。')}</p>
    <table>
      <caption>${t('Finished 23.04 s · 400 seeds per setting','站满 23.04 秒 · 每组 400 个种子')}</caption>
      <thead><tr><th></th><th>${t('Normal','正常')}</th><th>${t('Hard','高扰动')}</th><th>${t('IMU off','关 IMU')}</th></tr></thead>
      <tbody>${[t('Author','作者报告'),t('Native','原生复测'),t('Browser','浏览器复测')].map((name,i)=>'<tr><th scope="row">'+name+'</th>'+scores[i].map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')}</tbody>
    </table>
    <button class="db-load">${t('Run dance','开始跳舞')}</button>
    <output></output>
    <small>${link(model,'Pollen Robotics')} · ${link(terms,'CC BY-NC-SA 4.0')}<span> · <button class="db-files">${t('Use local STLs','导入本地 STL')}</button></span></small>
    <input type="file" multiple accept=".stl" hidden>
  </div>`;
  return {id,top,html,style:new URL('./style.css',import.meta.url),link:project+'boogie.py'};
}
export function mount(args){
  const {panel,signal,tr:t,svg,restore}=args;
  mountFrame(args,layout(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),run=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select');
  const slow=new Option('0.01×','0.01');
  slow.title=t('Follow each operation','跟随每个调用');
  speed.add(slow,0);
  const prev=$('.rv-prev'),finish=$('.rv-end'),seek=$('.rv-seek'),expand=$('.enlarge'),wait=$('.rv-wait');
  const seed=$('.db-seed'),switches=all('[data-db-mode]'),home=$('.db-camera'),results=$('.db-results');
  const splash=$('.db-entry'),load=$('.db-load'),log=$('.db-entry output'),local=$('.db-files'),picker=$('.db-entry input');
  const time=$('.db-time'),beatRead=$('.db-beat'),poseRead=$('.db-pose'),hip=$('.db-hip'),ankle=$('.db-ankle');
  const flag=$('.db-status'),track=$('.db-track');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params=new URLSearchParams(location.search),meshes=new Map(),frames=[],buttons=[];
  for(let i=200000;i<200400;i++)seed.add(new Option(t('Seed ','种子 ')+i,i));
  const initial=+params.get('beatSeed');
  seed.value=String(Number.isInteger(initial)&&initial>=200000&&initial<200400?initial:200000);
  let mode=modes.includes(params.get('beatMode'))?params.get('beatMode'):'normal';
  let restoreAt=/^\d+(\.\d+)?$/.test(params.get('beatAt'))?params.get('beatAt').split('.').map(Number):null;
  let info,code,view,worker,loaded=false,failed=false,busy=false,playing=false,limitReached=false;
  let generation=0,pending=false,request=null,timer=0,stamp=0,carry=0,at=0,cursor=-1,quanta=0;
  let lastURL='',selected=-1;
  const frame=()=>frames[at];
  const complete=()=>!!frame()?.done&&(cursor<0||cursor===frame().visits.length-1);
  const within=()=>loaded&&!signal.aborted;
  const locked=()=>!within()||!splash.hidden;
  function remember(){
    if(!within()||location.hash!=='#'+id)return;
    const u=new URL(location.href);
    u.searchParams.set('beatSeed',seed.value);
    u.searchParams.set('beatMode',mode);
    if(at)u.searchParams.set('beatAt',String(at)+(cursor>=0?'.'+cursor:''));
    else u.searchParams.delete('beatAt');
    if(u.href!==lastURL)history.replaceState(history.state,'',u);
    lastURL=u.href;
  }
  function sync(){
    const done=complete(),waitFor=!!request,enabled=!locked();
    const action=playing||waitFor?t('Pause','暂停'):done?t('Rerun','重跑'):t('Run','运行');
    if(run.getAttribute('aria-label')!==action){
      run.innerHTML=svg(playing||waitFor?'pause':'play')+'<span>'+action+'</span>';
      run.setAttribute('aria-label',action);
    }
    for(const el of [run,step,reset,prev,finish,seek,speed,home,results,...buttons])el.disabled=!enabled;
    $('.db-viewport').inert=!enabled;
    seed.disabled=busy;
    load.disabled=local.disabled=!info||busy;
    switches.forEach(b=>{b.disabled=busy;b.setAttribute('aria-pressed',String(b.dataset.dbMode===mode))});
    bench.dataset.ready=String(loaded);
    bench.dataset.done=String(done);
    bench.dataset.imu=mode;
    bench.classList.toggle('playing',playing||waitFor);
    step.disabled=finish.disabled=!enabled||done;
    prev.disabled=!enabled||!at;
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    set($('.runstate'),failed?t('Error','出错'):busy||!info?t('Loading','加载中'):!loaded?t('Ready','就绪'):
      done?t('Complete','已结束'):waitFor?t('Simulating','计算中'):playing?t('Running','运行中'):t('Paused','暂停'));
    if(loaded&&splash.hidden)flag.hidden=!done;
  }
  function pause(save=true){
    playing=false;request=null;cancelAnimationFrame(timer);sync();
    if(save)remember();
  }
  function failure(e){
    if(signal.aborted)return;
    worker?.terminate();worker=null;failed=true;loaded=busy=false;
    pause(false);wait.hidden=true;splash.hidden=false;local.parentNode.hidden=false;
    set(load,t('Retry','重试'));set(log,e.message||String(e));
    if(!info){load.disabled=false;load.onclick=()=>location.reload()}
  }
  function present(tick,op=-1){
    if(!within())return;
    at=tick;
    const state=frame(),n=state.visits.length;
    cursor=op<0||op>=n-1?-1:op;
    const {events,beat,col,pose}=code.draw(state,cursor);
    const sub=state.visits.at(cursor)?.[1]??0;
    quanta=Math.max(0,at-1)*4+sub;
    bench.dataset.tick=String(at);
    bench.dataset.cursor=String(cursor);
    bench.dataset.substep=String(sub);
    bench.dataset.seed=seed.value;
    bench.dataset.col=String(col);
    bench.dataset.fell=String(!!events.fall?.[2]);
    set(time,pose.t.toFixed(3)+' s');
    set(beatRead,beat<0?'—':(beat+1)+' / 32');
    set(poseRead,col<0?'—':String(col));
    set(ankle,signed(events.ankle?.[0]));
    set(hip,signed(events.hip?.[0]));
    set($('.rv-count'),at+' / '+limit);
    if(beat!==selected){
      selected=beat;
      buttons.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===beat)));
    }
    if(complete())set(flag,state.fell?t('Fell','跌倒'):t('Finished','完成'));
    flag.hidden=!complete();
    seek.value=String(at);
    view.paint(pose,beat,col);
  }
  function ask(){
    if(pending||limitReached||!within())return;
    const count=request?Math.min(30,request.tick-frames.length+1):playing?at+9-frames.length:0;
    if(count<1||(!request&&count<4))return;
    pending=true;
    worker.postMessage({op:'advance',id:generation,count});
  }
  function settle(){
    const goal=request;
    if(!goal)return;
    if(goal.tick<frames.length||limitReached){
      request=null;
      const tick=Math.min(goal.tick,frames.length-1);
      present(tick,tick===goal.tick?goal.op:-1);
      if(goal.play&&!complete())resume();
      else{sync();remember()}
    }else{
      if(goal.tick>at&&frames.length-1>at)present(frames.length-1);
      ask();
    }
  }
  function jump(tick,op=-1,play=false){
    pause(false);code.live();
    request={tick:Math.min(limit,Math.max(0,tick)),op,play};
    sync();settle();
  }
  function inspect(i){
    pause(false);
    if(!at)return;
    present(at,i);sync();remember();
  }
  function shift(delta){
    pause(false);code.live();
    if(!at){if(delta>0)jump(1,0);return}
    const len=frame().visits.length,k=(cursor<0?len-1:cursor)+delta;
    if(k<0)jump(at-1);
    else if(k<len)inspect(k);
    else if(!complete())jump(at+1,0);
  }
  function animate(now){
    if(!playing||!within())return;
    const elapsed=Math.min(80,Math.max(0,now-stamp));
    stamp=now;
    if(speed.value==='0.01'){
      // Two wall-clock seconds per 20 ms decision. Expose each actual
      // expression in sequence, moving the robot only on solver calls.
      const tick=cursor<0?at+1:at;
      const n=frames[tick]?.visits.length;
      if(n)carry+=Math.min(65,elapsed)*n/2000;
      if(carry>=1&&n){carry-=1;present(tick,cursor+1)}
    }else{
      carry+=elapsed*.2*Number(speed.value);
      const advance=Math.floor(carry);
      if(advance){
        carry-=advance;
        // After stepping onto the last solver call, the fall check is still
        // pending even though it has the same timestamp.
        if(frame().done&&cursor>=0&&quanta===at*4)present(at);
        const q=Math.min(quanta+advance,(frames.length-1)*4);
        if(q>quanta){
          const tick=Math.ceil(q/4),sub=q%4;
          const line=sub?frames[tick].visits.findIndex(([op,j])=>op==='step'&&j===sub):-1;
          present(tick,line);
        }
      }
    }
    if(complete()){pause();return}
    ask();timer=requestAnimationFrame(animate);
  }
  function resume(){
    if(!within())return;
    code.live();stamp=performance.now();carry=0;
    playing=true;request=null;sync();ask();
    timer=requestAnimationFrame(animate);
  }
  function start(play){
    pause(false);
    code.live();pending=limitReached=loaded=false;busy=true;
    frames.length=0;at=quanta=0;cursor=-1;
    sync();worker.postMessage({op:'reset',id:++generation,mode,seed:Number(seed.value)});
    const [tick,op]=restoreAt||[0,-1];restoreAt=null;
    request={tick:Math.max(0,Math.min(limit,tick)),op:op??-1,play};
  }
  function receive({data}){
    if(signal.aborted||data.id!=null&&data.id!==generation)return;
    try{
      if(data.op==='error')throw Error(data.message);
      if(data.op==='ready'){
        start(restore?.playing??(!reduced&&!params.has('pause')&&!restoreAt));return;
      }
      if(data.op==='initial'){
        view.configure(data.initial.scene);
        frames.push(data.initial);busy=false;loaded=true;
        splash.hidden=true;local.parentNode.hidden=true;set(load,t('Back to dance','回到舞步'));
        set(log,t('Simulation only. Scores vary across runtimes.','仅限仿真。不同运行环境的成绩会有差异。'));
        code.live();present(0);sync();
        bench.dataset.scene=data.initial.scene;
        if(request?.tick===0)remember();
        settle();return;
      }
      if(data.op==='frames'){
        pending=false;
        for(const state of data.frames){
          if(state.tick!==frames.length)throw Error('Out-of-order physics state');
          frames.push(state);limitReached=state.done;
        }
        if(request)settle();else ask();
      }
    }catch(e){failure(e)}
  }
  async function open(localFiles){
    if(busy||signal.aborted)return;
    if(loaded){splash.hidden=true;sync();return}
    busy=true;failed=false;sync();
    const report=n=>set(log,'STL · '+n+' / '+files.length);
    try{
      report(meshes.size);
      if(localFiles){
        for(const f of localFiles){
          if(files.includes(f.name)&&f.size<=2e7)meshes.set(f.name,await validMesh(f.name,await f.arrayBuffer()));
          report(meshes.size);
        }
        if(meshes.size!==files.length)throw Error(t('Choose all 39 matching STL files.','请选中对应版本的全部 39 个 STL 文件。'));
      }else await hardware(meshes,signal,report);
      if(signal.aborted)return;
      set(log,t('Starting Python and MuJoCo…','正在启动 Python 和 MuJoCo…'));
      view??=room($('.db-room'),info,meshes);
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=receive;
      worker.onerror=e=>failure(Error(e.message));
      worker.postMessage({op:'open',meshes});
    }catch(e){failure(e)}
  }
  seed.onchange=()=>{
    restoreAt=null;
    if(loaded)start(!reduced);
  };
  switches.forEach(button=>button.onclick=()=>{
    const next=button.dataset.dbMode;
    if(mode===next||!loaded)return;
    mode=next;restoreAt=null;
    start(!reduced);
  });
  load.onclick=()=>open();
  local.onclick=()=>picker.click();
  picker.onchange=()=>{const list=Array.from(picker.files);picker.value='';if(list.length)open(list)};
  results.onclick=()=>{
    pause();
    if(complete()){
      // Show the paired test runs only after the live trial is over.
      const i=+seed.value-200000,ref=fellAfter[mode];
      const stamp=n=>n?t('fell at ','跌倒于 ')+(n/50).toFixed(2)+' s':t('finished','完成');
      const task=switches.find(b=>b.dataset.dbMode===mode).innerText;
      set(log,seed.value+' · '+task+' · '+t('Native test ','原生复测 ')+stamp(ref.native[i])+
        ' · '+t('Browser test ','浏览器复测 ')+stamp(ref.browser[i]));
    }else set(log,t('Simulation only. Scores vary across runtimes.','仅限仿真。不同运行环境的成绩会有差异。'));
    splash.hidden=false;sync();load.focus({preventScroll:true});
  };
  home.onclick=()=>view.center();
  run.onclick=()=>playing||request?pause():complete()?start(true):resume();
  reset.onclick=()=>start(false);
  step.onclick=()=>shift(1);prev.onclick=()=>shift(-1);
  seek.oninput=()=>jump(+seek.value);
  finish.onclick=()=>jump(limit);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));sync()};
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(loaded&&!splash.hidden){splash.hidden=true;sync();results.focus({preventScroll:true})}
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(timer);worker?.terminate();view?.close();
    meshes.clear();frames.length=0;document.body.classList.remove('big-lab');
  },{once:true});
  set($('.program-size'),'244 B');
  set($('.step span'),t('Step line','逐行'));
  step.setAttribute('aria-label',t('Step line','逐行'));
  reset.setAttribute('aria-label',t('Reset','重置'));
  prev.setAttribute('aria-label',prev.title);
  seek.max=String(limit);
  seek.setAttribute('aria-label',t('Simulate to tick','模拟至控制步'));
  if(restore?.speed)speed.value=String(restore.speed);
  speed.onchange=()=>{carry=0;stamp=performance.now()};
  set(wait,t('Checking the dance program…','正在校验舞步程序…'));
  set($('.blurb'),t('Try IMU off on the same seed. The leg sequence repeats every 7.68 seconds. Green marks the beat and orange marks the pose bytes. ',
    '保留种子，切换关闭 IMU。腿部动作表每 7.68 秒循环。绿色标出节拍，橙色标出姿势字节。'));
  $('.blurb').insertAdjacentHTML('beforeend',link(model,'Pollen Robotics')+' · '+link(terms,'CC BY-NC-SA 4.0'));
  sync();
  sources().then(data=>{
    if(signal.aborted)return;
    info=data;
    const [,order]=extract(info.files['boogie.py']);
    code=editor(args,info.files,pause,inspect);
    for(let i=0;i<order.length;i++){
      const b=tag(track,'button','',order[i]);
      b.title=t('Beat ','节拍 ')+(i+1)+' · '+t('Pose ','姿势列 ')+order.charCodeAt(i)%5;
      b.setAttribute('aria-label',b.title);
      b.setAttribute('aria-pressed','false');
      b.onclick=()=>jump(1+i*12+Math.floor(Math.max(0,at-1)/384)*384);
      buttons.push(b);
    }
    set(log,t('First run loads ','首次加载 ')+(bytes/2**20).toFixed(1)+t(' MiB of robot meshes.',' MiB 机器人网格。'));
    wait.hidden=true;sync();
  }).catch(failure);
}
