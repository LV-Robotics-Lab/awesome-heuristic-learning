import {filmLines,first,spacing,starts} from './film.js?v=paths';

const names=['off','instant'];
const ids=[1,2,3,4,5];
const number=x=>x.toFixed(4).replace('-','−');
const word=(a,x)=>a+' = '+number(x);
export function filmPanel(t){
  return {
    title:'BEACON shkadov-v0', nameTag:t('Falling film','液膜消波'),
    input:t('50 flow readings','50 个流量读数'),
    number:8,stepCount:400,lines:filmLines,
    time:s=>(s.updates*.001).toFixed(2)+' s / 20 s',
    source:'https://github.com/jviquerat/beacon/blob/0a8a2387580f7dc699da0484d9fd42c7f56cfd0e/beacon/shkadov/shkadov.py',
    paper:'https://arxiv.org/html/2607.11565v1#alg8',
    intro:[
      t('Flatten a moving film of liquid','把流动的液膜抚平'),
      t('Ten flow samples upstream of each of five jets, plus stored signals and the previous commands.',
        '五个喷口各读上游十个流量值，还保存了之前的信号和上次指令。'),
      t('Five commands in [−1, 1]. Each changes the flow near one jet for 0.05 s.',
        '五个介于 −1 和 1 之间的指令，每个指令调节一个喷口附近的流量，持续 0.05 秒。'),
      t('A wave takes time to reach a jet. Compare the delayed response above with the same rule acting at once below.',
        '波传到喷口需要时间。把下方对照切到立即响应，就能看出在这个系统里等一等的作用。')],
    cap:t('Waves travel to the right. Aim for a film of constant thickness. Select a jet to see its ten upstream probes and each calculation. Try removing the delay in the lower panel.',
      '波向右传播。目标是让液膜厚度保持一致。选一个喷口，查看它上游的十个测点和每步计算。把下方对照切到立即响应，看看时机有多重要。'),
    guide:[
      t('Start all five jets at zero and clear the signal history. The two films share the same initial wave and inlet noise.',
        '五个喷口指令从零开始，清空信号记录。上下两组的初始波形和入口扰动相同。'),
      t('Each successive jet uses 95% of the previous gain. Jet 1 has the full gain.',
        '从上游到下游，每往后一个喷口就把增益乘 0.95。第一个喷口用完整增益。'),
      t('Choose a command every 0.05 s for 400 steps. The seed fixes the initial wave and the noise at the inlet.',
        '每 0.05 秒发一次指令，共 400 步。种子决定初始波形和入口扰动。'),
      t('Read ten flow rates per jet, ordered from farthest to nearest. The dots mark these probes. Jet 1 uses row 0.',
        '每个喷口上游读十个流量值，按从远到近排列。亮点标出测点，喷口 1 对应第 0 行。'),
      t('Measure how far the mean flow rate is from the reference value 1. The controller sees flow, the score uses thickness.',
        '求这十个流量值的均值与 1 的差。程序读取流量，环境按厚度计分。'),
      t('Compare the closest probe with the farthest. A positive value means the flow rate rises toward the jet.',
        '最近的读数减去最远的读数。正值说明越靠近喷口流量越大。'),
      t('Compare probe 6 with the midpoint of the two end readings. This distinguishes a crest from a trough.',
        '比较第六个读数和两端读数的平均值，区分中间是凸起还是凹下。'),
      t('Measure the flow deviation at the probe closest to the jet.',
        '计算离喷口最近的流量读数与 1 的差。'),
      t('Combine the four measurements with the coefficients printed in Algorithm 8. Each jet gets its own signal.',
        '用算法 8 给出的系数合并四个特征。每个喷口都有独立的信号。'),
      t('Limit the signal to the range [−5, 5] and save it with the current step.',
        '把信号限制在 −5 到 5，按步号存下来。'),
      t('Read the signal from 11 steps ago, or 0.55 s. During startup use the oldest signal. The immediate comparison reads the current one.',
        '取 11 步前的信号，即延迟 0.55 秒。开始时取最早的信号。立即响应组始终取当下的信号。'),
      t('Reverse the signal, apply the jet’s gain and add a small bias. In this solver a positive command reduces local flow.',
        '将信号反向，乘以喷口的增益，再加上偏置。在这个求解器里，正指令会减小局部流量。'),
      t('Discard commands smaller than 0.05 in magnitude. Limit the rest to [−1, 1].',
        '绝对值小于 0.05 的指令清零，其余限制在 −1 到 1。'),
      t('Keep 84% of the previous command and mix in 16% of the new one so the jet changes gradually.',
        '保留上次指令的 84%，加入这次的 16%，让喷口逐渐改变力度。'),
      t('Update thickness and flow 50 times. The simulator penalizes squared thickness errors downstream of the jets. A score closer to zero is better.',
        '更新 50 次厚度与流量。环境按喷口下游的厚度偏差平方扣分。累计得分越接近零越好。')],
    notes:[
      t('Algorithm 8 gives a controller for a thin film flowing down a surface. A jet measures flow upstream and acts later. Removing the wait changes only the signal it reads.',
        '算法 8 研究沿壁面流下的液膜。喷口在上游测量流量，稍后再动作。取消等待时只改变读取信号的时间。'),
      t('The trace uses the coefficients printed in the paper and the oldest signal at startup. The authors’ blog gives more decimal places. The browser integrates the one-dimensional BEACON equations on 1,100 cells. The view magnifies the film thickness near the five jets.',
        '逐行程序按论文印出的系数计算，启动时用最早的信号。作者博客的系数小数位更多。浏览器在 1,100 个网格点上求解 BEACON 一维模型，画面放大显示五个喷口附近的液膜厚度。'),
      t('RMS error measures the current thickness deviation from 1 across 250 downstream cells. Each action subtracts 0.2 times its square from the score. Our four seeds, no-jet runs and immediate controls are independent comparisons.',
        '均方根误差衡量此刻下游 250 个网格点的厚度与 1 相差多少。每步扣去均方根误差平方的 0.2 倍。四个种子、关闭喷口和立即响应都是本站的对照实验。')]
  };
}

