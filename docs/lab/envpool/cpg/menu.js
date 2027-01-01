import {futures,reviewMarkup,review,forecastGrid} from './forecasts.js';
import {modes,names,seeds,valid} from './modes.js';

const methods=Object.keys(modes);
const choice=(k,name,selected)=>'<option value="'+k+'"'+(k===selected?' selected':'')+'>'+name+'</option>';
export function gaitOptions(policy,t){
  const labels=names(t);
  return '<optgroup label="travisergodic · Walker2d-v5">'+methods.map(k=>choice(k,labels[k],policy)).join('')+'</optgroup>';
}
const fmt=value=>Number.isFinite(value)?value.toFixed(2):'—';
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const notes=(t,method)=>({
  'cpg-run':t('The orange leg is the left leg. Compare Run and Walk on the same start. Run adjusts cadence with speed and changes its hip target on contact.',
    '橙色为左腿。可用同一种子对比跑和走。跑步版根据速度调整步频，估算着地后会修正髋部目标角。'),
  'cpg-walk':t('Walk responds to a landing by shifting the clock towards a target phase. Inspect a touchdown to see the measured correction.',
    '走路版在着地时向目标相位靠近。点击触地，可看清时钟的实际修正量。'),
  'cpg-mpc':t('The planner tries twelve sequences in a private simulator before each step. A full run can take several minutes. Choose a predicted pose to inspect every 8 ms command.',
    '每一步先在独立仿真中比较十二组方案，整局可能需要几分钟。点击预测姿态，逐步查看每 8 毫秒的电机指令。'),
  'cpg-basic':t('Two legs follow one clock, half a cycle apart. The feedback at each motor tracks a target angle. Compare this baseline with Run.',
    '两腿共用一个时钟，相差半个周期。电机利用关节反馈来追踪目标角。可切换到跑步版比较。'),
  'cpg-reset':t('At each estimated landing the controller nudges the clock towards a target phase. A jump to touchdown stops just after the correction.',
    '每次估算到着地事件后，控制器都把时钟往目标相位拉近一点。跳到触地时会停在相位修正之后。'),
  'cpg-fsm':t('This discarded alternative switches the legs on contact or timeout. Try seed 1046 to see it fall. Run uses the same initial pose.',
    '这是作者放弃的对照策略，脚掌着地或超时后两腿交换职责。可用种子 1046 查看跌倒过程，再从同样的姿态试跑步版。')
})[method];

