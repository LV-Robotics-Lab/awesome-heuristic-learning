import {lines} from './engine.js';
import {tank,scale} from './render.js';

const paper='https://arxiv.org/html/2607.11565v1#alg13';
const upstream='https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/mixing/mixing.py';
const source='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/flow/';
const outside='target="_blank" rel="noopener noreferrer"';
const fixed=n=>n.toFixed(3).replace('-','−');

export function mount({panel,signal,svg,tr:t,pretty}){
  const $=sel=>panel.querySelector(sel);
  const all=sel=>[...panel.querySelectorAll(sel)];
  const btn=(name,label,icon=name)=>`<button class="${name}" aria-label="${label}">${svg(icon)}<span>${label}</span></button>`;
  const chamber=main=>`<div class="mx-tank">
    <div class="mx-head">${main?'<strong>'+t('Every 4 steps','每 4 步换向')+'</strong>':
    `<select aria-label="${t('Compare with','对照策略')}">
      <option value="100">${t('Fixed pair','固定方向')}</option>
      <option value="1">${t('Switch every step','每步换向')}</option>
    </select>`}</div>
    <div class="mx-surface"><canvas width="600" height="600" role="img" aria-label="${main?t('Dye with the published controller','论文控制器下的染料分布'):t('Dye with comparison controller','对照策略下的染料分布')}"></canvas></div>
  </div>`;
  const readout=()=>`<div class="mx-pair">
    <div class="mx-error"><span>${t('Mean error','平均偏差')}</span> <b>—</b></div>
    <div class="mx-total"><span>${t('Score','得分')}</span> <b>—</b></div>
  </div>`;
  panel.innerHTML=`
    <div class="bench mx">
      <section class="stage">
        <div class="stage-head">
          <strong>${t('Dye mixing','染料混合')}</strong><span>BEACON</span>
          <span class="elapsed"></span>
        </div>
        <div class="mx-stage">
          <div class="mx-boxes">${chamber(true)}${chamber(false)}</div>
          <div class="mx-legend">
            <span>0</span><i></i><span>1</span><em></em><span>${t('Target','目标浓度')} 0.25</span>
          </div>
          <div class="mx-results">${readout()}${readout()}</div>
        </div>
        <div class="measure"><span><small>${t('Action','动作')}</small><b></b></span>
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
            <div class="mx-repeat">
              <div><b>${t('Wall pair','移动壁面')}</b><span>${t('8 actions · 4 seconds','8 个动作 · 4 秒')}</span></div>
              <ol aria-label="${t('Repeating sequence of actions','循环动作顺序')}"></ol>
            </div>
          </div>
          <div class="mx-guide" hidden></div>
          <div class="mx-paper" hidden>
            <h3>${t('Algorithm 13 · BEACON mixing-v0','算法 13 · BEACON mixing-v0')}</h3>
            <p>${t('Garnier and colleagues gave coding agents a budget to try different ways to stir a square cavity. The published controller keeps one pair of opposite walls moving for four actions, then switches to the other pair. It never reads the dye sensors.',
            'Garnier 等人给编程智能体一定的试验预算，让它寻找搅拌方腔中液体的方法。论文给出的程序每四步切换一对相对的壁面，不读取染料传感器。')}</p>
            <p>${t('The appendix gives the switching rule as pseudocode. The trace expresses it in Python. The browser solves the velocity, pressure and dye fields in WebAssembly. A separate run of the original BEACON Python environment supplies the reference fields.',
            '附录用伪代码给出了换向规则，逐行视图将它写成 Python。浏览器用 WebAssembly 求解速度、压力和染料场。核对用的参考场来自独立运行的 BEACON 原版 Python 环境。')}</p>
            <p>${t('Both tanks start with the same square of dye. The right tank is our comparison. Score is the negative sum of the mean absolute errors from a uniform concentration of 0.25. A score closer to zero means faster mixing.',
            '两箱都从形状相同的方块染料开始，右箱是本站的对照实验。每步对浓度和目标 0.25 的绝对差求平均，累加后取负值就是得分。越接近 0，表示混合越快。')}</p>
            <a href="${paper}" ${outside}>${t('Algorithm 13','论文算法 13')} ↗</a>
            <a href="${upstream}" ${outside}>BEACON ↗</a>
            <a href="${source}mixing.cpp" ${outside}>${t('Browser solver','浏览器求解器')} ↗</a>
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
      <div class="lab-caption">${t('The arrows show which walls move. Watch how changing direction stretches the dye. The closer the score gets to zero, the better.',
        '箭头指示壁面的运动方向。观察换向如何把染料拉成细长条，得分越接近 0 越好。')}</div>
      <span class="references">
        <button class="notes">${t('Project details','项目资料')}</button>
        <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
        <a class="upstream" ${outside} href="${paper}">${t('Source','原始出处')} ↗</a>
      </span>
    </div>`;
  const main=$('.bench'),compare=$('.mx-head select'),speed=$('.speed select');
  const toggle=$('.toggle'),step=$('.step'),end=$('.mx-end');
  const draw=all('canvas').map(tank),deltas=all('.mx-error b'),scores=all('.mx-total b');
  const descriptions=[
    t('Action 1 moves the top wall right and the bottom wall left. Action 2 moves the right wall up and the left wall down.',
      '动作 1 让上壁向右、下壁向左。动作 2 让右壁向上、左壁向下。'),
    t('Keep the same pair moving for four actions. Each lasts half a second, so the pair changes every two seconds.',
      '连续四步驱动同一对壁面。一步半秒，每两秒换向一次。'),
    t('Start both scores at zero. More even dye distribution means a smaller penalty at each step.',
      '两边得分都从零开始。染料分布越均匀，每一步的扣分就越少。'),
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
    b.querySelector('code').append(pretty(line));
    b.onclick=()=>{setPlaying(false);pending=0;inspect=i;note(i)};
    div.append(b);$('.listing').append(div);
    const row=document.createElement('div');
    row.innerHTML='<code></code><p></p>';
    row.firstChild.append(pretty(line.trim()));row.lastChild.textContent=descriptions[i];
    $('.mx-guide').append(row);
    return div;
  });
  $('.mx-legend i').style.background=scale;
  for(let i=0;i<8;++i){
    const cell=document.createElement('li');
    cell.textContent=i<4?'↔':'↕';
    $('.mx-repeat ol').append(cell);
  }
  const cells=all('.mx-repeat li');
  const modeButtons=all('[data-mode]');
  for(const button of modeButtons)button.onclick=()=>{
    for(const b of modeButtons){
      b.setAttribute('aria-pressed',String(b===button));
      $('.mx-'+b.dataset.mode).hidden=b!==button;
    }
    if(button.dataset.mode!=='trace')setPlaying(false);
  };
  const query=new URL(location.href).searchParams;
  compare.value=query.get('compare')==='fast'?'1':'100';
  let session=0,busy=false,running=false,jump=false,visible=true,last=0,frame=0;
  let state=null,values=[],err=false,inspect=null,pending=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const viewport=new IntersectionObserver(([x])=>{visible=x.isIntersecting;last=0});
  viewport.observe(main);
  function lineValue(e){
    if(e.line<0)return '';
    if(e.line===6)return e.progress===250?'r = '+fixed(e.value):e.progress+' / 250';
    return ['word','D','score','t','k','a','r','score'][e.line]+' = '+
      (e.line===7?fixed(e.value):e.value);
  }
  function note(i){
    listing.forEach((row,j)=>row.classList.toggle('inspected',inspect===j));
    $('.mx-read b').textContent=i<0?t('Input','输入'):t('Line '+(i+1),'第 '+(i+1)+' 行');
    $('.mx-read output').textContent=i<0?t('Step number','步号'):values[i]||'—';
    $('.mx-read p').textContent=descriptions[i<0?3:i];
  }
  function controls(){
    const done=!!state?.done,playing=running||jump;
    const label=playing?t('Pause','暂停'):done?t('Replay','重播'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    toggle.disabled=!state||err;
    step.disabled=end.disabled=!state||err||done||jump;
    $('.runstate').textContent=err?t('Unavailable','未就绪'):!state?t('Loading','加载中'):
      done?t('Finished','已完成'):jump?t('Finishing','运行至终点'):running?t('Running','运行中'):t('Paused','已暂停');
    main.classList.toggle('playing',playing);
  }
  function setPlaying(on){
    if(on){inspect=null;pending=0}
    running=on;jump=false;last=0;controls();
  }
  function paint(s){
    const time=s.updates*.002;
    for(let j=0;j<2;j++){
      const f=s.fields[j];draw[j](f,time);
      deltas[j].textContent=f.delta.toFixed(4);
      scores[j].textContent=fixed(f.total);
    }
    $('.elapsed').textContent=time.toFixed(2)+' s / 50 s';
    $('.measure b').textContent=(s.event.line<3?0:s.t+1)+' / 100';
    const i=s.event.line;
    values=s.values.map(lineValue);
    listing.forEach((row,j)=>row.classList.toggle('on',i===j));
    cells.forEach((cell,j)=>cell.classList.toggle('current',i>=5&&j===s.t%8));
    note(inspect??i);
  }
  function request(action,ms=0){
    busy=true;
    worker.postMessage({session,action,hold:+compare.value,ms});
  }
  function reset(on){
    session++;values=[];state=null;last=0;pending=0;inspect=null;err=false;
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
  compare.onchange=()=>{
    const url=new URL(location.href);
    if(compare.value==='1')url.searchParams.set('compare','fast');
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
  end.onclick=()=>{pending=0;inspect=null;jump=true;running=false;controls()};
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
