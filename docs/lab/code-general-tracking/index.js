import {view} from '../program-view/view.js?v=line2';
import {stage} from '../boneseed/scene.js';
import {jointName} from '../boneseed/guide.js';
import {link} from './source.js';
import {guide} from './guide.js';

const id='code-general-tracking';
const mm=v=>(1000*v).toFixed(2)+' mm';
const deg=r=>(180*r/Math.PI).toFixed(2)+'°';
const cost=n=>n==null?'—':n.toPrecision(6);
const phase=i=>i<50?0:i>=350?3:1+Math.floor(((i-50)%100)/50);

export function mount(c){
  const {tr:t,svg}=c;
  const {lines,sourceLine,statement,value}=guide(t);
  const search=new URLSearchParams(location.search),start=Number(search.get('cgtFrame'));
  const sideNote=t('Extra test. At 2.50 s we add 0.15 m/s to the lateral velocity of the pelvis. The program has to infer the effect from its sensors.',
    '附加测试。在 2.50 秒将骨盆侧向速度增加 0.15 米/秒。控制器需要从传感器反馈中推断影响。');
  const top=`<strong class="cgt-title">G1</strong>
    <select class="cgt-test" aria-label="${t('Simulation','仿真条件')}" disabled>
      <option value="example">${t('Squats · +2 kg','深蹲 · 负重 2 kg')}</option>
      <option value="side">${t('Add a side push','额外侧推')}</option>
    </select>
    <output class="cgt-time"></output>`;
  const html=`<div class="cgt-space">
    <canvas aria-label="${t('Reference and simulated G1','参考动作和仿真动作')}"></canvas>
    <div class="cgt-legend"><span>${t('Reference','参考')}</span><span>${t('Tracking','实际')}</span></div>
    <div class="cgt-camera">
      <select class="cgt-layout" aria-label="${t('Camera layout','画面布局')}">
        <option value="pair">${t('Side by side','并排')}</option>
        <option value="overlay">${t('Overlay','叠加')}</option>
        <option value="only">${t('Robot only','只看仿真')}</option>
      </select>
      <button type="button" aria-label="${t('Reset camera','视角复位')}">${svg('target')}</button>
    </div>
    <output class="cgt-phase"></output>
    <output class="cgt-shift"></output>
  </div>
  <div class="cgt-info">
    <div class="cgt-head"><select class="cgt-joint" disabled aria-label="${t('Inspect a joint','选择关节')}"></select>
      <span>${t('Pelvis error','骨盆偏差')} <output class="cgt-error">—</output></span></div>
    <div class="cgt-values">${[t('Reference','参考角'),t('Actual','实际角'),t('Motor target','电机目标')].map(s=>
      '<span>'+s+'<output>—</output></span>').join('')}</div>
    <div class="cgt-plan"><span>${t('Plan cost','计划代价')}</span><output>—</output><i>→</i><output>—</output>
      <strong></strong></div>
  </div>
  <div class="cgt-actions">
    <button type="button" disabled>${t('Squat','下蹲')}</button>
    <button type="button" disabled>${t('Compare plans','比较方案')}</button>
    <button type="button" disabled>${t('Stand','起身')}</button>
    <label><input type="checkbox">${t('By line','逐行')}</label>
  </div>`;
  view(c,{id,link,top,html,showInitial:true,followFiles:true,cycles:true,
    cyclesPerFrame:1,delay:2,chunk:104,seekChunk:78,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading the original Python, C and G1 body parameters…','正在载入原始 Python、C 和 G1 身体参数…'),
    note:search.get('cgtTest')==='side'?sideNote:t('G1 follows three squats while carrying an extra 2 kg. Try Compare plans to see what changes before the next 20 ms step.',
      'G1 躯干多背了 2 千克，跟随参考动作做三次深蹲。点「比较方案」查看下一个 20 毫秒控制步之前，计划发生了什么变化。'),
    traceNote:t('Each cycle shows calls into the original Python modules and their C entry points. Repeated paths are counted between stops. The robot moves only at world.step.',
      '每轮列出原始 Python 模块调用和 C 函数入口。相邻停点之间重复的路径合并计数。机器人在 world.step 时运动。'),
    bind(api){
      const {$,all,signal}=api;
      const test=$('.cgt-test'),joint=$('.cgt-joint'),layout=$('.cgt-layout'),slow=$('.cgt-actions input');
      const space=$('.cgt-space'),buttons=all('.cgt-actions button');
      const labels=all('.cgt-values output'),scores=all('.cgt-plan output');
      let files,visual,initial,at,chosen=3;
      const phases=[t('Standing','站立'),t('Lowering','下蹲'),t('Rising','起身'),t('Holding','保持')];
      const status={
        compile:t('Compiling the original G1 dynamics in this browser…','正在本机编译原版 G1 动力学…'),
        ld:t('Linking the physics model…','正在链接动力学模型…'),
        done:t('Starting Python, NumPy and SciPy…','正在启动 Python、NumPy 和 SciPy…'),
        python:t('Preparing the 8-second motion…','正在生成 8 秒参考动作…')
      };
      function params(k,v){
        const url=new URL(location.href);
        if(v!=null)url.searchParams.set(k,String(v));else url.searchParams.delete(k);
        history.replaceState(history.state,'',url);
      }
      function paint(e){
        if(!visual)return;
        at=e;
        const f=e?.frame||initial,u=e?.command||f.u,i=f.i;
        space.dataset.layout=layout.value;
        visual.update(f,chosen,true,layout.value);
        $('.cgt-time').textContent=(i/50).toFixed(2)+' s';
        $('.cgt-phase').textContent=e?.last?t('Peak error ','最大偏差 ')+mm(f.peak):phases[phase(i)];
        $('.cgt-shift').textContent=test.value==='side'?(i<125?t('Side push at 2.50 s','2.50 秒侧推'):
          (i===125&&e?.kick||i>125&&i<150)?t('Side push +0.15 m/s','侧推 +0.15 m/s'):''):'';
        const error=f.q.slice(0,3).map((x,j)=>Math.abs(x-f.ref[j]));
        const number=$('.cgt-error');
        number.textContent=mm(Math.max(...error));
        number.title=['x','y','z'].map((axis,j)=>axis+' '+mm(error[j])).join(' · ');
        labels[0].textContent=deg(f.ref[chosen+7]);
        labels[1].textContent=deg(f.q[chosen+7]);
        labels[2].textContent=deg(u[chosen]);
        scores[0].textContent=cost(e?.prevCost);scores[1].textContent=cost(e?.newCost);
        const gain=$('.cgt-plan strong');
        gain.textContent=e?.gain!=null?(100*e.gain).toFixed(0)+'% '+t('update','修正'):
          e?.newCost!=null?t('Compare','比较'):e?.prevCost!=null?t('Preview','预测'):e?.pos>=11?t('Rollout','试算'):t('Estimating','状态估计');
        gain.dataset.short=String(e?.gain===.3);
        space.dataset.frame=i;
        space.dataset.stop=e?.pos||0;
      }
      layout.onchange=()=>paint(at);
      $('.cgt-camera button').onclick=()=>visual?.home();
      joint.onchange=()=>{chosen=Number(joint.value);params('cgtJoint',chosen);paint(at)};
      test.onchange=()=>{
        params('cgtTest',test.value==='side'?'side':null);params('cgtFrame',null);
        const kick=test.value==='side';
        api.note(kick?sideNote:
          t('The original example runs three squats with 2 kg of additional torso mass.','原版示例在躯干增加 2 千克负重，连续做三次深蹲。'));
        api.start({kick});
      };
      buttons[0].onclick=()=>api.seekTo(e=>e.cycleEnd&&e.cycle===100);
      buttons[1].onclick=()=>{
        // Stop on a true short update, preferably in the moving part of a squat.
        api.seekTo(e=>e.cycle>=52&&e.pos===16&&e.gain<1);
      };
      buttons[2].onclick=()=>api.seekTo(e=>e.cycleEnd&&e.cycle===150);
      return {
        files:info=>files=info.files,
        ready(info){
          initial=info.initial;
          visual=stage($('.cgt-space canvas'),info,signal);
          info.joints.forEach((_,i)=>joint.add(new Option(jointName(i,info.scene,t),i)));
          const j=Number(search.get('cgtJoint'));
          if(search.has('cgtJoint')&&Number.isInteger(j)&&j>=0&&j<29)chosen=j;
          joint.value=String(chosen);
          test.value=search.get('cgtTest')==='side'?'side':'example';
          [...buttons,joint,test].forEach(b=>b.disabled=false);
          return {kick:test.value==='side'};
        },
        landmark:()=>Number.isInteger(start)&&start>0&&start<=400?e=>e.cycleEnd&&e.cycle===start:null,
        report(v){if(status[v])$('.rv-wait').textContent=status[v]},
        byLine:()=>slow.checked,delay:()=>slow.checked?215:2,
        program(){return {file:'example.py',size:'50 Hz',lines}},
        sourceLine,statement:(pos,path)=>statement(pos,files[path].text),value,paint
      };
    }});
}
