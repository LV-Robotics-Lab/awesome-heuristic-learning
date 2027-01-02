// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {versions} from './trace.js?v=mc1';
export const link=(url,s)=>`<a class="upstream" href="${url}" target="_blank" rel="noopener noreferrer">${s} ↗</a>`;
export const text=(el,x)=>{if(el.textContent!==String(x))el.textContent=x};
export function layout({tr:t,svg},sense){
  const button=(key,s,cls='')=>`<button type="button" data-mc="${key}" class="${cls}">${s}</button>`;
  const select=(key,title,items=[])=>`<select data-mc="${key}" aria-label="${title}">${items.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>`;
  const file=new URL('./view.css?v=mc1',import.meta.url).href;
  const step=(k,label,arrow)=>`<button type="button" data-mc="${k}" aria-label="${label}" title="${label}">${arrow}</button>`;
  return `<link rel="stylesheet" href="${file}">
  <div class="mc" data-kind="${sense?'sense':'morue'}" aria-busy="true">
    <section class="mc-left">
      <header>
        ${select('engine',t('Chess program','国际象棋程序'),[['morue','Morue'],['chess-sense','ChessSense'],['rust-hl-chess','rust-hl-chess']])}
        ${select('position',t('Position','局面'))}
        ${select('depth',t('Search depth','搜索深度'),[1,2,3,4].map(n=>[n,t('Depth ','深度 ')+n]).concat(sense?[[20000,t('20k nodes','2 万节点')]]:[]))}
      </header>
      <div class="mc-hud">
        <div class="mc-group">${button('watch',sense?t('Watch','观摩'):t('Compare','对比'))}${button('w',t('Play white','执白'))}${button('b',t('Play black','执黑'))}</div>
        <span data-mc="turn" aria-live="polite"></span>
        ${button('undo',t('Undo','悔棋'))}
      </div>
      <div class="mc-body">
        <div class="mc-stage">
          <div class="mc-board" role="group" aria-label="${t('Chess board','国际象棋棋盘')}"></div>
          <div data-mc="promotion" role="group" aria-label="${t('Promote to','升变为')}" hidden>
            <span>${t('Promote to','升变为')}</span>
            ${[['q',t('Queen','后')],['r',t('Rook','车')],['b',t('Bishop','象')],['n',t('Knight','马')]].map(([p,label])=>button('promote'+p,label)).join('')}
            ${button('cancel',t('Cancel','取消'))}
          </div>
          <p data-mc="loading">${t('Opening the board…','正在载入棋盘…')}</p>
        </div>
        <aside class="mc-side">
          <div data-mc="status"></div><strong data-mc="move">—</strong>
          <div data-mc="detail"></div>
          <div class="mc-models">${versions.slice(0,3).map((v,i)=>button('v'+i,'<b>'+v+'</b><span>—</span>')).join('')}</div>
          <div class="mc-probes" data-mc="shortcuts" hidden></div>
          <p data-mc="hint"></p>
          <div data-mc="study" hidden>
            <div class="mc-pager">${step('prev',t('Previous position','上个局面'),'‹')}
              <button type="button" data-mc="sample" aria-label="${t('Pick a position','选择局面')}"></button>
              ${step('next',t('Next position','下个局面'),'›')}</div>
            <div data-mc="jumpbox" hidden><input data-mc="jump" type="number" min="1" aria-label="${t('Position number','局面序号')}">${button('jumpgo',t('Go','前往'))}</div>
            ${button('change',t('Next difference →','下一处分歧 →'))}
          </div>
        </aside>
      </div>
      <div class="mc-footer">
        <div class="mc-readout">
          <div><span data-mc="boardTitle"></span><b data-mc="piece"></b></div>
          <div><span data-mc="valueTitle"></span><b data-mc="value"></b></div>
          <div><span data-mc="nodesTitle">${t('Nodes','节点')}</span><b data-mc="nodes">—</b></div>
        </div>
        <div class="mc-scrub">
          ${step('back',t('Previous candidate','上一候选'),'‹')}
          <output data-mc="where"></output>
          <input type="range" data-mc="seek" min="0" max="1" value="0" aria-label="${t('Search order','搜索顺序')}">
          ${step('forward',t('Next candidate','下一候选'),'›')}
          ${button('finish',t('Decision','看落子'))}
        </div>
      </div>
    </section>
    <section class="mc-right">
      <header>
        <strong>${svg('code')}${t('Program','程序')}</strong>
        <span data-mc="version"></span>
        <div class="mc-group">
          ${button('trace',t('Live trace','逐行执行'))}${button('guide',t('Explain','讲解'))}${button('src',t('Original','原始代码'))}
        </div>
      </header>
      <div class="mc-stack">
        <span data-mc="scope"></span><code data-mc="trail"></code>${button('weights',sense?t('Weights','权重'):t('Tables','位置表'))}${button('calls',t('Calls','调用'))}
      </div>
      <div class="mc-code">
        <div data-mc="traceBody"></div>
        <div data-mc="guideBody" hidden></div>
        <div data-mc="srcBody" hidden>
          <div class="mc-source">${select('file',t('Source file','源文件'))}
          ${button('reveal',t('Follow line','定位当前行'))}<a data-mc="raw" target="_blank" rel="noopener">GitHub ↗</a></div>
          <pre data-mc="source"></pre>
        </div>
        <div data-mc="weightsBody" hidden></div>
        <div data-mc="callsBody" hidden></div>
      </div>
      <div class="mc-info">
        <div><span data-mc="site"></span><b data-mc="result"></b></div>
        <p data-mc="why"></p>
      </div>
    </section>
    <div class="mc-controls">
      ${button('run',svg('play')+t('Play','播放'),'mc-primary')}
      ${button('line',svg('step')+t('Step line','逐行'))}
      ${button('reset',svg('reset')+t('Reset','重置'))}
      ${select('speed',t('Playback speed','播放速度'),[[.25,'¼×'],[.5,'½×'],[1,'1×'],[2,'2×'],[4,'4×']])}
      <span data-mc="state"></span>
      <button type="button" data-mc="full" aria-label="${t('Fullscreen','全屏')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note"><span data-mc="note"></span><span class="lab-links">
    ${link('https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/morue'+(sense?'/sense':''),sense?'GPL · Source':'AGPL · Source')}
    ${link(sense?'https://github.com/muse0123/ChessSense/tree/eecf819d4433eabb52beb4c183c8f017dcf58e60/research':'https://github.com/thibthibaut/morue/tree/e02ab9e170bdb537de63a43836293e1926ab5b24',t('Upstream','原仓库'))}
    <button class="upstream check-toggle" type="button">${t('Verification','复现核对')}</button>
  </span></div>`;
}
