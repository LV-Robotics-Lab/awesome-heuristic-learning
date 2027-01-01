import {upstream} from './source.js';
import {meta} from './manifest.js';
export const id='g1-cem-walk';
export const format=(x,n=2)=>Number.isFinite(x)?x.toFixed(n):'–';
export const put=(el,v)=>{if(el.textContent!==String(v))el.textContent=v};
export const laneName=(t,i)=>i?t('Contact gait','触地反馈'):t('Baseline','基线');
export const foot=(t,i)=>i?t('Right','右脚'):t('Left','左脚');
export const copy=t=>t('Both start together. Compare a forward gait with one that uses foot loads to retime its stride.',
  '两台 G1 从同一状态出发。对照前行基线和用脚底受力调整节奏的控制器。');

export function layout(t){
  const start=t('Starting state','初始状态');
  return {id:'cem',style:new URL('./style.css',import.meta.url),link:upstream,
    top:`<span class="cem-title">Unitree G1</span>
      <select class="cem-case" aria-label="${start}">${[0,1,2,3].map(i=>`<option value="${i}">${i?t('Held out ','留出 ')+i:t('Nominal','标准初态')}</option>`).join('')}</select>
      <button class="cem-info" title="${start}">${t('Start pose','初始姿态')}</button>
      <output class="cem-clock">0.000 s</output>`,
    html:`<section class="cem-stage">
      <div class="cem-world">
        <div class="cem-lanes">${[0,1].map(i=>`<button class="cem-lane" data-cem="${i}" title="${t('Trace this robot','查看这台机器人的执行过程')}">
            <span>${laneName(t,i)}</span><output></output>
          </button>`).join('')}</div>
        <div class="cem-dials">${[0,1].map(()=>`<div><b></b><span></span></div>`).join('')}</div>
      </div>
      <div class="cem-strip">
        <div class="cem-soles">${[0,1].map(i=>`<div><span>${foot(t,i)}</span><i><em></em></i><output>– N</output></div>`).join('')}</div>
        <div class="cem-actions">
          <select class="cem-view" aria-label="${t('Camera','相机')}"><option value="both">${t('Follow','跟随')}</option>
            <option value="feet">${t('Feet','足部')}</option><option value="track">${t('Lane','全景')}</option></select>
          <button class="cem-home" title="${t('Reset camera','重置相机')}" aria-label="${t('Reset camera','重置相机')}">◎</button>
          <button class="cem-find">${t('Next landing','下次落脚')} ↦</button>
          <button class="cem-score">${t('Score','计分')}</button>
        </div>
      </div>
      <section class="cem-pop" hidden></section>
      <div class="cem-gate">
        <div class="cem-kicker">G1 · 29 DoF · 500 Hz</div>
        <strong>${t('When does a step count?','走出多远，才算迈了一步？')}</strong>
        <p>${t('Run two controllers from the same pose. Inspect the first time a foot lifts, advances and holds its landing.','从同一姿态运行两版控制器。检查脚何时抬起、迈出并稳定着地。')}</p>
        <div><button class="cem-load">${t('Run both','运行对照')}</button>
          <button class="cem-local">${t('Use local files','选择本地文件')}</button>
          <input class="cem-files" type="file" accept=".py,.json" multiple hidden></div>
        <small>${t('Seven original files from GitHub or jsDelivr, verified locally. Python, SciPy and MuJoCo load on demand.','按需加载 Python、SciPy 和 MuJoCo。七个原始文件从 GitHub 或 jsDelivr 获取并在本地校验。')}
        <a href="${upstream}" target="_blank" rel="noopener noreferrer">cef4822 ↗</a></small>
        <details><summary>${t('Which files?','需要哪些文件？')}</summary>
        <p>${t('Select all seven files together. Nothing is uploaded.','一次选择以下全部七个文件。文件不会上传。')}</p>
        <span>${Object.keys(meta.files).map(n=>`<a href="${upstream.replace('/tree/','/blob/')+n}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`).join(' · ')}</span></details>
        <output role="status"></output>
      </div>
    </section>`};
}

export function explain(t){
  return [
    [t('A metre is only one test','向前一米只是条件之一'),t('The baseline can travel two metres while its feet skim the floor. Choose Feet and select a landing. A foot has to carry weight, unload, lift, advance and bear weight again before it can score.',
      '基线可以向前移动两米，但双脚贴地挪动。切到足部镜头，检查一次落脚。脚要先承重，再离地、抬高、迈出并重新稳定承重。')],
    [t('What the sensors measure','控制器读了什么'),t('Both controllers read simulated orientation, velocity and joint state. The contact gait also uses lateral position, angular rates and normal forces summed over the sole contacts. The rings light at 15 N. They show the loads read on this control tick.',
      '两版都读取仿真中的姿态、速度和关节状态。触地反馈版还使用横向位置、角速度和各脚底接触点的法向合力。光圈在 15 N 时亮起，表示这一拍读到的载荷。')],
    [t('Which foot sets the pace?','哪只脚决定节奏？'),t('When the swinging leg rises, the opposite foot needs to support the body. Low load there slows the phase. If the swinging foot touches down early on descent, its load speeds the phase up. A proportional–derivative controller turns the 29 joint targets into bounded motor torques.',
      '摆动脚抬起时，对侧脚要承重。如果对侧支撑不足，步态相位放慢。摆动脚下降时若提前着地，受力会让相位加快。比例微分控制把 29 个关节目标转成限幅后的力矩。')],
    [t('What the search found','搜索做了什么'),t('The author adapted Lixin Xu’s forward gait, revised its feedback and used the cross-entropy method to tune 18 constants. Open Original → artifacts/selected.json to inspect them. The browser runs the frozen selection. It does not repeat the search.',
      '作者移植 Lixin Xu 前行步态的一部分，调整反馈方式，再用交叉熵方法搜索 18 个常数。点原始代码中的 artifacts/selected.json 查看。浏览器运行冻结版本，不重新搜索。')],
    [t('Four starts, two roles','四个起点的区别'),t('The nominal start was used during search. Three held-out poses and velocities come from seed 294731. Both robots use identical initial states in each pair. Check Start pose for exact values. These are ten-second simulation tests on level ground.',
      '标准初态也用于搜索。另三组留出姿态和速度来自种子 294731。每次对照两台机器人的初始状态一致，点初始姿态看具体数值。每次仅测试平地仿真中的十秒。')],
    [t('How to read the trace','如何阅读执行过程'),t('At speed the panel follows selected executed lines from the displayed 2 ms update. Pause and choose a line or Calls to inspect each visit in the original Python functions. Step line follows every recorded line. The pose changes when mj_step returns. Contact readings use the preceding solver pass, exactly as the Python loop reads them.',
      '播放时显示当前 2 毫秒内实际执行的关键语句。暂停后选择一行或调用树，检查原始 Python 函数的每次执行。逐行可查看全部已记录语句。mj_step 返回时画面更新。接触读数来自上一次求解，与原始 Python 读取顺序一致。')]
  ];
}
