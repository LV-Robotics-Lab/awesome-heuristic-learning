const b=(action,text,title='')=>`<button type="button" class="hg-${action}"${title?' title="'+title+'" aria-label="'+title+'"':''}>${text}</button>`;
const canvas=(cls,w,h,label,slider=false)=>`<canvas class="hg-${cls}" width="${w}" height="${h}" aria-label="${label}"${slider?' tabindex="0" role="slider" aria-valuemin="0"':''}></canvas>`;
export function heading(t){
  const label=t('MNIST test image, 0 to 9999','MNIST 测试图编号，0 至 9999');
  return `<select class="digit-picker"></select><span class="hg-nav">
    ${b('prev','‹',t('Previous image','上一张'))}
    <label><span>#</span><input type="number" inputmode="numeric" min="0" max="9999" required step="1" class="hg-index" title="${label}" aria-label="${label}"></label>
    ${b('next','›',t('Next image','下一张'))}
    ${b('miss',t('Next error','下一错例'),t('Run the next of 130 known misses','运行 130 个已知错例中的下一张'))}
  </span>`;
}
export function markup(t){
  return `<div class="hg-board">
    <div class="hg-top">
      <div class="hg-tabs">
        ${b('trace',t('Digit','笔迹'))}
        ${b('params',t('2,880 weights','2,880 权重'))}
        ${b('write',t('Draw','手写'))}
      </div>
      <output class="hg-answer" aria-live="polite"></output>
    </div>
    <div class="hg-task" data-page="0">
      <div class="hg-pair">
        <div class="hg-card">
          <div class="hg-label"><b class="hg-img-label"></b>${b('raw',t('Original','原图'))}</div>
          <div class="hg-image">${canvas('ink',448,448,t('Window on the input. Arrow keys move between windows.','笔迹窗口，用方向键调整位置。'),true)}</div>
          <div class="hg-meta"><output class="hg-ink-info"></output></div>
        </div>
        <div class="hg-card">
          <div class="hg-label"><b class="hg-chart-label"></b><output class="hg-units"></output></div>
          <div class="hg-image">
            ${canvas('chart',448,448,t('Current expression output','当前表达式结果'))}
            <div class="hg-scores" hidden></div>
          </div>
          <div class="hg-meta"><output class="hg-chart-info"></output></div>
        </div>
      </div>
      <div class="hg-divider"><span class="hg-map-label"></span><output class="hg-bin"></output></div>
      <div class="hg-tiles">${Array.from({length:8},(_,i)=>b('tile',canvas('tile-picture',144,144,String(i))+'<span></span>')).join('')}</div>
      <div class="hg-hint"></div>
    </div>
    <div class="hg-book" data-page="1" hidden>
      <div class="hg-w-head"><span>${t('Digit × direction','数字 × 方向')}</span>
        <span class="hg-legend"><i></i>0<i></i>1<i></i>2</span>
        <label>W[<input class="hg-slot" type="number" min="0" max="2879" required step="1" aria-label="${t('Weight index','权重下标')}">]</label>
      </div>
      <div class="hg-w-map">
        <div class="hg-atlas">${canvas('matrix',574,700,t('Ten classes by eight angles. Use arrow keys to select a map.','十类八个方向，用方向键切换。'),true)}</div>
        <div class="hg-zoom">
          <output class="hg-w-caption"></output>
          ${canvas('detail',300,300,t('Choose one of the 36 window weights','选择 36 个窗口之一'),true)}
          <output class="hg-product"></output>
          <div class="hg-fit"></div>
        </div>
      </div>
      <div class="hg-pack">
        <div class="hg-w-head"><button class="hg-address" title="${t('Show these literal bytes in the source','在源码中查看对应字节')}"></button><output class="hg-code"></output></div>
        <div class="hg-places">${[0,1,2,3,4].map(()=>b('trit','')).join('')}</div>
        <div class="hg-formula"></div>
      </div>
    </div>
    <div class="hg-write-pad" data-page="2" hidden>
      ${canvas('pad',560,560,t('Write a digit here','在这里写一个数字'))}
      <div class="hg-pad-help">
        <b>${t('Write a digit','写一个数字')}</b>
        <p>${t('Your strokes stay here. Fit the ink to 20 pixels, center its mass and read the 28 × 28 result.','笔迹只在本机处理。先将笔迹缩放到 20 像素内，再对齐重心，识别得到的 28 × 28 图像。')}</p>
        <div>${b('undo',t('Undo','撤销'))}${b('clear',t('Clear','清空'))}${b('apply',t('Read digit','开始识别'))}</div>
        <div>${b('open',t('Open local image','选本机图片'))}<small>PNG / JPEG · ≤ 5 MB</small></div>
        <input type="file" hidden class="hg-file" accept="image/png,image/jpeg">
        <span role="alert" class="hg-fault"></span>
      </div>
    </div>
  </div>`;
}
