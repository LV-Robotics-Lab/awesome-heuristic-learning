import {project,seeds} from './source.js';
import {boxOptions} from '../box/program.js';
import {golfOptions} from '../../classic-golf/menu.js';

const button=(name,title,icon,label,svg)=>'<button type="button" class="'+name+
  '" aria-label="'+title+'" title="'+title+'">'+(icon?svg(icon):'')+
  (label?'<span>'+label+'</span>':'')+'</button>';

export function view(panel,t,svg){
  for(const [id,file] of [['cg-styles','../../classic-golf/style.css'],['luo-style','style.css']]){
    if(document.getElementById(id))continue;
    const style=document.createElement('link');
    style.rel='stylesheet';style.id=id;style.href=new URL(file,import.meta.url);
    document.head.append(style);
  }
  const btn=(cls,name,icon='',label=name)=>button(cls,name,icon,label,svg);
  const actions=[t('Coast','滑行'),t('Left jet','左推'),t('Main','主推'),t('Right jet','右推')];
  const stats=[t('Height','高度'),t('Drift','水平速度'),t('Vertical','垂直速度'),t('Tilt','倾角')];
  panel.innerHTML=`<div class="bench cg luo cg-starting" aria-busy="true">
    <section class="stage" aria-label="Luoject · NumPy">
      <div class="stage-head">
        <select class="cg-task" aria-label="${t('Environment','环境')}"></select>
        <select class="cg-policy" aria-label="${t('Controller','控制器')}"></select>
        <label class="seed"><span>${t('Seed','种子')}</span>
          <select class="cg-seed" aria-label="${t('Trial seed','实验种子')}"></select>${svg('down')}</label>
        ${btn('cg-next',t('Next trial','下一局'),'right','')}
      </div>
      <div class="luo-stage">
        <div class="cg-world">
          <canvas aria-label="${t('Lander and target pad','着陆器与目标平台')}"></canvas>
          <div class="luo-switch" role="group" aria-label="${t('Parameters','参数')}">
            <button data-play="best">${t('Released','发布版')}</button>
            <button data-play="initial">${t('Initial','初始版')}</button>
          </div>
          <output class="luo-clock"></output>
          <output class="luo-verdict" hidden></output>
          <div class="cg-wait" role="status"><strong></strong><p></p><button hidden>${t('Retry','重试')}</button></div>
        </div>
        <div class="luo-data">
          <div class="luo-stats">${stats.map(name=>'<div><span>'+name+'</span><b>—</b></div>').join('')}</div>
          <div class="luo-bids" aria-label="${t('Scores before argmax','选动作前的分数')}">
            ${actions.map(name=>'<div><span>'+name+'</span><b>—</b><i></i></div>').join('')}
          </div>
        </div>
      </div>
      <div class="measure"><span>${t('Return','累计回报')} <b class="luo-score"></b></span>
        <span class="luo-choice"></span></div>
    </section>
    <section class="editor" aria-label="Python">
      <div class="editor-head">${svg('code')}<strong>Python</strong>
        <button type="button" class="program-size" title="${t('Inspect all 18 parameters','检查 18 个参数')}">18 ${t('params','参数')}</button>
        <div class="version" role="group" aria-label="${t('View','视图')}">
          <button data-pane="trace" aria-pressed="true">${t('Live trace','执行轨迹')}</button>
          <button data-pane="explain" aria-pressed="false">${t('Explain','讲解')}</button>
          <button data-pane="source" aria-pressed="false">${t('Original','原始代码')}</button>
        </div>
      </div>
      <div class="cg-content">
        <div class="cg-trace"><div class="exec-view">
          <div class="exec-bar"><b class="exec-no"></b><code class="exec-path"><bdi dir="ltr"></bdi></code>
            <button class="exec-button" aria-expanded="false">${t('Calls','调用')}</button></div>
          <div class="cg-scroll scrollcode" tabindex="0"><div class="listing"></div></div>
        </div></div>
        <div class="cg-guide" tabindex="0" hidden></div>
        <div class="cg-source" hidden>
          <div><select aria-label="${t('Source file','源文件')}"></select>
            <button class="luo-follow">${t('Follow','跟随')}</button>
            <a target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
          <div class="cg-code" tabindex="0"></div>
        </div>
      </div>
      <div class="cg-reading"><div><button class="cg-line">—</button><output></output></div><p></p></div>
    </section>
    <div class="tools">
      ${btn('toggle',t('Run','运行'),'play')}
      ${btn('luo-line',t('Next statement','下一行'),'step',t('Line','逐行'))}
      ${btn('luo-tick',t('Advance one control cycle','推进一个控制周期'),'target',t('Step','单步'))}
      ${btn('luo-end',t('Run to end','跑完'))}
      ${btn('reset',t('Reset','重置'),'reset')}
      <label class="speed"><select aria-label="${t('Speed','速度')}">
        <option value="line">${t('Lines','逐行')}</option>
        <option value=".25" selected>¼×</option><option value=".5">½×</option>
        <option value="1">1×</option><option value="2">2×</option>
      </select>${svg('down')}</label>
      <span class="runstate"></span>
      ${btn('enlarge',t('Expand','放大'),'expand','')}
    </div></div>
    <div class="lab-note">
      <div class="lab-caption">${t('Luoject · NumPy simulator, 20 Hz. Switch between two sets of gains on the same start.',
        'Luoject · NumPy 仿真，20 Hz。保持开局不变，切换参数看两版飞行轨迹。')}</div>
      <span class="references"><button class="upstream check-toggle">${t('Verification','复现核对')}</button>
        <a class="upstream" href="${project}" target="_blank" rel="noopener noreferrer">${t('Source','原始出处')} ↗</a></span>
    </div>`;
  const q=s=>panel.querySelector(s), bench=q('.bench');
  function wait(state){
    const error=state instanceof Error;
    bench.classList.toggle('cg-starting',!!state);
    bench.setAttribute('aria-busy',String(!!state&&!error));
    q('.cg-wait').hidden=!state;
    q('.cg-wait button').hidden=!error;
    q('.cg-wait strong').textContent=error?t('Could not load the original program','原程序未能加载'):
      t('Starting Python…','正在启动 Python…');
    q('.cg-wait p').textContent=error?state.message.slice(-240):
      t('Checking the source, simulator and checkpoint.','正在核对策略、仿真环境与参数文件。');
  }
  wait(true);
  return {q,bench,wait,actions};
}

