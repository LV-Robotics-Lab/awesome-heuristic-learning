const release='https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/sim_tasks/push_t';

export function markup(t,svg){
  const btn=(cls,title,icon,label=title)=>'<button type="button" class="'+cls+'" title="'+title+'" aria-label="'+title+'">'+
    (icon?svg(icon):'')+(label?'<span>'+label+'</span>':'')+'</button>';
  const seed=t('Seed','种子'),choose=t('Inspect the policy camera','查看策略输入');
  return `
  <div class="bench pcp pcp-starting" aria-busy="true">
    <section class="stage" aria-label="Push-T">
      <div class="stage-head">
        <strong>Push-T</strong><span class="pcp-author">Pixel Code Policy</span>
        <label class="seed">${seed}<select aria-label="${seed}"></select>${svg('down')}</label>
        ${btn('pcp-next',t('Next seed','下一个种子'),'right','')}
      </div>
      <div class="pcp-lab">
        <div class="pcp-board">
          <canvas class="pcp-scene" width="1024" height="1024" aria-label="${t('Planar contact simulation','平面接触仿真')}"></canvas>
        </div>
        <aside>
          <div class="pcp-camera" aria-label="${choose}">
            <div class="pcp-channel"><button type="button" aria-pressed="true">RGB</button>
              <button type="button" aria-pressed="false" title="${t('Brightness evidence','亮度差值')}" aria-label="${t('Brightness evidence','亮度差值')}">Δ</button></div>
            <canvas width="96" height="96" class="pcp-input" aria-label="${choose}"></canvas>
            <small>96 × 96 <span></span></small>
          </div>
          <div class="pcp-reading pcp-disc"><small>${t('Disc XY','圆盘 XY')}</small><b>—</b></div>
          <div class="pcp-reading pcp-goal"><small>${t('Target XY','目标 XY')}</small><b>—</b></div>
          <div class="pcp-reading pcp-status"><small>${t('Skill','技能')}</small><b>—</b></div>
        </aside>
        <div class="pcp-waiting" role="status">
          <b>${t('Preparing Push-T…','正在准备 Push-T…')}</b>
          <span>${t('First visit loads about 43 MB. This run stays in your browser.','首次加载约 43 MB。本轮仿真在浏览器内运行。')}</span>
        </div>
      </div>
      <div class="measure">
        <span><small>${t('Overlap','覆盖率')}</small><b class="pcp-score">—</b></span>
        <span class="pcp-meter"><i></i></span>
        <span><small>${t('Goal','目标')}</small><b>&gt;95%</b></span>
        <span class="pcp-steps"><small>${t('Step','步数')}</small><b>0 / 300</b></span>
      </div>
    </section>
    <section class="editor" aria-label="Python">
      <div class="editor-head">${svg('code')}<strong>Python</strong>
        <div class="version" role="group" aria-label="${t('Inspect execution','查看执行')}">
          <button data-pcp-view="live" aria-pressed="true">${t('Live trace','执行轨迹')}</button>
          <button data-pcp-view="targets" aria-pressed="false">${t('Targets','目标序列')}</button>
          <button data-pcp-view="original" aria-pressed="false">${t('Original','原始代码')}</button>
        </div>
      </div>
      <div class="pcp-mid">
        <div class="pcp-scroll scrollcode" tabindex="0"><div class="listing pcp-lines"></div></div>
        <div class="pcp-targets" hidden>
          <p>${t('Sixteen predicted XY targets. Use up to eight, then take a fresh observation.',
                 '每次生成 16 对坐标，最多执行 8 对后重新观测。')}</p>
          <small class="pcp-wait" hidden>${t('Waiting for a prediction.','等待本次预测。')}</small>
          <div class="pcp-rows"></div>
        </div>
        <div class="pcp-source" hidden>
          <div class="pcp-docs">
            <select class="pcp-pick" aria-label="${t('Release file','原始文件')}"></select>
            <label><input class="pcp-auto" type="checkbox" checked>${t('Follow','跟随')}</label>
            <a target="_blank" rel="noopener noreferrer" class="pcp-open">GitHub ↗</a>
          </div>
          <div class="pcp-file compact" tabindex="0"></div>
          <div class="pcp-artifact" hidden>
            <canvas class="pcp-luma" width="96" height="96" aria-label="${t('Fitted background','拟合背景')}"></canvas>
            <div><b>luma · float32</b>
            <p>${t('Choose a pixel to inspect the fitted background value.','点选像素，查看拟合背景中的原始亮度。')}</p>
            <input type="range" min="0" max="9215" value="4656" class="pcp-cell" aria-label="${t('Pixel index','像素序号')}">
            <output class="pcp-coord"></output></div>
          </div>
        </div>
      </div>
      <div class="pcp-readout">
        <div><button type="button" class="pcp-at" title="${t('Show source line','查看源码行')}"></button>
          <output class="pcp-value"></output></div>
        <p class="pcp-why">${t('Guide the T into the green target using only RGB and the disc position.',
          '仅凭 RGB 图和圆盘位置，把 T 块推到绿色目标区域。')}</p>
      </div>
    </section>
    <div class="tools">
      ${btn('toggle',t('Run','运行'),'play')}
      ${btn('pcp-call',t('Step one Python return','下一次 Python 返回'),'step',t('Call','调用'))}
      ${btn('pcp-command',t('Execute one target','执行一个目标'),'target',t('Target','单步'))}
      ${btn('reset',t('Restart seed','重跑当前种子'),'reset',t('Reset','重跑'))}
      <label class="speed">
        <select aria-label="${t('Playback speed','播放速度')}">
          <option value="slow">${t('Slow','慢放')}</option>
          <option value="play" selected>1×</option><option value="fast">3×</option>
          <option value="finish">${t('Max','最快')}</option>
        </select>${svg('down')}
      </label>
      <label class="pcp-history">
        <span>${t('Review','回看')}</span>
        <input type="range" min="0" max="0" value="0" aria-label="${t('Review executed calls','回看已执行调用')}">
        <output class="pcp-count"></output>
      </label>
      <span class="runstate"></span>
      ${btn('enlarge',t('Expand demo','放大实验'),'expand','')}
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption">${t(
      'The inset shows the RGB input. Dots mark upcoming disc targets. The orange outline follows the estimated T pose.',
      '小图是策略读取的 RGB 输入。圆点标出接下来的圆盘目标，橙色虚线是估算的 T 块。')}</div>
    <span class="references">
      <button class="notes">${svg('play')}${t('Original videos','原作视频')}</button>
      <button type="button" class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream original-link" href="${release}" target="_blank" rel="noopener noreferrer">${t('Source','原始出处')} ↗</a>
    </span>
  </div>`;
}
