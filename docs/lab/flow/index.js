import {tracePanel} from '../trace-panel.js';
import {lines as mixLines} from './engine.js?v=paths';
import {drawControl} from './scenes.js';
import {experiment,detail} from './panels.js?v=paths';
import {filmPanel,filmStage,attachFilm} from './film-panel.js?v=paths';
import {drawFilm} from './film-scene.js?v=paths';
import {tank,scale} from './render.js';

const mixPaper='https://arxiv.org/html/2607.11565v1#alg13';
const upstream='https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/mixing/mixing.py';
const source='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/flow/';
const outside='target="_blank" rel="noopener noreferrer"';
const fixed=n=>n.toFixed(3).replace('-','−');

export function mount({panel,signal,svg,tr:t,pretty,switchFluid}){
  const query=new URL(location.href).searchParams;
  const fluid=['vortex','sloshing','film'].includes(query.get('fluid'))?query.get('fluid'):'mixing';
  const isFilm=fluid==='film';
  const spec=isFilm?filmPanel(t):experiment(fluid,t);
  const lines=spec?.lines??mixLines,paper=spec?.paper??mixPaper;
  const dwell=n=>n===100?t('Fixed pair','固定方向'):n===1?t('Every step','每步换向'):t('Every '+n+' steps','每 '+n+' 步换向');
  const labels={mixing:t('Dye mixing','染料混合'),film:t('Falling film','液膜消波'),sloshing:t('Sloshing tank','水箱消波'),vortex:t('Vortex oscillator','涡激振动')};
  const choices=Object.entries(labels).map(([k,v])=>`<option value="${k}" ${k===fluid?'selected':''}>${v}</option>`).join('');
  const compareMenu=()=>`<select aria-label="${t('Change the wall interval on the right','调整右箱换向间隔')}">
    ${[100,...Array.from({length:99},(_,i)=>i+1)].map(n=>`<option value="${n}">${dwell(n)}</option>`).join('')}
  </select>`;
  const caption=spec?.cap??t('Mix the dye to a uniform mint green. The left tank switches walls every four steps. Try six on the right. Mean error measures unevenness now. Score accumulates the penalties.',
      '让染料混成均匀的薄荷绿。左箱只看时钟，每 4 步换一对墙。试试把右箱设为每 6 步。平均偏差看当前，得分累计每步的扣分。');
  const intro=spec?.intro??{
    mixing:[
      t('Mix the dye as quickly as possible','尽快把染料混匀'),
      t('Step number t. The program cannot see the tank.','只有步号 t，程序看不到箱内的水。'),
      t('Move the top and bottom walls (1) or the two sides (2).','拉动上下两面墙（1）或左右两面墙（2）。'),
      t('The agent used simulator scores to revise its code. The resulting program is a timer. The simulator reads the dye levels to calculate the score.',
        '搜索时，智能体根据仿真得分修改代码。找到的程序是个定时器。仿真器读取染料浓度来计分。')],
    sloshing:[
      t('Settle a wave in a moving tank','让晃动的水面平静下来'),
      t('100 flow readings plus the previous projection and command.','100 个流量读数、上次的投影和加速指令。'),
      t('One cart acceleration command between −1 and 1.','一个介于 −1 与 1 之间的小车加速指令。'),
      t('The water starts in motion. Compare both surfaces when the left tank reaches its limit.',
        '初始水面已经在晃动。观察左箱越界时两个箱子的水面有多大差别。')],
    vortex:[
      t('Harvest energy from a vibrating cylinder','从圆柱振动中获取能量'),
      t('The step number, from 0 to 799.','从 0 到 799 的步号。'),
      t('A fixed amplitude and a changing phase for the forcing.','固定的激励幅度和随时间变化的相位。'),
      t('The highlighted values show which two phase settings the program is using. The cylinder on the right has no external forcing.',
        '高亮的两个数决定这一刻的相位。右侧圆柱没有外加激励。')]
  }[fluid];
  const $=sel=>panel.querySelector(sel);
  const all=sel=>[...panel.querySelectorAll(sel)];
  const btn=(name,label,icon=name)=>`<button class="${name}" aria-label="${label}">${svg(icon)}<span>${label}</span></button>`;
  const chamber=main=>{
    const title=spec?.headers[main?0:1]??dwell(4);
    const aria=spec?spec.nameTag+' · '+title:main?t('Dye with the published controller','论文控制器下的染料分布'):t('Dye with comparison controller','对照策略下的染料分布');
    return `<div class="mx-tank">
      <div class="mx-head">${main||spec?'<strong>'+title+'</strong>':compareMenu()}</div>
      <div class="mx-surface"><canvas width="640" height="640" role="img" aria-label="${aria}"></canvas></div>
    </div>`;
  };
  const readout=()=>`<div class="mx-pair">
    <div class="mx-error"><span>${spec?.metric??t('Mean error','平均偏差')}</span> <b>—</b></div>
    <div class="mx-total"><span>${t('Score','得分')}</span> <b>—</b></div>
  </div>`;
  panel.innerHTML=`
    <div class="bench mx" data-fluid="${fluid}">
      <section class="stage">
        <div class="stage-head">
          <select class="mx-kind" aria-label="${t('Flow experiment','流体实验')}">${choices}</select><span>BEACON</span>
          <span class="elapsed"></span>
        </div>
        <div class="mx-stage">
          ${isFilm?filmStage(t):`<div class="mx-boxes">${chamber(true)}${chamber(false)}</div>
          ${spec?`<div class="mx-key"><span>${spec.legend}</span><span>${spec.accent}</span></div>`:
            `<div class="mx-legend"><span>0</span><i></i><span>1</span><em></em><span>${t('Target','目标浓度')} 0.25</span></div>`}
          <div class="mx-results">${readout()}${readout()}</div>`}
        </div>
        <div class="measure"><span><small>${t('Action','动作')}</small><b></b></span>
          ${isFilm?'<output class="film-command"></output>':''}
          <button class="mx-end">${t('Run to end','运行到结束')}</button></div>
      </section>
      <section class="editor">
        <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong>
          <div class="version" role="group" aria-label="${t('Program view','程序视图')}">
            <button data-mode="trace" aria-pressed="true">${t('Live trace','逐行执行')}</button>
            <button data-mode="guide" aria-pressed="false">${t('Explain','讲解')}</button>
            <button data-mode="paper" aria-pressed="false">${t('Paper','论文')}</button>
          </div>
        </div>
        <div class="mx-body">
          <div class="mx-trace">
            <div class="listing"></div>
            <div class="mx-repeat" ${spec?'hidden':''}>
              <div><b>${t('Wall pair','移动壁面')}</b><span>${t('8 actions · 4 seconds','8 个动作 · 4 秒')}</span></div>
              <ol aria-label="${t('Repeating sequence of actions','循环动作顺序')}"></ol>
            </div>
          </div>
          <div class="mx-guide" hidden>
            <div class="mx-intro">
              <h3>${intro[0]}</h3>
              <div><b>${t('Input','输入')}</b> ${intro[1]}</div>
              <div><b>${t('Output','输出')}</b> ${intro[2]}</div>
              <div>${intro[3]}</div>
            </div>
          </div>
          <div class="mx-paper" hidden>
            ${spec?`<h3>${t('Algorithm ','算法 ')+spec.number+' · '+spec.title}</h3>
              ${spec.notes.map(note=>'<p>'+note+'</p>').join('')}
              <a href="${paper}" ${outside}>${t('Algorithm ','论文算法 ')+spec.number} ↗</a>
              <a href="${spec.source}" ${outside}>BEACON ↗</a>
              <a href="https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/flow/${isFilm?'film':'models'}.js" ${outside}>${t('Browser solver','浏览器求解器')} ↗</a>`:
            `<h3>${t('Algorithm 13 · BEACON mixing-v0','算法 13 · BEACON mixing-v0')}</h3>
            <p>${t('Garnier and colleagues gave coding agents a budget to try different ways to stir a square cavity. The published controller keeps one pair of opposite walls moving for four actions, then switches to the other pair. It never reads the dye sensors.',
            'Garnier 等人给编程智能体一定的试验预算，让它寻找搅拌方腔中液体的方法。论文给出的程序每四步切换一对相对的壁面，不读取染料传感器。')}</p>
            <p>${t('The appendix gives the switching rule as pseudocode. The trace expresses it in Python. The browser solves the velocity, pressure and dye fields in WebAssembly. A separate run of the original BEACON Python environment supplies the reference fields.',
            '附录用伪代码给出了换向规则，逐行视图将它写成 Python。浏览器用 WebAssembly 求解速度、压力和染料场。核对用的参考场来自独立运行的 BEACON 原版 Python 环境。')}</p>
            <p>${t('Both tanks start with the same square of dye. The right tank is our comparison. Score is the negative sum of the mean absolute errors from a uniform concentration of 0.25. A score closer to zero means faster mixing.',
            '两箱都从形状相同的方块染料开始，右箱是本站的对照实验。每步对浓度和目标 0.25 的绝对差求平均，累加后取负值就是得分。越接近 0，表示混合越快。')}</p>
            <a href="${paper}" ${outside}>${t('Algorithm 13','论文算法 13')} ↗</a>
            <a href="${upstream}" ${outside}>BEACON ↗</a>
            <a href="${source}mixing.cpp" ${outside}>${t('Browser solver','浏览器求解器')} ↗</a>`}
          </div>
        </div>
        <div class="mx-read"><div><b></b><output></output></div><p></p></div>
      </section>
      <div class="tools">
        <button class="toggle"></button>
        ${btn('step',t('Step line','逐行'))}
        ${btn('reset',t('Reset','重置'))}
        <label class="speed">
          <select aria-label="${t('Playback speed','运行速度')}">
            <option value="trace">${t('Line by line','逐行慢放')}</option>
            <option value="0.5">0.5×</option><option selected value="1">1×</option>
            <option value="2">2×</option><option value="4">4×</option>
          </select>${svg('down')}
        </label>
        <span class="runstate"></span>
        <button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
      </div>
    </div>
    <div class="lab-note">
      <div class="lab-caption">${caption}</div>
      <span class="references">
        <button class="notes">${t('Project details','项目资料')}</button>
        <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
        <a class="upstream" ${outside} href="${paper}">${t('Source','原始出处')} ↗</a>
      </span>
    </div>`;
  const main=$('.bench'),compare=spec?null:$('.mx-head select'),speed=$('.speed select');
  const toggle=$('.toggle'),step=$('.step'),end=$('.mx-end');
  const film=isFilm?attachFilm(panel,query,()=>reset(true),()=>{if(state)paint(state)},t):null;
  const draw=all('canvas').map(c=>film?drawFilm(c,film,signal):spec?drawControl(c,fluid):tank(c)),deltas=all('.mx-error b'),scores=all('.mx-total b');
  const descriptions=spec?.guide??[
    t('Action 1 moves the top wall right and the bottom wall left. Action 2 moves the right wall up and the left wall down.',
      '动作 1 让上壁向右、下壁向左。动作 2 让右壁向上、左壁向下。'),
    t('Keep the same pair moving for four actions. Each lasts half a second, so the pair changes every two seconds.',
      '连续四步驱动同一对壁面。一步半秒，每两秒换向一次。'),
    t('Mean error is the average distance from concentration 0.25 right now. Each step subtracts this error from the score.',
      '平均偏差是当前各处浓度与 0.25 相差多少的平均值。得分从 0 开始，每步扣掉当时的偏差。'),
    t('The input is the step index t, starting at 0. The two tanks start from identical states. Neither program reads the flow.',
      '输入是从 0 开始的步号 t。两箱初始条件相同，程序都不读取流场。'),
    t('Divide t by 4 and discard the remainder. Take that number modulo 2. The result is 0 for steps 0–3 and 1 for steps 4–7.',
      '步号 t 除以 4 取整数部分，再对 2 取余。第 0–3 步得到 0，第 4–7 步得到 1。'),
    t('Read one of the two wall commands. The eight actions repeat until the episode ends.',
      '查表取出两组壁面命令之一。每八步重复一次，直到实验结束。'),
    t('Hold the wall velocities for 250 updates of 0.002 s each. The solver recomputes velocity and pressure and transports the dye.',
      '壁面速度不变，每 0.002 秒更新一次，共 250 次。求解器计算速度和压力，再根据流动输运染料。'),
    t('Each action costs the mean distance from the target concentration of 0.25. A score closer to zero is better.',
      '每一步按浓度与目标 0.25 的平均绝对偏差扣分。总分越接近零越好。')
  ];
  const listing=lines.map((line,i)=>{
    const div=document.createElement('div'),b=document.createElement('button');
    b.className='statement';
    b.innerHTML='<b>'+(i+1)+'</b><code></code>';
    const code=b.querySelector('code');
    if(spec?.knots&&i===1){
      code.append('K = [');
      spec.knots.forEach((x,j)=>{
        if(j)code.append(' ');
        const mark=document.createElement('span');
        mark.className='mx-knot';
        mark.textContent=x.toFixed(4);
        const field=document.createElement('span');
        field.style.whiteSpace='nowrap';
        field.append(mark,j+1===spec.knots.length?'':',');code.append(field);
      });
      code.append(']');
    }else code.append(pretty(line));
    b.onclick=()=>{setPlaying(false);pending=0;inspect=i;note(i)};
    div.append(b);$('.listing').append(div);
    const row=document.createElement('div');
    row.innerHTML='<code></code><p></p>';
    row.firstChild.append(pretty(line.trim()));row.lastChild.textContent=descriptions[i];
    $('.mx-guide').append(row);
    return div;
  });
  if(!spec)$('.mx-legend i').style.background=scale;
  for(let i=0;!spec&&i<8;++i){
    const cell=document.createElement('li');
    cell.innerHTML=i<4?'<small>1</small> ↔':'<small>2</small> ↕';
    $('.mx-repeat ol').append(cell);
  }
  const cells=all('.mx-repeat li'),knots=all('.mx-knot');
  const calls=tracePanel($('.mx-body'),t,i=>listing[i].firstChild.click());
  function record(){
    const arc=state?.execution;
    if(!arc)return;
    const trace={...arc,ops:arc.ops.map(op=>({...op,value:lineValue(op.value)}))};
    return calls.paint({trace,values,line:state.event.line},!$('.mx-trace').hidden,listing,inspect??-1);
  }
  const modeButtons=all('[data-mode]');
  for(const button of modeButtons)button.onclick=()=>{
    for(const b of modeButtons){
      b.setAttribute('aria-pressed',String(b===button));
      $('.mx-'+b.dataset.mode).hidden=b!==button;
    }
    if(button.dataset.mode!=='trace'){
      calls.close();record();$('.mx-body').scrollTop=0;setPlaying(false);
    }else if(state)paint(state);
  };
  if(compare){
    const n=Number(query.get('compare'));
    compare.value=query.get('compare')==='fast'?'1':Number.isInteger(n)&&n>=1&&n<=100?String(n):'100';
  }
  $('.mx-kind').onchange=e=>switchFluid(e.target.value);
  let session=0,busy=false,running=false,jump=false,visible=true,last=0,frame=0;
  let state=null,values=[],err=false,inspect=null,pending=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker=new Worker(new URL('./worker.js?v=paths',import.meta.url),{type:'module'});
  const viewport=new IntersectionObserver(([x])=>{visible=x.isIntersecting;last=0});
  viewport.observe(main);
  function lineValue(e){
    if(e.line<0)return '';
    if((fluid==='sloshing'&&e.line===8)||(fluid==='vortex'&&e.line===5))return t('Next ','待执行 ')+detail(e);
    if(spec)return film?.read(e)??detail(e);
    if(e.line===6)return e.progress===250?'r = '+fixed(e.value):e.progress+' / 250';
    return ['word','D','score','t','k','a','r','score'][e.line]+' = '+
      (e.line===7?fixed(e.value):e.value);
  }
  function note(i){
    const visit=record();
    listing.forEach((row,j)=>row.classList.toggle('inspected',inspect===j));
    $('.mx-read b').textContent=i<0?t('Input','输入'):inspect===null?t('Line '+(i+1),'第 '+(i+1)+' 行'):
      t('Inspect L'+(i+1),'查看第 '+(i+1)+' 行');
    $('.mx-read output').classList.toggle('jet-window',isFilm&&i===3);
    $('.mx-read output').textContent=i<0?(spec?.input??t('Step number','步号')):visit?.value||values[i]||'—';
    $('.mx-read p').textContent=fluid==='sloshing'&&i===10&&!state?.fields[0].limit?
      t('Stop if the height leaves the allowed range or after 200 actions.','如果水位越界，或已经执行了 200 步，就停止。'):
      descriptions[i<0?(spec?0:3):i];
  }
  function controls(){
    const done=!!state?.done,playing=running||jump;
    const label=playing?t('Pause','暂停'):done?t('Replay','重播'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    toggle.disabled=!state||err;
    step.disabled=end.disabled=!state||err||done||jump;
    $('.runstate').textContent=err?t('Unavailable','未就绪'):!state?t('Loading','加载中'):
      done&&state.fields[0].limit?t('Height limit','水位越界'):done?t('Finished','已完成'):jump?t('Finishing','运行至终点'):running?t('Running','运行中'):t('Paused','已暂停');
    main.classList.toggle('playing',playing);
  }
  function setPlaying(on){
    if(on){inspect=null;pending=0;if($('.mx-trace').hidden)modeButtons[0].click()}
    running=on;jump=false;last=0;controls();
  }
  function paint(s){
    const time=s.updates*.002;
    for(let j=0;j<2;j++){
      const f=s.fields[j];
      // The action row has already computed this command. The water stays
      // at the preceding solver state until env.command and env.integrate.
      const next=j===0&&fluid==='sloshing'&&s.event.line===8;
      draw[j](next?{...f,u:s.event.value}:f,time);
      deltas[j].textContent=film?film.measure(f):spec?spec.measure(f):f.delta.toFixed(4);
      scores[j].textContent=fixed(f.total);
    }
    $('.elapsed').textContent=spec?spec.time(s):time.toFixed(2)+' s / 50 s';
    if(spec){
      film?.paint(s);
      knots.forEach((el,j)=>el.classList.toggle('hot',s.event.line>=4&&s.index>=0&&(j===s.index||j===s.index+1)));
      if(fluid==='sloshing'){
        const crossed=s.fields[0].limit;
        main.classList.toggle('mx-limit',crossed);
        $('.mx-key').lastElementChild.textContent=crossed?t('Height above 2 · stopped','水位超过 2 · 终止'):spec.accent;
        $('.lab-caption').textContent=crossed?t('At 0.55 s the controlled tank crossed the height limit. The right tank would run for 200 steps. Compare their scores here at step 11, before the baseline continues.',
          '0.55 秒时，左箱最高水位越界，右箱本可以跑满 200 步。画面停在第 11 步，方便比较相同时间内的得分。'):caption;
      }
    }else{
      const [a,b]=s.fields;
      if(s.done){
        const first=a.delta<b.delta?t('The left tank ends more evenly mixed.','最后一帧左箱更均匀。'):t('The right tank ends more evenly mixed.','最后一帧右箱更均匀。');
        const best=a.total>b.total?t('The left tank has the smaller total error over all 100 actions.','把 100 步的偏差加起来，左箱的总偏差更小。'):t('The right tank has the smaller total error over all 100 actions.','把 100 步的偏差加起来，右箱的总偏差更小。');
        $('.lab-caption').textContent=first+t(' ','')+best;
        if(compare.value==='4')$('.lab-caption').textContent=t('Both tanks use the same four-step rule. Every wall motion, concentration and score agrees.','两箱都按每 4 步换向的规则运行，壁面运动、浓度和得分都相同。');
      }else if($('.lab-caption').textContent!==caption)$('.lab-caption').textContent=caption;
      const direction=s.fields[0].action;
      $('.mx-repeat b').textContent=direction===1?t('Top and bottom','上壁和下壁'):direction===2?t('Left and right','左壁和右壁'):t('Wall pair','移动壁面');
    }
    $('.measure b').textContent=(s.event.line<(isFilm?2:3)?0:s.t+1)+' / '+(spec?.stepCount??100);
    const i=s.event.line;
    values=s.values.map(lineValue);
    listing.forEach((row,j)=>row.classList.toggle('on',i===j));
    cells.forEach((cell,j)=>cell.classList.toggle('current',i>=5&&j===s.t%8));
    note(inspect??i);
    // A constant can wrap across several lines on a narrow screen.
    const scroll=$('.mx-body'),row=listing[i];
    if(row&&!calls.expanded&&inspect===null&&!$('.mx-trace').hidden&&scroll.scrollHeight>scroll.clientHeight+1){
      const rect=row.getBoundingClientRect(),box=scroll.getBoundingClientRect();
      if(rect.bottom>box.bottom)scroll.scrollTop+=rect.bottom-box.bottom+3;
      else if(rect.top<box.top)scroll.scrollTop-=box.top-rect.top+3;
    }
  }
  function request(action,ms=0){
    busy=true;
    worker.postMessage({session,action,fluid,hold:Number(compare?.value),ms,...film?.options()});
  }
  function reset(on){
    session++;values=[];state=null;last=0;pending=0;inspect=null;err=false;
    $('.mx-body').scrollTop=0;
    setPlaying(on);
    request('reset');
  }
  function fail(e){
    if(signal.aborted)return;
    err=true;busy=false;setPlaying(false);
    $('.mx-read p').textContent=t('The solver could not run. Reload the page to retry.','求解器未能运行，请刷新页面重试。');
    $('.mx-read p').title=String(e);
  }
  worker.onerror=fail;
  worker.onmessage=({data:s})=>{
    if(signal.aborted||s.session!==session)return;
    if(s.error){fail(s.error);return}
    busy=false;
    const start=state===null;
    state=s;paint(s);
    if(s.done){pending=0;setPlaying(false)}
    else if(pending){pending--;request('line')}
    else if(start)controls();
  };
  function loop(now){
    if(signal.aborted||err)return;
    if(!visible||document.hidden||document.querySelector('dialog[open]')||!state)last=0;
    else if(!busy&&!state.done&&(running||jump)){
      if(!last)last=now;
      const ms=now-last,slow=speed.value==='trace';
      if(jump){request('end');last=now}
      else if(slow&&ms>=670){request('line');last=now}
      else if(!slow&&ms>=16){request('run',Math.min(130,ms)*(+speed.value));last=now}
    }
    frame=requestAnimationFrame(loop);
  }
  if(compare)compare.onchange=()=>{
    const url=new URL(location.href);
    if(compare.value!=='100')url.searchParams.set('compare',compare.value==='1'?'fast':compare.value);
    else url.searchParams.delete('compare');
    history.replaceState(null,'',url);reset(true);
  };
  toggle.onclick=()=>state?.done?reset(true):setPlaying(!running&&!jump);
  $('.reset').onclick=()=>reset(false);
  step.onclick=()=>{
    modeButtons[0].click();inspect=null;setPlaying(false);
    if(busy)pending++;
    else request('line');
  };
  end.onclick=()=>{if($('.mx-trace').hidden)modeButtons[0].click();pending=0;inspect=null;jump=true;running=false;controls()};
  speed.onchange=()=>{last=0};
  function expand(){
    const on=main.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    $('.enlarge').setAttribute('aria-label',on?t('Shrink demo','退出放大'):t('Expand demo','放大实验'));
  }
  $('.enlarge').onclick=expand;
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'flow'}));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&main.classList.contains('expanded'))expand();
  },{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame);worker.terminate();viewport.disconnect();
  },{once:true});
  reset(!reduced);
  frame=requestAnimationFrame(loop);
}