export function gaitMenu(selector,select,search,t,svg){
  const method=search.get('policy');
  if(!methods.includes(method))return null;
  if(!document.querySelector('link[data-walker-cpg]')){
    const link=document.createElement('link');link.rel='stylesheet';link.dataset.walkerCpg='';
    link.href=new URL('./style.css',import.meta.url);document.head.append(link);
  }
  const seed=valid(search.get('seed')),mpc=method==='cpg-mpc',labels=names(t);
  const head=selector+select+'<label class="seed cpg-start"><span>'+t('Seed','种子')+'</span><select aria-label="'+
    t('Seed','种子')+'">'+seeds.map(i=>choice(i,i,seed)).join('')+'</select>'+svg('down')+'</label>';
  const tagged=['cpg-run','cpg-reset','cpg-walk','cpg-mpc'].includes(method);
  const cue=tagged?t('Touchdown','触地'):t('Landing','落地');
  const paired=method==='cpg-basic'&&seed===1004;
  const comparison='?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-action'+t('','&lang=zh')+'#envpool';
  const motors=[t('Hip','髋'),t('Knee','膝'),t('Ankle','踝')];
  const overlay=(mpc?'<button class="cpg-plan" data-plan>'+t('First plan','首次规划')+'</button>':'')+'<section class="cpg-gauges" aria-label="'+t('Current motion','当前运动')+'">'+
    '<div><output>—</output> m/s</div><div><span>'+t('Flight','腾空')+'</span> <output>—</output></div>'+
    (mpc?'<div><span>'+t('Plan','方案')+'</span> <output>—</output></div>':'')+'</section>'+
    '<section class="cpg-motors" aria-label="'+t('Commands and estimated contacts','电机指令与估计着地状态')+'">'+
    '<div><span></span><b>'+t('R','右')+'</b><b>'+t('L','左')+'</b></div>'+
    motors.map(label=>'<div><span>'+label+'</span><i></i><i></i></div>').join('')+
    '<div><span>'+t('Foot','脚')+'</span><output>—</output><output>—</output></div></section>'+
    '<div class="cpg-actions"><button data-touch>'+cue+'</button>'+
    '<button data-report aria-expanded="false">'+t('Compare','对比')+'</button></div>'+
    '<section hidden class="cpg-report" aria-label="'+t('Same seed comparison','同种子对比')+'">'+
    '<header><strong></strong><button aria-label="'+t('Close','关闭')+'">×</button></header>'+
    '<p data-status role="status"></p><div data-table></div>'+
    '<p>'+t('Same start in every row. Select a controller to run it. ','各行开局相同，点击策略名即可运行。')+
      '<a data-drift href="'+comparison+'">'+t('Why can scores differ?','分数为什么不同？')+'</a></p></section>'+
    (mpc?futures(t)+reviewMarkup(t):'')+(paired?'<section class="cpg-study cpg-drift" aria-label="'+
      t('Native comparison on seed 1004','种子 1004 原生对比')+'" hidden></section>':'');
  let panel,q,gauges,outputs,bars,picker,seedPick,table,report,s,scores,error,loading,initialJump,grid,study;
  let drift,request=0;
  function close(){
    request++;drift?.hide();study?.hide();report.hidden=true;q('[data-report]').setAttribute('aria-expanded','false');
  }
  function render(){
    if(!s||report.hidden)return;
    set(q('.cpg-report strong'),t('Return · seed ','累计奖励 · 种子 ')+s.seed);
    const home=t('This run','本次')+' · '+labels[s.method]+'  '+fmt(s.score)+'  ·  '+s.steps+' / 1000';
    set(q('.cpg-report [data-status]'),error?t('The comparison table is unavailable.','暂时无法获取对比表。'):scores?home:t('Loading…','载入中…'));
    if(!scores||table.dataset.seed===String(s.seed))return;
    table.dataset.seed=s.seed;
    const values=scores[s.seed];
    const cell=row=>'<td>'+fmt(row?.[0])+(row?.[1]?'<span title="'+t('Fell at step ','跌倒步数 ')+row[1]+'">*</span>':'')+'</td>';
    table.innerHTML='<table><thead><tr><th>'+t('Gait','步态')+'</th><th>'+t('Author','作者')+'</th><th>'+t('Native','原生')+'</th><th>Chrome</th></tr></thead><tbody>'+
      methods.map(k=>{
        const [author,native,chrome]=values[modes[k]];
        return '<tr'+(k===method?' aria-current="true"':'')+'><th><button data-run="'+k+'">'+labels[k]+'</button></th>'+
          '<td>'+fmt(author)+'</td>'+cell(native)+cell(chrome)+'</tr>';
      }).join('')+'</tbody></table><small>'+t('* Fall in a rerun. The author reports falls in aggregate.','* 复跑中跌倒。作者仅汇总了跌倒次数。')+'</small>';
    for(const b of table.querySelectorAll('button'))b.onclick=()=>{
      if(b.dataset.run!==method){
        picker.value=b.dataset.run;picker.dispatchEvent(new Event('change'));
      }else{
        close();seedPick.dispatchEvent(new Event('change'));
      }
    };
  }
  const requested=search.get('walkerCue')||'';
  let direct=mpc&&requested.match(/^plan-([1-9]|1[0-2])-([1-9][0-9]?|10[0-8])$/);
  function mount(host,controller){
    panel=host;q=key=>panel.querySelector(key);
    gauges=panel.querySelectorAll('.cpg-gauges output');
    bars=panel.querySelectorAll('.cpg-motors i');
    outputs=panel.querySelectorAll('.cpg-motors output');
    picker=q('.walker-method select');seedPick=q('.cpg-start select');
    table=q('.cpg-report [data-table]');report=q('.cpg-report');
    const trigger=q('[data-report]'),cross=q('.cpg-report button');
    const target=tagged?'touch':'landing';
    function remember(cue){
      const url=new URL(location.href);
      url.searchParams.set('walkerCue',cue);
      history.replaceState(null,'',url);
    }
    function jump(cue){
      if(!s)return;
      if(!direct)remember(cue);
      controller.compute('checkpoint',cue);
    }
    function clear(){
      if(!location.search.includes('walkerCue='))return;
      const url=new URL(location.href);url.searchParams.delete('walkerCue');
      history.replaceState(null,'',url);
    }
    q('[data-touch]').onclick=()=>jump(target);
    q('[data-touch]').title=t('Stop at the first estimated landing','停在第一次估算到着地的位置');
    if(mpc){
      study=review(q('.cpg-study'),t,controller.pause,remember);
      grid=forecastGrid(q('.cpg-futures'),t,(...args)=>{if(!q('.toggle').disabled)study.show(...args)});
      q('[data-plan]').onclick=()=>jump('plan');
    }
    if(paired){
      const compare=q('[data-drift]');
      async function inspect(key){
        close();controller.pause();
        const current=++request;
        try{
          const {compareSteps}=await import('./drift.js');
          if(current!==request||!panel.isConnected)return;
          drift??=compareSteps(q('.cpg-drift'),t,(cue,n)=>{
            remember(cue);controller.compute('checkpoint',n);
          },clear);
          drift.show(key);
        }catch{
          if(current!==request||!panel.isConnected)return;
          clear();trigger.click();
          compare.textContent=t('Could not load Python samples. Retry.','原生样本加载失败，点击重试。');
        }
      }
      compare.onclick=event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        event.preventDefault();inspect('action');
      };
      if(/^drift-(state|action|threshold|end)$/.test(requested))
        initialJump=()=>inspect(requested.slice(6));
    }
    if(direct||requested===target||mpc&&requested==='plan')
      initialJump=()=>jump(direct?'plan':requested);
    for(const b of panel.querySelectorAll('.toggle,.step,.reset,.pool-finish'))b.addEventListener('click',clear);
    for(const b of [picker,seedPick,q('.pool-scene select')])b.addEventListener('change',clear,true);
    trigger.onclick=async()=>{
      if(!report.hidden){close();return}
      controller.pause();report.hidden=false;render();
      trigger.setAttribute('aria-expanded','true');cross.focus({preventScroll:true});
      if(!scores&&!loading){
        loading=true;error=false;
        try{
          const response=await fetch(new URL('./results.json',import.meta.url));
          if(!response.ok)throw Error('Walker2d returns unavailable');
          scores=await response.json();
        }catch{error=true}
        finally{loading=false;render()}
      }
    };
    cross.onclick=()=>{close();trigger.focus({preventScroll:true})};
    report.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();cross.click()}};
    seedPick.addEventListener('change',close);
    for(const b of panel.querySelectorAll('.toggle,.step,.reset'))b.addEventListener('click',close);
  }
  function paint(state){
    if(!state.cpg)return;
    s=state.cpg;
    drift?.paint(s);
    if(mpc){
      if(state.cpgFiles)study.source(state.cpgFiles[0].text);
      grid(s);
      if(direct&&s.last==='residual'){
        const i=Number(direct[1])-1,k=Number(direct[2]);
        direct=null;
        study.show(s,i,panel.querySelectorAll('[data-forecast]')[i],k);
      }
    }
    set(gauges[0],fmt(s.speed));
    set(gauges[1],s.steps?(100*s.air/s.steps).toFixed(1)+'%':'—');
    if(mpc)set(gauges[2],s.candidates===12&&s.choice?'#'+s.choice+' / 12':s.candidates?s.candidates+' / 12':'—');
    for(let i=0;i<6;i++){
      const k=Math.floor(i/2),v=(s.preview||s.command)?.[k+(i%2)*3]??0;
      bars[i].style.setProperty('--strength',Math.abs(v)*50+'%');
      bars[i].classList.toggle('cpg-neg',v<0);
      bars[i].title=motors[k]+'  '+v.toFixed(5);
    }
    for(const [i,el] of outputs.entries()){
      const down=s.down?.[i];
      set(el,down==null?'—':down?t('Down','着地'):t('Up','离地'));
      el.classList.toggle('cpg-down',!!down);
    }
    if(!report.hidden)render();
    if(initialJump){const seek=initialJump;initialJump=null;seek()}
  }
  function originals(raw,scroller,task){
    const files=task.cpgFiles,body=raw.firstChild,copy=raw.querySelector('button');
    const bar=document.createElement('label'),pick=document.createElement('select');
    bar.className='cpg-source';pick.setAttribute('aria-label',t('Source file','源文件'));
    files.forEach(({name},i)=>pick.add(new Option(name,i)));
    bar.append(pick);raw.prepend(bar);
    const update=()=>{
      const f=files[pick.selectedIndex];body.textContent=f.text;
      q('.original-link').href=raw.querySelector('a').href=f.url;
      copy.textContent=t('Copy','复制');scroller.scrollTop=0;
    };
    pick.onchange=update;update();
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(body.textContent);copy.textContent=t('Copied','已复制')}
      catch{const range=document.createRange();range.selectNodeContents(body);getSelection().removeAllRanges();getSelection().addRange(range)}
    };
  }
  return {scene:'walker',rule:method,walkerCPG:true,staged:mpc,head,bytes:mpc?t('12 plans','12 个方案'):'125 Hz',overlay,mount,
    paint,originals,note:notes(t,method)};
}