export function options(q,t,switchClassic,reset){
  const params=new URL(location.href).searchParams;
  const family=q('.cg-task'),selector=q('.cg-policy'),start=q('.cg-seed');
  const toggles=q('.luo-switch');
  let initial=params.get('policy')==='luoject-initial';
  const group=document.createElement('optgroup');
  group.label=t('Classic control','经典控制');
  for(const [id,label] of Object.entries({mountain:'MountainCar',lunar:'LunarLander',walker:'BipedalWalker',
      acro:'Acrobot',cart:'CartPole'}))group.append(new Option(label,id));
  family.append(group,golfOptions(t));family.value='lunar';
  selector.append(new Option('Luoject · NumPy','luoject'));
  const box=document.createElement('optgroup');box.label='Box2D';
  for(const [value,label] of [...boxOptions('lunar',t),['timing',t('Compare','同局对照')]])box.append(new Option(label,value));
  selector.append(box);
  for(const seed of seeds)start.append(new Option(String(seed),String(seed)));
  if(seeds.includes(Number(params.get('start'))))start.value=params.get('start');
  function sync(){
    for(const b of toggles.children)b.setAttribute('aria-pressed',String(initial===(b.dataset.play==='initial')));
    const url=new URL(location.href);
    for(const k of ['gauge','edit','threshold','power','frame','line','golfPy'])url.searchParams.delete(k);
    url.searchParams.set('env','lunar');url.searchParams.set('policy',initial?'luoject-initial':'luoject');
    url.searchParams.set('start',start.value);
    history.replaceState(null,'',url);
  }
  family.onchange=()=>{
    const v=family.value;
    if(v.startsWith('golf-'))return switchClassic(v.slice(5),'golf',v==='golf-inverted'?851027616:300000);
    switchClassic(v,'improved',1000);
  };
  selector.onchange=()=>switchClassic('lunar',selector.value,selector.value==='timing'?72050:1000);
  start.onchange=()=>{sync();reset()};
  q('.cg-next').onclick=()=>{start.selectedIndex=(start.selectedIndex+1)%seeds.length;start.onchange()};
  for(const b of toggles.children)b.onclick=()=>{
    const use=b.dataset.play==='initial';
    if(use!==initial){initial=use;sync();reset()}
  };
  sync();
  return {get seed(){return Number(start.value)},get initial(){return initial}};
}
