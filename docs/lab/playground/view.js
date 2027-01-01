import {root} from './runtime.js';

export function setup({panel,svg,tr:t}){
  const sheet=new URL('./style.css',import.meta.url);
  if(!document.querySelector('link[href="'+sheet.href+'"]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=sheet;document.head.append(link);
  }
  const btn=(cls,title,icon,label=title)=>'<button type="button" class="'+cls+'" title="'+title+'" aria-label="'+title+'">'+
    (icon?svg(icon):'')+(label?'<span>'+label+'</span>':'')+'</button>';
  const card=letter=>`<div class="lp-card lp-${letter.toLowerCase()}">
    <div class="lp-driver">
      <button class="lp-focus" aria-label="${t('Inspect car','跟踪小车')} ${letter}">${letter}</button>
      <select aria-label="${t('Program','程序')} ${letter}"></select>
      <span class="lp-speed"></span>
    </div>
    <button class="lp-zoom" aria-label="${t('Follow the program for car','跟踪执行程序')} ${letter}">
      <canvas aria-hidden="true"></canvas><span></span>
    </button>
    <div class="lp-signals">
      <div title="line_error · m"><span>${t('Probe','前置点')}</span><output></output></div>
      <div title="e_lat · m"><span>${t('Axle','车轴')}</span><output></output></div>
      <div class="lp-turn" title="${t('Requested → measured turn rate (rad/s)','指令 → 实际角速度（rad/s）')}">
        <span>${t('Turn','转向')}</span><output><small></small><em>→</em><i></i></output>
      </div>
    </div>
    <div class="lp-meter" aria-hidden="true"><i></i><em></em><b></b></div>
  </div>`;
  panel.innerHTML=`<div class="bench lp" aria-busy="true">
    <section class="stage" aria-label="HL Playground">
      <div class="stage-head">
        <select class="lp-family" data-dr="task" aria-label="${t('Driving task','驾驶任务')}"></select>
        <select class="lp-preset" aria-label="${t('Paired examples','对照示例')}"></select>
        ${btn('lp-seek',t('Run up to the marked decision','算至关键一拍'),'target',t('Key step','关键拍'))}
      </div>
      <div class="lp-zone">
        <div class="lp-mapbar">
          <select class="lp-track" aria-label="${t('Track','赛道')}"></select>
          <span class="lp-length"></span>
          <time class="elapsed"></time>
          <button class="lp-mapmode" aria-pressed="false"></button>
        </div>
        <div class="lp-field">
          <canvas class="lp-map" role="img" aria-label="${t('Two live cars on the same course','同赛道上两辆实时行驶的小车')}"></canvas>
          <div class="lp-legend">
            <span><i></i>${t('Axle path','车轴轨迹')}</span>
            <span><i></i>${t('Probe offset','前置偏差')}</span>
            <span><i></i>${t('Track edge','赛道边界')}</span>
          </div>
        </div>
        <div class="lp-pair">${card('A')}${card('B')}</div>
      </div>
      <div class="measure"><p></p></div>
      <div class="lp-loading" role="status"><b></b><button hidden>${t('Retry','重试')}</button></div>
    </section>
    <section class="editor" aria-label="JavaScript">
      <div class="editor-head">
        ${svg('code')}<strong>JS</strong><span class="program-size"></span>
        <div class="version" role="group" aria-label="${t('View','视图')}">
          <button data-pane="trace" aria-pressed="true">${t('Live trace','执行轨迹')}</button>
          <button data-pane="guide" aria-pressed="false">${t('Explain','讲解')}</button>
          <button data-pane="raw" aria-pressed="false">${t('Original','原始代码')}</button>
        </div>
      </div>
      <div class="lp-trace">
        <div class="lp-nav">
          <span class="lp-name"></span><code class="lp-path"></code>
          <button class="exec-button" aria-expanded="false" aria-controls="lp-calls">${t('Calls','调用')}</button>
        </div>
        <div class="lp-input"></div>
        <div id="lp-calls" class="lp-calls" tabindex="0" hidden></div>
        <div class="lp-steps scrollcode" tabindex="0"><div class="listing"></div></div>
        <div class="lp-wheels"></div>
      </div>
      <div class="lp-guide" hidden tabindex="0">
        <div class="lp-explain"></div>
        <label><input type="checkbox" class="lp-math"> ${t('Use this browser’s trigonometry for car B','B 车使用当前浏览器的三角函数')}</label>
        <div class="lp-experiment"></div>
      </div>
      <div class="lp-raw" hidden>
        <div class="lp-files">
          <select aria-label="${t('Original file','源文件')}"></select>
          <button aria-pressed="true">${t('Follow','跟随')}</button>
          <a target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </div>
        <div class="lp-code" tabindex="0"></div>
        <div class="lp-hash"></div>
      </div>
      <div class="lp-feedback">
        <div><button class="lp-here"></button><output></output></div>
        <p></p>
      </div>
    </section>
    <div class="tools">
      ${btn('toggle',t('Run','运行'),'play')}
      ${btn('lp-line',t('Execute the next statement','执行下一条语句'),'step',t('Line','逐行'))}
      ${btn('lp-step',t('Advance one sensor interval','推进一拍'),'target','20 ms')}
      ${btn('lp-end',t('Run both to the end','实算两车到终点'),'',t('Finish','跑完'))}
      ${btn('reset',t('Reset','重置'),'reset')}
      <label class="speed"><select aria-label="${t('Speed','速度')}">
        <option value="auto">${t('Auto','自动')}</option>
        <option value="trace">${t('Lines','逐行')}</option>
        <option value=".25">¼×</option><option value=".5">½×</option>
        <option value="1">1×</option><option value="2">2×</option><option value="4">4×</option>
      </select>${svg('down')}</label>
      <span class="runstate"></span>
      ${btn('enlarge',t('Expand','放大'),'expand','')}
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption">${t('Yang Lin · HL Playground. Tap a car below the map to inspect its program. Each sees only the front offset and wheel speeds.',
      '杨林 · HL Playground。点选下方小车查看对应程序。两车各自只读前置偏差和左右轮速。')}</div>
    <span class="references">
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" href="${root}" target="_blank" rel="noopener noreferrer">${t('Source','原始出处')} ↗</a>
    </span>
  </div>`;
  const q=s=>panel.querySelector(s);
  const bench=q('.bench');
  function loading(value){
    const error=value instanceof Error;
    bench.setAttribute('aria-busy',String(!!value&&!error));
    q('.lp-loading').hidden=!value;
    q('.lp-loading button').hidden=!error;
    q('.lp-loading b').textContent=error?value.message:t('Checking original tracks…','正在核对原始赛道…');
    for(const el of panel.querySelectorAll('.lp-card select,.lp-track,.lp-preset,.lp-math'))el.disabled=!!value&&!error;
  }
  loading(true);
  return {q,bench,loading};
}
