import {firstFit,official} from './history.js?v=rounds1';

export const text=(node,s)=>{if(node.textContent!==String(s))node.textContent=s};
export const bytes=n=>n?(n/1048576).toFixed(n<10485760?2:1)+' MiB':'0 B';
export const swatches=['#ff814f','#8cdecc'];
export const outside=(href,label)=>`<a href="${href}" rel="noopener" target="_blank">${label} ↗</a>`;
export function markup({tr:t,svg,modes}){
  const btn=(name,label,cls='')=>`<button type="button" data-gr="${name}" class="${cls}">${label}</button>`;
  const sel=(name,label,options)=>`<select data-gr="${name}" aria-label="${label}">${options.map(([v,s])=>`<option value="${v}">${s}</option>`).join('')}</select>`;
  const stepper=(name,label)=>`<label class="gr-stepper"><span>${label}</span>
    <button type="button" data-gr="${name}Minus" aria-label="${label} ${t('previous round','上一轮')}">‹</button>
    <input type="number" data-gr="${name}" min="0" max="300" inputmode="numeric" aria-label="${label} ${t('round from 0 to 300','第 0 到 300 轮')}">
    <button type="button" data-gr="${name}Plus" aria-label="${label} ${t('next round','下一轮')}">›</button></label>`;
  return `<div class="go-match g-revisions">
    <div class="g-main">
      <div class="g-top">
        ${sel('series',t('Go series','围棋路线'),[['6.3','6.3'],['6.2','6.2']])}
        ${modes}
        <span class="g-ply" data-gr="turn"></span>
      </div>
      <div class="gr-menu">
        ${sel('example',t('Comparison','对照案例'),[
           ['first',t('First weights','首次使用权重')],['data',t('Weights only','只换权重')],
           ['source',t('Code only','只改代码')],['retake',t('Repeat test','同程序复测')],['final',t('Match player','参赛版')],
           ['custom',t('Custom rounds','自选轮次')]])}
        ${sel('preset',t('Starting position','起始局面'),[[0,t('Empty board','空盘')],[8,t('After 8 moves','第 8 手后')],[42,t('After 42 moves','第 42 手后')]])}
        ${sel('mode',t('Compare or play','对照或对弈'),[[0,t('Compare','对照')],[1,t('Play black','执黑对弈')],[2,t('Play white','执白对弈')]])}
      </div>
      <div class="g-board">
        <canvas tabindex="0" data-gr="board"></canvas>
        <div class="gr-overlay" data-gr="loading">
          <b data-gr="status" role="status">${t('Reading round index…','正在读取轮次…')}</b>
          <progress data-gr="bar" hidden></progress>
          <span data-gr="notice"></span>
          ${btn('launch',t('Run','运行'),'g-primary')}
          <div data-gr="local" hidden>
            <a data-gr="get" target="_blank" rel="noopener">${t('Weights','权重文件')} ↗</a>
            <label>${t('Use local file','导入作者文件')}<input data-gr="file" type="file" accept=".bin,.xz"></label>
          </div>
        </div>
      </div>
      <div class="g-report">
        ${stepper('a','A')}${stepper('b','B')}
        <div class="gr-play" data-gr="play" hidden>${btn('pass',t('Pass','停一手'))}${btn('undo',t('Undo','悔棋'))}</div>
        ${btn('run',t('Run both','运行两版'),'g-primary')}
      </div>
    </div>
    <div class="g-side">
      <div class="g-top">${svg('code')}<strong>${t('Program','程序')}</strong>
        <div class="g-switch">${btn('trace',t('Live trace','逐行执行'))}${btn('explain',t('Explain','讲解'))}${btn('source',t('Original','原始代码'))}</div>
      </div>
      <div class="gr-right">
        <div class="gr-players">${btn('pickA','A')}${btn('pickB','B')}</div>
        <div class="gr-stream" data-gr="stream">
          <div class="gr-call"><span data-gr="path"></span>${btn('calls',t('Calls','调用'))}</div>
          <div class="gr-code" data-gr="code"></div>
          <div class="gr-rank" data-gr="rank"></div>
          <div class="gr-tally" data-gr="score"></div>
        </div>
        <div data-gr="help" class="gr-help" hidden></div>
        <div data-gr="original" class="gr-original" hidden></div>
      </div>
    </div>
    <div class="g-tools">
      ${btn('toggle',svg('play')+t('Play','运行'),'g-primary')}
      ${btn('step',t('Step','单步'))}
      <input data-gr="seek" type="range" min="0" max="1" value="0" aria-label="${t('Search event','搜索事件')}">
      <output data-gr="event"></output>
      ${btn('end',t('To decision','到落子'))}
      ${sel('speed',t('Playback speed','播放速度'),[[0.25,'¼×'],[1,'1×'],[2,'2×'],[5,'5×']])}
      <button data-gr="expand" aria-label="${t('Fullscreen','全屏')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note"><span data-gr="note"></span><span class="lab-links">
    <a class="upstream" target="_blank" rel="noopener" data-gr="link">C++ ↗</a>
    <a class="upstream" target="_blank" rel="noopener" data-gr="history">${t('All rounds','完整记录')} ↗</a>
    <button type="button" class="upstream check-toggle">${t('Verification','复现核对')}</button>
  </span></div>`;
}

// A is the selected round. B is an independent reference on the same prefix.
export function example(key,v){
  if(key==='first')return [v,firstFit(v),firstFit(v)-1];
  if(key==='data')return ['6.2',149,148];
  if(key==='source')return v==='6.2'?[v,300,127]:[v,10,9];
  if(key==='retake')return [v,300,v==='6.2'?129:227];
  if(key==='final')return [v,official(v),0];
  return null;
}
