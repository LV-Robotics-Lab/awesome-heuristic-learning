export function top(t,trial){
  return `<span class="bh-title">Metal + PiPER</span>
    <select class="bh-revision" disabled aria-label="${t('Policy version','策略版本')}">
      <option value="r13">r13 · ${t('Sim','仿真')}</option>
      <option value="r12">r12 · ${t('Sim','仿真')}</option>
      <option value="v1">v1 · ${t('Sim','仿真')}</option>
      <option value="trial">r12 · ${t('Trial 14 log','实机记录 14')}</option>
    </select>${trial?'':'<select class="bh-index" disabled aria-label="'+t('Simulation layout','仿真开局')+'"></select>'}`;
}
export function layout(t,trial){
  return `<div class="bh-stage">
    <div class="bh-switch">
      <div class="bh-tabs">
      ${[['view',trial?t('Photos','照片'):'3D'],['sensors',t('Values','数值')],['calls',t('Calls','调用')],
        ['diff',trial?t('Match','核验'):t('Versions','版本')]].map(([k,title])=>'<button data-tab="'+k+'">'+title+'</button>').join('')}
      </div>
      <button class="bh-line" aria-pressed="false" title="${t('Play each checkpoint','逐项播放停点')}">${t('Lines','逐项')}</button>
      ${trial?'':'<button class="bh-one" disabled title="'+t('One physics step at a paused sample','在抽样步暂停后运行一个物理步')+'">2 ms</button>'}
      <select class="bh-jump" disabled aria-label="${t('Run to event','运行至事件')}"></select>
    </div>
    <div class="bh-main">
      <div class="bh-live">
      <div class="bh-shot">
        ${trial?'':'<canvas class="bh-world" aria-label="'+t('Drag to orbit both arms','拖动旋转查看双臂')+'"></canvas>'}
        <canvas class="bh-photo" hidden></canvas>
        <div class="bh-placeholder" hidden></div>
        <div class="bh-titlebar"><b class="bh-phase"></b><span class="bh-time"></span></div>
        <div class="bh-banner" hidden><b></b><span></span></div>
        <div class="bh-controls">
          ${trial?'':'<select class="bh-view" aria-label="'+t('Observer camera','观察相机')+'">'+
            [['auto',t('Auto view','自动视角')],['wide',t('Two arms','双臂')],['latch',t('Latch','锁扣')],['side',t('Side','侧视')]]
             .map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>'+
             '<button class="bh-dots" aria-pressed="false">'+t('Contacts','接触点')+'</button>'}
          <button class="bh-back" hidden>${trial?t('Latest','最新照片'):'3D'} ↩</button>
          <span class="bh-tag"></span>
        </div>
      </div>
      <div class="bh-cameras">
      ${['overview','metal_wrist','piper_wrist'].map(k=>'<button data-camera="'+k+'" disabled><canvas></canvas><span></span></button>').join('')}
      </div>
      </div>
      <div class="bh-scroll" hidden></div>
    </div>
    <div class="bh-bottom">
      <div><strong class="bh-command"></strong><small class="bh-feedback"></small></div>
      <div class="bh-gauge"><span></span><b></b><div><i></i></div></div>
      <button class="bh-next"></button>
    </div>
  </div>`;
}
