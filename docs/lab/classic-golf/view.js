import {link} from './details.js';

function html(t,svg){
  const b=(cls,title,icon,label=title)=>'<button type="button" class="'+cls+'" title="'+title+'" aria-label="'+title+'">'+
    (icon?svg(icon):'')+(label?'<span>'+label+'</span>':'')+'</button>';
  return `<div class="bench cg" aria-busy="true">
    <section class="stage" aria-label="Policy Golf">
      <div class="stage-head">
        <select class="cg-task" aria-label="${t('Environment','环境')}"></select>
        <select class="cg-policy" aria-label="${t('Policy','策略')}"></select>
        <label class="seed"><span>${t('Seed','种子')}</span><select class="cg-seed" aria-label="${t('Seed','种子')}"></select>${svg('down')}</label>
        ${b('cg-next',t('Next seed','下一个种子'),'right','')}
      </div>
      <div class="cg-mid">
        <div class="cg-world">
          <canvas aria-label="${t('Gymnasium state','Gymnasium 物理状态')}"></canvas>
          <div class="cg-wait" role="status">
            <strong>${t('Loading Python…','正在加载 Python…')}</strong>
            <p></p><button type="button" hidden>${t('Retry','重试')}</button>
          </div>
        </div>
        <div class="cg-cells">
          <div><small class="cg-input-name">o</small><b class="cg-input">—</b></div>
          <div><small>play(o)</small><b class="cg-raw">—</b></div>
          <div><small class="cg-command">${t('Command','指令')}</small><b class="cg-applied">—</b></div>
        </div>
        <div class="cg-test">
          <span>${t('Try one action','试改一步')}</span>
          <div class="cg-alts"></div>
          <output class="cg-response"></output>
          ${b('cg-stop-test',t('Close comparison','关闭对照'),null,'×')}
        </div>
      </div>
      <div class="measure">
        <span><small>${t('Step','步数')}</small><b class="cg-count">—</b></span>
        <span><small>${t('Return','回报')}</small><b class="cg-return">—</b></span>
        <span class="cg-target"></span>
      </div>
    </section>
    <section class="editor" aria-label="Python">
      <div class="editor-head">${svg('code')}<strong>Python</strong><span class="program-size"></span>
        <div class="version" role="group" aria-label="${t('Inspect execution','查看执行')}">
          <button data-pane="trace" aria-pressed="true">${t('Live trace','执行轨迹')}</button>
          <button data-pane="explain" aria-pressed="false">${t('Explain','说明')}</button>
          <button data-pane="source" aria-pressed="false">${t('Original','原始代码')}</button>
        </div>
      </div>
      <div class="cg-content">
        <div class="cg-trace">
          <button class="cg-one" title="${t('Open the original policy','查看原始策略')}"><code></code></button>
          <div class="cg-scroll scrollcode" tabindex="0"><div class="listing"></div></div>
        </div>
        <div class="cg-guide" tabindex="0" hidden></div>
        <div class="cg-source" hidden>
          <div><select aria-label="${t('Original file','原始文件')}"></select>
          <a target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
          <div class="cg-code" tabindex="0"></div>
        </div>
      </div>
      <div class="cg-reading">
        <div><button class="cg-line" type="button" title="${t('Jump to original line','查看原始行')}">—</button><output></output></div>
        <p></p>
      </div>
    </section>
    <div class="tools">
      ${b('toggle',t('Run','运行'),'play')}
      ${b('cg-call',t('Inspect one Python operation','查看一个 Python 操作'),'step',t('Call','调用'))}
      ${b('cg-step',t('Advance one environment step','推进一个环境步'),'target',t('Step','单步'))}
      ${b('cg-end',t('Run to the end','运行到终点'),null,t('Finish','跑完'))}
      ${b('reset',t('Run this seed again','重跑当前种子'),'reset',t('Reset','重跑'))}
      <label class="speed"><select aria-label="${t('Execution speed','运行速度')}">
        <option value="trace">${t('Calls','逐调用')}</option>
        <option value="0.25">¼×</option><option value="1" selected>1×</option><option value="4">4×</option>
      </select>${svg('down')}</label>
      <label class="cg-history"><span>${t('Review','回看')}</span><input type="range" value="0" min="0" max="0"
         aria-label="${t('Review executed operations','回看已执行操作')}"></label>
      <form class="cg-jump">
        <input type="number" min="0" step="1" inputmode="numeric" placeholder="#"
          aria-label="${t('Step to compute','指定步数')}" required>
        <button type="submit" title="${t('Compute up to this step','运行至指定步')}"
          aria-label="${t('Compute up to this step','运行至指定步')}">${t('Go','前往')}</button>
      </form>
      <span class="runstate"></span>
      ${b('enlarge',t('Expand demo','放大实验'),'expand','')}
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption"></div>
    <span class="references">
      <button class="upstream cg-runtime"></button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream cg-link" target="_blank" rel="noopener noreferrer">${t('Source','原始出处')} ↗</a>
    </span>
  </div>`;
}

export function setup(panel,t,svg){
  if(!document.getElementById('cg-styles')){
    const css=document.createElement('link');
    css.id='cg-styles';css.rel='stylesheet';css.href=new URL('style.css',import.meta.url);
    document.head.append(css);
  }
  panel.innerHTML=html(t,svg);
  const q=sel=>panel.querySelector(sel);
  q('.cg-stop-test').hidden=true;
  const bench=q('.cg');
  let ready=false;
  return {
    q,bench,ready:()=>ready,
    update(task,description,compat){
      q('.program-size').textContent=description.bytes+' B';
      q('.lab-caption').textContent='tantansir · Policy Golf · Gymnasium 1.4.0 · '+
        (compat?'NumPy 1.26.4':'NumPy 2.4.6');
      q('.cg-runtime').textContent=compat?t('Use site runtime','用站内环境'):t('Load NumPy 1.26.4 · 25.7 MB','加载 NumPy 1.26.4 · 25.7 MB');
      q('.cg-link').href=link(task+'.py');
      q('.cg-target').textContent=description.limit;
      q('.cg-target').title=description.goal;
      q('.cg-reading p').textContent=description.goal;
    },
    waiting(v){
      ready=false;
      const err=v instanceof Error;
      q('.cg-wait').hidden=false;bench.classList.add('cg-starting');
      q('.cg-wait button').hidden=!err;
      bench.setAttribute('aria-busy',String(!err));
      q('.cg-wait strong').textContent=err?t('Environment unavailable','运行环境加载失败'):
        v==='gymnasium'?t('Starting Gymnasium…','正在启动 Gymnasium…'):
        v==='numpy'?t('Loading NumPy…','正在加载 NumPy…'):
        v?.total?t('Checking NumPy 1.26.4…','正在核验 NumPy 1.26.4…'):t('Starting Python…','正在启动 Python…');
      q('.cg-wait p').textContent=err?String(v.message).slice(0,280):v?.total?
        (v.loaded/1e6).toFixed(1)+' / '+(v.total/1e6).toFixed(1)+' MB':
        t('The browser runs the policy and the physics locally.','控制器和物理环境都在本页运行。');
    },
    opened(){
      ready=true;q('.cg-wait').hidden=true;bench.classList.remove('cg-starting');bench.setAttribute('aria-busy','false');
    }
  };
}
