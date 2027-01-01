import {upstream,names} from './source.js';

export const id='patch-antenna';
export const put=(node,text)=>{if(node.textContent!==String(text))node.textContent=text};
const link=(key,name)=>`<a target="_blank" rel="noopener noreferrer" href="${upstream+key}">${name} ↗</a>`;

export function layout(t){
  const board=t('Test board','测试板'),choose=t('Choose a model','选择模型');
  return {id,style:new URL('style.css',import.meta.url),link:upstream+'ANTENNA.md',
    top:`<strong class="ant-title">5 GHz</strong>
      <select class="ant-board" aria-label="${board}" disabled><option>${board}</option></select>
      <div class="ant-model" role="group" aria-label="${choose}">
        <button data-ant-model="9" title="${t('Estimate paths','估算电流路径')}" disabled>H9</button><button data-ant-model="10" title="${t('Solve edges','求解边缘电压')}" disabled>H10</button>
      </div>
      <button class="ant-all">${t('128 boards','128 块板')}</button>`,
    html:`<div class="ant-panel" hidden>
      <div class="ant-stagebar"><select class="ant-phase" aria-label="${t('Computed checkpoint','计算节点')}"></select>
        <output class="ant-sub"></output>
        <button class="ant-home" title="${t('Center view','视角归位')}" aria-label="${t('Center view','视角归位')}"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="10" cy="10" r="6"/><path d="M10 0v7m10 3h-7M10 20v-7M0 10h7"/></svg></button>
      </div>
      <div class="ant-canvas">
        <canvas class="ant-world" tabindex="0" aria-label="${t('Rotate with the pointer. Arrow keys move the angular probe.','拖动旋转，方向键移动角度探针。')}"></canvas>
        <span class="ant-axis" hidden>+x</span><span class="ant-axis" hidden>+y</span><span class="ant-axis" hidden>+z</span>
        <figure class="ant-inset" hidden><canvas width="144" height="144"></canvas><figcaption></figcaption></figure>
        <span class="ant-tag" hidden></span>
        <button class="ant-layers" aria-pressed="false"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" width="16" height="16"><path d="m2 6 8-4 8 4-8 4-8-4Zm0 4 8 4 8-4M2 14l8 4 8-4"/></svg>${t('Layers','分层')}</button>
        <button class="ant-focus" hidden></button>
      </div>
      <div class="ant-readout">
        <div class="ant-key"><span class="ant-legend"></span>
          <select class="ant-mode" hidden aria-label="${t('Pattern display','方向图显示方式')}">
            <option value="both">${t('Overlay','叠加对照')}</option><option value="pred">${t('Prediction','仅预测')}</option>
            <option value="ref">${t('FDTD','参考仿真')}</option><option value="error">${t('Error','方向偏差')}</option>
          </select>
        </div>
        <div class="ant-inspect">
          <button class="ant-probe" hidden></button><output class="ant-samples"></output>
        </div>
      </div>
      <div class="ant-metrics">
        <div><span>${t('Power RMSE','功率 RMSE')}</span><output></output></div>
        <div><span>${t('Field error','复场误差')}</span><output></output></div>
        <div><span>${t('Phase MAE','相位误差')}</span><output></output></div>
        <button class="ant-compare" disabled><span></span><output></output></button>
      </div>
    </div>
    <div class="ant-gate">
      <h3>${t('Where does this antenna radiate?','这块天线把能量辐射到哪里？')}</h3>
      <p>${t('Start with a flat piece of metal. Follow the current paths in H9 or the edge voltages in H10, then compare their 3D predictions with a simulated reference.',
        '从一片平面金属开始，观察 H9 的电流路径或 H10 的边缘电压，再把两版的立体辐射方向图与仿真参考值对照。')}</p>
      <div class="ant-start"><button class="ant-load">${t('Run both models','运行两版')}</button>
        <button class="ant-local">${t('Use local files','选本地文件')}</button>
        <input hidden class="ant-files" type="file" multiple></div>
      <output role="status">${t('The first run loads about 30 MB, including Python and SciPy. The verified programs run in a dedicated browser worker. Local files stay on this device.',
        '首次约需加载 30 MB，包含 Python 和 SciPy。经校验的程序在独立浏览器线程中运行。本地文件只在此设备使用。')}</output>
      <details><summary>${t('Four required files','需要的四个文件')}</summary>
      <p>${t('Fetch the pinned files from GitHub or jsDelivr, or select these four originals together. Size and SHA-256 must match.',
        '可从 GitHub 或 jsDelivr 加载指定版本，或同时选择以下四份原件。长度及 SHA-256 必须一致。')}</p>
      <div class="ant-files-list">${names.map(n=>link(n,n.split('/').at(-1))).join(' ')}</div></details>
    </div>
    <dialog class="ant-report">
      <div class="ant-report-head"><strong>${t('Paired test · 128 boards','同板比较 · 128 块')}</strong>
        <button class="ant-close" aria-label="${t('Close','关闭')}">×</button></div>
      <div class="ant-report-body">
        <p class="ant-report-note"></p>
        <div class="ant-report-stats"></div>
        <div class="ant-report-controls"><button class="ant-sweep"></button>
          <select aria-label="${t('Order','排序')}" class="ant-sort"><option value="0">${t('Board order','按测试板顺序')}</option>
            <option value="1">${t('Largest H10 error','H10 误差从大到小')}</option>
            <option value="2">${t('Largest reduction','降幅从大到小')}</option></select>
          <a href="https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/patch-antenna/results.csv" target="_blank" rel="noreferrer">CSV ↗</a></div>
        <div class="ant-table">
          <div><strong>${board}</strong><strong>H9</strong><strong>H10</strong><strong>H9 − H10</strong></div>
        </div>
        <p class="ant-method">${t('Mean power RMSE weights every board equally. The angular average on each board uses sin θ. The two sets contain different masks from the same 16 families. These are comparisons to a one-cell-thick substrate simulation.',
          '每块板的功率 RMSE 权重相同，单板的角度误差按 sin θ 加权。两组板形不同，均来自相同的 16 类。参考仿真在基板厚度方向只有一个网格。')}</p>
      </div>
    </dialog>`
  };
}
