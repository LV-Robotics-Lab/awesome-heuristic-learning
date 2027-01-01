export const upstream='https://github.com/KleinYuan/micorduck-hl/';
export const pin='8f5670ec397167060370f7ee9e97111a4f7ff876';
export const source=upstream+'blob/'+pin+'/';
export const route='microduck-kaiwen';
export const baseline={surface:'edge',name:'live16',stage:'before',seed:431504,initial:false,original:false};
export const development=[null,9281,9282,9283,9284,9285,9286,9287,9288];
export const fresh=Array.from({length:12},(_,k)=>431501+k);
export const keys=['kwFloor','kwPose','kwFit','kwSeed','kwPair','kwReset'];
export const label=c=>[c.original?'historical':'reviewed',c.stage,c.surface,c.name,c.seed||0].join('/');
export const key=c=>label(c)+(c.initial?'/initial':'/sine');
export const fmt=(x,n=2)=>Number.isFinite(x)?Number(x).toFixed(n):'—';
export const pass=x=>x.stop==='complete'&&x.distance_cm>2;
export const arm=(a,t)=>({scalar:t('Hip sine','髋部正弦'),no_drive:t('No sine','去正弦'),start:t('Initial','初始参数')})[a];
export function read(){
  const p=new URL(location.href).searchParams;
  const c={...baseline};
  for(const [name,k,values] of [
    ['surface','kwFloor',['edge','mat','wood']],['name','kwPose',['live15','live16','live22']],
    ['stage','kwFit',['before','after']]
  ])if(values.includes(p.get(k)))c[name]=p.get(k);
  c.original=p.get('kwReset')==='old';
  c.initial=p.get('kwPair')==='initial';
  if(c.initial)c.seed=null;
  const s=p.get('kwSeed');
  if(s==='fixed')c.seed=null;
  else if(s&&[...development,...(c.initial?[]:fresh)].includes(Number(s)))c.seed=Number(s);
  return c;
}
export function write(c){
  const url=new URL(location.href);
  for(const k of keys)url.searchParams.delete(k);
  for(const [k,v] of [['kwFloor',c.surface!==baseline.surface&&c.surface],
    ['kwPose',c.name!==baseline.name&&c.name],['kwFit',c.stage!=='before'&&c.stage],
    ['kwSeed',c.seed!==baseline.seed&&(c.seed||'fixed')],['kwPair',c.initial&&'initial'],['kwReset',c.original&&'old']])
    if(v)url.searchParams.set(k,v);
  history.replaceState(history.state,'',url);
}

export function choices(t){
  const presets=[
    [t('Edge · brake','垫边 · 刹车'),{}],
    [t('Edge · refit','垫边 · 重标定'),{stage:'after'}],
    [t('Edge · drift','垫边 · 误差放大'),{stage:'after',name:'live22'}],
    [t('Edge · tuning','垫边 · 调参'),{name:'live15',stage:'after',initial:true,seed:null}],
    [t('Wood · compare','木板 · 对照'),{name:'live15',surface:'wood',seed:431501}],
    [t('Mat · compare','瑜伽垫 · 对照'),{name:'live15',surface:'mat',seed:431501}],
    [t('Old floor reset','旧版初始化'),{original:true}]
  ].map(([title,params])=>[title,{...baseline,...params}]);
  const floors={edge:t('Mat edge','垫边'),wood:t('Wood','木地板'),mat:t('Yoga mat','瑜伽垫')};
  const fits={before:t('Prior fit','原标定'),after:t('Refit','重标定')};
  const cameras={three:t('Orbit','环绕'),side:t('Side','侧面'),feet:t('Feet','双脚'),front:t('Front','正面'),top:t('Above','俯视')};
  return {presets,floors,fits,cameras};
}

