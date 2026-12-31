import {project} from './runtime.js';

export function setup(panel,t,svg){
  for(const [id,file] of [['cg-styles','../../classic-golf/style.css'],['rgb-gauge-styles','style.css']]){
    if(document.getElementById(id))continue;
    const node=document.createElement('link');
    node.id=id;node.rel='stylesheet';node.href=new URL(file,import.meta.url);
    document.head.append(node);
  }
  const btn=(cls,title,icon,label=title)=>'<button type="button" class="'+cls+'" title="'+title+'" aria-label="'+title+'">'+
    (icon?svg(icon):'')+(label?'<span>'+label+'</span>':'')+'</button>';
  panel.innerHTML=`<div class="bench cg rg cg-starting" aria-busy="true">
  <section class="stage" aria-label="Acrobot · 6 × 257 RGB">
    <div class="stage-head">
      <select class="cg-task" aria-label="Gymnasium"></select>
      <select class="cg-policy" aria-label="RGB"></select>
      <label class="seed"><span>${t('Start','开局')}</span><select class="cg-seed" aria-label="${t('Seed','种子')}" disabled></select>${svg('down')}</label>
      ${btn('cg-next',t('Next start','下一局'),'right','')}
    </div>
    <div class="rg-scene">
      <div class="rg-race"></div>
      <div class="rg-observation">
        <div class="rg-sensor-head"><b></b><span></span></div>
        <div class="rg-sensors">
          <div class="rg-names"></div><div class="rg-bars"><canvas aria-label="${t('Exact RGB input','策略收到的原始 RGB')}" width="257" height="6"></canvas><div></div></div>
          <div class="rg-values"></div>
          <aside><span></span><b></b><div class="rg-plan"></div><small></small></aside>
        </div>
      </div>
      <div class="cg-wait" role="status">
        <strong>${t('Starting Python…','启动 Python…')}</strong>
        <p></p><button type="button" hidden>${t('Retry','重试')}</button>
      </div>
    </div>
    <div class="measure"><span class="rg-seed"></span><span class="rg-result"></span></div>
  </section>
  <section class="editor" aria-label="Python">
    <div class="editor-head">${svg('code')}<strong>Python</strong><span class="program-size"></span>
      <div class="version" role="group" aria-label="${t('View','视图')}">
        <button data-pane="trace" aria-pressed="true">${t('Live trace','执行轨迹')}</button>
        <button data-pane="explain" aria-pressed="false">${t('Explain','讲解')}</button>
        <button data-pane="source" aria-pressed="false">${t('Original','原始代码')}</button>
      </div>
    </div>
    <div class="cg-content">
      <div class="cg-trace">
        <div class="exec-view">
          <div class="exec-bar"><b class="exec-no"></b><code class="exec-path"><bdi dir="ltr"></bdi></code><button class="exec-button" aria-expanded="false">${t('Calls','调用')}</button></div>
          <div class="rg-calls" hidden tabindex="0"></div>
          <div class="cg-scroll scrollcode" tabindex="0"><div class="listing"></div></div>
        </div>
      </div>
      <div class="cg-guide" tabindex="0" hidden></div>
      <div class="cg-source" hidden>
        <div><select aria-label="${t('Program file','源文件')}"></select><button class="rg-follow">${t('Follow','跟随')}</button>
          <a target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
        <div class="cg-code" tabindex="0"></div>
      </div>
    </div>
    <div class="cg-reading"><div><button class="cg-line" type="button">—</button><output></output></div><p></p></div>
  </section>
  <div class="tools">
    ${btn('toggle',t('Run','运行'),'play')}
    ${btn('cg-call',t('Next measured operation','执行下个操作'),'step',t('Call','调用'))}
    ${btn('cg-step',t('Advance 0.2 seconds','推进 0.2 秒'),'target',t('Step','单步'))}
    ${btn('cg-end',t('Compute to the end','实算到终点'),null,t('Finish','跑完'))}
    ${btn('reset',t('Reset','重置'),'reset')}
    <label class="speed"><select aria-label="${t('Speed','速度')}">
      <option value="trace">${t('Calls','逐调用')}</option><option value=".33">⅓×</option>
      <option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option>
    </select>${svg('down')}</label>
    <span class="runstate"></span>
    ${btn('enlarge',t('Expand','放大'),'expand','')}
  </div></div>
  <div class="lab-note">
    <div class="lab-caption">${t('baryon · Acrobot-v1 · Choose a pendulum to inspect its RGB input and program.',
      'baryon · Acrobot-v1 · 点选一侧双摆，查看它的仪表图与执行过程。')}</div>
    <span class="references"><button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" href="${project}" target="_blank" rel="noopener noreferrer">${t('Source','原始出处')} ↗</a></span>
  </div>`;
  const q=s=>panel.querySelector(s);
  const bench=q('.bench');
  q('.cg-next').disabled=true;
  function wait(now){
    const error=now instanceof Error;
    bench.classList.toggle('cg-starting',!!now);
    bench.setAttribute('aria-busy',String(!!now&&!error));
    q('.cg-wait').hidden=!now;
    if(!now)return;
    q('.cg-wait button').hidden=!error;
    const label=error?t('Original unavailable','原始文件未能载入'):
      now==='numpy'?t('Starting Python…','启动 Python…'):
      now==='gymnasium'?t('Starting Gymnasium…','启动 Gymnasium…'):
      now==='reset'?t('Resetting…','初始化…'):t('Checking source files','校验原程序')+(now.count?'  '+now.done+' / '+now.count:'');
    q('.cg-wait strong').textContent=label;
    q('.cg-wait p').textContent=error?now.message.slice(-340):
      t('Python and physics run in this tab.','本地执行 Python 和物理积分。');
  }
  wait(true);
  return {q,bench,wait};
}