function deviation(field){
  let err=0;
  for(let i=first;i<first+5*spacing;i++)err+=(field.h[i]-1)**2;
  return Math.sqrt(err/(5*spacing));
}

export function filmStage(t){
  const chamber=paper=>`<div class="mx-tank">
    <div class="mx-head">
      ${paper?'<strong>'+t('11-step delay','延迟 11 步')+'</strong>':
        `<select class="jet-compare" aria-label="${t('Compare jet timing','喷口时机对照')}">
          <option value="off">${t('Jets off','关闭喷口')}</option>
          <option value="instant">${t('No delay','立即响应')}</option>
        </select>`}
      <div class="mx-error"><span>${t('RMS error','均方根误差')}</span><b>—</b></div>
      <div class="mx-total"><span>${t('Score','得分')}</span><b>—</b></div>
    </div>
    <div class="mx-surface"><canvas role="img" aria-label="${paper?t('Film with delayed feedback','带延迟反馈的液膜'):t('Film under comparison control','对照组液膜')}"></canvas></div>
  </div>`;
  return `<div class="film-picker">
    <select class="jet-seed" aria-label="${t('Inlet seed','入口随机种子')}">
      ${starts.map((_,i)=>'<option value="'+i+'">'+t('Seed ','种子 ')+i+'</option>').join('')}
    </select>
    <div role="group" aria-label="${t('Inspect jet','查看喷口')}">
      <span>${t('Jet','喷口')}</span>
      ${ids.map(i=>'<button data-jet="'+i+'" aria-label="'+t('Jet ','喷口 ')+i+'">'+i+'</button>').join('')}
    </div>
  </div>
  ${chamber(true)}${chamber(false)}
  <div class="film-key"><span>${t('Flow','流向')}</span><span>${t('Probes','测点')}</span><span>${t('Target','目标')} h = 1</span></div>`;
}

export function attachFilm(panel,query,refresh,redraw,t){
  const $=s=>panel.querySelector(s);
  const seed=$('.jet-seed'),compare=$('.jet-compare');
  seed.value=String(starts[+query.get('inlet')]!==undefined?+query.get('inlet'):0);
  compare.value=names.includes(query.get('jetRef'))?query.get('jetRef'):'off';
  const buttons=Array.from(panel.querySelectorAll('button[data-jet]'));
  let jet=ids.includes(+query.get('jet'))?+query.get('jet')-1:0;
  function select(j,save=true){
    jet=j;
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===j)));
    if(!save)return;
    replace();redraw();
  }
  function replace(){
    const url=new URL(location.href);
    for(const [key,val] of [['inlet',+seed.value],['jetRef',compare.value==='off'?'':compare.value],['jet',jet===0?0:jet+1]]){
      if(val)url.searchParams.set(key,val);
      else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
  }
  for(const [i,b] of buttons.entries())b.onclick=()=>select(i);
  select(jet,false);
  seed.onchange=compare.onchange=()=>{replace();refresh()};
  return {
    options(){return {seed:+seed.value,reference:compare.value}},
    current(){return jet},
    select,
    read(e){
      if(e.windows)return t('Jet ','喷口 ')+(jet+1)+' · q['+jet+'] = ['+Array.from(e.windows[jet],x=>x.toFixed(3)).join(', ')+']';
      if(e.vector)return t('Jet ','喷口 ')+(jet+1)+' · '+word(e.key==='history'?'s['+jet+']':e.key+'['+jet+']',e.vector[jet]);
      if(e.key==='reward')return 'reward = '+e.value.toFixed(6).replace('-','−');
    },
    paint(s){
      const output=$('.film-command');
      const next=s.event.line===13;
      const u=next?s.event.vector:s.fields[0].u;
      output.textContent=(next?t('Next ','下一步 '):'')+'u['+jet+'] '+number(u[jet]);
      output.title=u.join(', ');
    },
    measure:f=>deviation(f).toFixed(4)
  };
}