export function options(obj){
  return Object.entries(obj).map(([k,name])=>`<option value="${k}">${name}</option>`).join('');
}
export function layout(t,svg,{presets,floors,fits,cameras}){
  const tabs={trace:t('Live trace','逐行'),guide:t('Explain','讲解'),raw:t('Original','原程序'),
    score:t('Score','判分'),records:t('Hardware','实机记录')};
  const field=(name,title,items)=>`<label><span>${title}</span><select name="${name}">${options(items)}</select></label>`;
  const headers=[0,1].map((i)=>`<button class="kd-lane" data-lane="${i}">
    <strong>${'AB'[i]}</strong><span></span><b>—</b><small>—</small></button>`).join('');
  const info=[0,1].map(i=>`<button class="kd-data" data-info="${i}"><span></span><b></b><output></output></button>`).join('');
  return `<div class="bench kwduck">
    <section class="stage">
      <div class="stage-head">
        <strong class="kw-title">MicroDuck</strong>
        <select class="kd-preset" aria-label="${t('Comparison','对照')}">${options(presets.map(p=>p[0]))}<option value="custom">${t('Custom pair','自定对照')}</option></select>
        <button class="kd-config" aria-expanded="false">${t('Setup','条件')} <span>☷</span></button>
      </div>
      <div class="kd-field">
        <div class="kd-head">${headers}</div>
        <div class="kd-scene">
          <canvas class="kd-canvas" aria-label="${t('Two MuJoCo walks. Drag to orbit both cameras, scroll to zoom.','两次 MuJoCo 步行。拖动同步旋转两台相机，滚轮缩放。')}"></canvas>
          <div class="kd-tags"><span></span><span></span></div>
          <div class="kd-legend"><i></i>${t('left','左脚')} <i></i>${t('right · contacts','右脚 · 接触点')}</div>
          <button class="kd-home" title="${t('Restore camera','恢复视角')}" aria-label="${t('Restore camera','恢复视角')}">⌖</button>
        </div>
        <div class="kd-stats">${info}</div>
        <div class="kd-line"><output></output><button class="kd-brake">${t('To brake','到刹车')} ↦</button></div>
        <div class="kd-wait" role="status"><b>MicroDuck · MuJoCo 4.1.0</b><span>${t('Checking sources…','核验源码和模型…')}</span><button hidden>${t('Retry','重试')}</button></div>
        <form class="kd-form" hidden>
          <div class="kd-form-title"><strong>${t('Same starting conditions','两边使用同样的开局')}</strong><button class="kd-cancel" type="button">${t('Cancel','取消')} ×</button></div>
          <div>
          ${field('pair',t('Controller pair','控制器'),{sine:t('Hip sine / No sine','正弦 / 去正弦'),initial:t('Initial / Tuned','初始 / 调参后')})}
          ${field('floor',t('Surface','地面'),floors)}
          ${field('pose',t('Upright start','站姿'),{live15:'15',live16:'16',live22:'22'})}
          ${field('fit',t('Physics','物理参数'),fits)}
          ${field('noise',t('Noise seed','噪声种子'),{})}
          ${field('resetMode',t('Floor reset','地面初始化'),{reviewed:t('Corrected','修正版'),old:t('Historical','旧版')})}</div>
          <p></p><button class="kd-apply" type="submit">${t('Compute this pair','计算这组对照')} →</button>
        </form>
      </div>
      <div class="measure">
        <select class="kd-camera" aria-label="${t('Camera','视角')}">${options(cameras)}</select>
        <output class="kd-clock">—</output>
        <input class="kd-seek" type="range" min="0" max="114" value="0" aria-label="${t('Recompute through command tick','重算至指定控制拍')}">
        <button class="kd-end">${t('Run to end','运行到结束')} ↦</button>
      </div>
    </section>
    <section class="editor">
      <div class="editor-head">
        <strong class="kd-focus">A</strong>
        <div class="version">${Object.entries(tabs).map(([k,name])=>`<button data-version="${k}">${name}</button>`).join('')}</div>
      </div>
      <div class="kd-panels">
        <div data-panel="trace">
          <div class="kd-stack"></div>
          <div class="kd-source"></div>
          <div class="kd-probe"><div></div><pre></pre></div>
        </div>
        <div data-panel="guide" hidden></div>
        <div data-panel="score" hidden></div>
        <div data-panel="records" hidden></div>
        <div data-panel="raw" hidden>
          <div><select aria-label="${t('Source file','源文件')}"></select><a target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
          <small></small><pre></pre>
        </div>
      </div>
      <div class="watch"><span>walk.py</span><output>2,054 B</output><button class="kd-joint">${t('Joints','关节')} ↗</button></div>
    </section>
    <div class="tools">
      <button class="toggle"></button>
      <button class="step" title="${t('Execute one trace event','执行下一处真实调用或计算')}">${svg('step')}${t('Line','单步')}</button>
      <button class="kd-tick" title="${t('Compute the next command','计算下一次指令')}">${t('Tick','一拍')}</button>
      <button class="reset">${svg('reset')}<span>${t('Reset','重置')}</span></button>
      <label class="speed"><select aria-label="${t('Pace','演示速度')}">${options({auto:t('Guide','导览'),trace:t('Line','逐行'),beat:t('Calls','关键调用'),slow:'0.25×',real:'1×'})}</select>${svg('down')}</label>
      <span class="runstate"></span>
      <button class="enlarge" aria-label="${t('Expand view','放大视图')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note kd-note">
    <div class="lab-caption">
      <span class="blurb">${t('MuJoCo simulation · At tick 64, measure travel. Then test whether the robot stays upright for 50 more ticks. Choose A or B to follow its code.',
        'MuJoCo 仿真 · 第 64 拍量前进距离，再看制动 50 拍能否站稳。点 A 或 B 查看对应程序。')}</span>
      <small>${t('Robot model','机器人模型')} © <a target="_blank" rel="noopener noreferrer" href="https://github.com/pollen-robotics/microduck_rl">Pollen Robotics</a> ·
        ${t('Scene adaptation','场景改编')} <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>
      </small>
    </div>
    <span class="references">
      <button class="notes">${t('Project details','项目详情')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream original-link" href="${upstream}tree/${pin}" target="_blank" rel="noopener noreferrer">${t('Source','源码')} ↗</a>
    </span>
  </div>`;
}
