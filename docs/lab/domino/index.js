import {view,tag} from '../program-view/view.js?v=dom1';
import {surface} from './stage.js';
import manifest from './manifest.js';

const policy='evolve/final.py',sim='sim.py';
const project='https://github.com/'+manifest.repo+'/tree/'+manifest.sha;
const layouts=[50006,...Array.from({length:1000},(_,i)=>36000+i),...Array.from({length:256},(_,i)=>65000+i)];
const presets=[50006,36001,36009,65002,65123];
const terms=['|d|','|e|','|r|','|d−r|','|d+r|','|c−u|','|c+u|','|d+s|','|d−s|','|d+e|','|r+s|','|Re(a)|','|h(Re(a))|','d²','r²','d·r','e²','c·u','d·u','d·e','s·d','e·r','s·r','c²','u²','d·h(r)','d·h(s)','r·h(r)','r·h(s)','|e+.25r|'];
const degree=r=>r*180/Math.PI;
const turn=(e)=>Math.atan2(Math.sin(e.angle-e.angles[e.i]),Math.cos(e.angle-e.angles[e.i]));
const fixed=(n,d=2)=>Number(n).toFixed(d).replace(/^-/,'−');
const signed=(n,d=1)=>(n>0?'+':'')+fixed(n,d);
const total=h=>h?.reduce((a,b)=>a+b,0)??0;
const urlSeed=()=>Number(new URL(location.href).searchParams.get('domino'));
const ntiles=seed=>seed>=65000?20:14;
const friction=seed=>seed>=65000?(seed%2?.77:.47):.62;
function program(t){
  return {size:'467 B',file:policy,lines:[
    [16,t('Lay out the chain','生成牌阵'),t(
      'Each complex number in p gives a tile’s center on the table. t gives its yaw in radians. The policy sees the full layout once, before the push. The two copies start from the same seed.',
      'p 中每个复数的实部和虚部给出牌心在桌面上的两个坐标，t 是各牌的朝向，单位为弧度。策略在推动前看一次整副牌的位置和朝向。上下两局使用同一开局。'),'base.py'],
    [3,t('Read each gap','测量相邻牌的错位'),t(
      'z points from each tile to the next. Rotating it into the two local frames gives a and b. d and e measure the sideways offset seen by each neighbor. c is the change in yaw. One length unit equals a tile’s height.',
      'z 是每张牌指向下一张牌的向量。分别转入前后两张牌的坐标系得到 a、b。虚部 d、e 是各自看到的侧向偏差，c 是朝向差。长度单位是牌高。')],
    [4,t('Define a one-gap shift','定义向后移一格'),t(
      'h puts a zero in front and drops the last entry. This lets the next line compare incoming and outgoing gaps.',
      'h 在序列前补零并去掉最后一项，让每张牌都能同时查看来向与去向。')],
    [5,t('Look one tile back','读取上一段'),t(
      'r, s and u carry the previous d, e and c. A tile can receive a hit and still miss its next neighbor.',
      'r、s、u 分别是上一段的 d、e、c。一张牌即使能被上家击中，也可能碰不到下家。')],
    [6,t('Build 30 geometric features','组合 30 个几何特征'),t(
      'One column of x describes one gap. The rows combine offsets, bends and products of adjacent measurements. Scoring skips the first column to leave the two end tiles alone.',
      'x 的每一列对应一道牌缝，30 行组合了错位、转角和相邻量的乘积。打分时跳过首列，首尾两张都不能转。')],
    [7,t('Pick one tile','只选一张牌'),t(
      'The byte string holds 30 coefficients. Subtract 79 from each byte and take a dot product with every eligible column. The largest score wins. Weights shows all 30 contributions. The screen counts from 1, Python from 0.',
      '字节串藏了 30 个系数，每个字节减去 79 后与各候选列做点积。取分数最高的一张。点“权重”可查 30 项贡献。画面从 1 编号，Python 从 0 编号。')],
    [8,t('Aim at the next tile','朝向下一张牌'),t(
      'The output is an index and a new absolute yaw, the direction of z[i]. The lower chain displays the change from its old yaw. Positions stay fixed. There are no further decisions.',
      '输出是牌的索引和新的绝对朝向，即 z[i] 的方向。下方显示相对原朝向转了多少度。牌心不动，此后策略不再干预。')],
    [25,t('Apply the same push','施加相同的初始推力'),t(
      'Both copies use the same first-tile linear and angular velocities. The lower copy changes one yaw in setup. Each copy tracks which tiles have tipped.',
      '两局首张牌的初速度和初始角速度相同。只有下局在 setup 中修改一张牌的朝向。hit 分别记录两局中曾经倾倒的牌。'),sim],
    [27,t('Step the two worlds','推进两局仿真'),t(
      'MuJoCo advances 33 steps of 3 ms per check. The viewer reads the actual poses every 11 steps. When one run returns, that board stays on its last frame while the other finishes.',
      'MuJoCo 每步 3 毫秒，33 步做一次判定，画面每 11 步读取一次实际姿态。先结束的一局停在末帧，另一局继续。'),sim],
    [28,t('Count tipped tiles','记录已倒牌'),t(
      'At each check the vertical component of a tile’s up axis is the cosine of its tilt. Any tilt past 30° at a check counts permanently, even if the tile bounces back.',
      '每次判定时，用牌的竖轴在竖直方向上的分量判断倾角。只要超过 30° 就计入，弹起也保留记录。'),sim],
    [29,t('Check the last tile','检查最后一张'),t(
      'Every tile must have tipped and the last tile must now lean past 60°. Reaching the last tile alone is insufficient.',
      '每张牌都要有过倾倒记录，而且末张牌此刻要倾斜超过 60°。只碰到末张牌还不够。'),sim],
    [30,t('Stop at the time limit','到时结算'),t(
      'The limit is 7 × tile count + 5 checks per chain. A failed run returns its furthest tipped index, total tipped and elapsed checks.',
      '每局最多判定 7 × 牌数 + 5 次。未能通过时，程序返回最远的倾倒索引、倾倒总数和判定次数。'),sim]
  ]};
}
function header(t){
  return `<strong>${t('Dominoes','多米诺')}</strong><select class="dn-presets" aria-label="${t('Examples','示例')}" disabled>${
    presets.map(seed=>`<option value="${seed}">${seed} · ${ntiles(seed)} ${t('tiles','张')}</option>`).join('')}
  </select><form class="dn-jump"><button type="button" class="dn-prev" aria-label="${t('Previous layout','上一局')}" disabled>‹</button><input class="dn-seed" aria-label="${t('Layout seed','开局种子')}" inputmode="numeric" maxlength="5" required disabled><button class="dn-go" type="submit" disabled>${t('Go','前往')}</button><button type="button" class="dn-next" aria-label="${t('Next layout','下一局')}" disabled>›</button></form>`;
}
function markup(t){
  const lane=j=>`<div class="dn-lane dn-lane-${j}"><b>${j?t('One turn','只转一张'):t('Untouched','保持原样')}</b><span></span><em></em><output></output></div>`;
  return `<div class="dn-arena">
    <canvas aria-label="${t('Two MuJoCo chains. Drag to rotate the shared camera.','两组 MuJoCo 牌阵，拖动旋转共同视角。')}"></canvas>${lane(0)}${lane(1)}
    <div class="dn-divider"></div>
  </div><div class="dn-toolbar">
    <output class="dn-status" aria-live="polite"></output>
    <button class="dn-top" aria-pressed="false">${t('Top view','俯视')}</button>
    <button class="dn-zoom" aria-pressed="false">${t('Zoom','放大')}</button>
    <button class="dn-open" aria-expanded="false" disabled>${t('Weights','权重')}</button>
  </div>
  <section class="dn-panel" aria-label="${t('Tile scores','逐牌得分')}" hidden>
    <div class="dn-bar"><strong>${t('30 weights','30 个权重')}</strong><select class="dn-choice" aria-label="${t('Tile number','牌编号')}"></select><output></output><button class="dn-close">${t('Close','关闭')}</button></div>
    <div class="dn-details"><code></code><p>${t('Each byte minus 79 gives one coefficient. Multiply by the selected tile’s feature and sum the last column. The highest total wins.','每个字节减 79 得一个系数。系数逐项乘以这张牌的特征，末列相加即总分。最高分被选中。')}</p>
    <table><thead><tr><th>${t('Term','特征')}</th><th>${t('Byte','字节')}</th><th>${t('Weight','系数')}</th><th>${t('Value','数值')}</th><th>${t('Product','乘积')}</th></tr></thead><tbody></tbody></table></div>
  </section>`;
}
function readout(e,t){
  const count=()=>e.hit.map(total).join(' · '),result=r=>r?.[0]?t('pass','通过'):t('miss','未通过');
  switch(e.pos){
    case 16:return e.xy.length+t(' centers and yaws',' 组位置与朝向');
    case 3:return 'd[0] '+fixed(e.d[0],3)+'  e[0] '+fixed(e.e[0],3);
    case 4:return 'h(x) → [0, x₀, …]';
    case 5:return 'r[1] '+fixed(e.r[1],3)+'  u[1] '+fixed(e.u[1],3);
    case 6:return 'x · '+e.x.length+' × '+e.x[0].length;
    case 7:return 'i = '+e.i+' · '+fixed(e.values[e.i-1],3);
    case 8:return '('+e.i+', '+fixed(e.angle,4)+' rad)';
    case 25:return t('2 boards · same push','两组 · 相同初速');
    case 27:return e.frames.map(f=>fixed(f*.033,3)).join(' / ')+' s';
    case 28:return count()+t(' tipped',' 张倒下');
    default:return e.last?e.results.map(result).join(' · '):e.results.map((x,i)=>x?result(x):e.frames[i]/3).join(' · ');
  }
}

function bind(api){
  const {$,t,bench,signal}=api;
  const seedField=$('.dn-seed'),preset=$('.dn-presets'),status=$('.dn-status');
  const panel=$('.dn-panel'),choice=$('.dn-choice'),open=$('.dn-open');
  const renderer=surface($('.dn-arena canvas'),signal);
  const labels=[0,1].map(n=>$('.dn-lane-'+n));
  const valid=k=>layouts.includes(k);
  let seed=valid(urlSeed())?urlSeed():50006,context={},shown,ready=false,zoom=false;
  function showWeights(){
    const d=shown;
    if(!d?.weights)return;
    const i=+choice.value;
    $('.dn-bar output').textContent='Σ '+fixed(d.values[i-1],3);
    const codes=d.weights.map(v=>v+79);
    $('.dn-details code').textContent='b\''+String.fromCharCode(...codes)+'\'';
    const rows=$('.dn-details tbody');
    rows.replaceChildren();
    for(let j=0;j<terms.length;j++){
      const tr=tag(rows,'tr'),w=d.weights[j],v=d.x[j][i];
      const p=w*v;
      tag(tr,'td','',terms[j]);
      tag(tr,'td','',String.fromCharCode(codes[j])+' '+codes[j]);
      tag(tr,'td','',String(w));
      tag(tr,'td','',fixed(v,4));
      tag(tr,'td',p<0?'dn-down':p>0?'dn-up':'',fixed(p,4));
    }
  }
  function dismiss(focus=false){
    if(panel.hidden)return;
    panel.hidden=true;
    open.setAttribute('aria-expanded','false');
    if(focus)open.focus();
  }
  open.onclick=()=>{
    if(!shown?.weights)return;
    api.pause();
    choice.replaceChildren();
    shown.values.forEach((score,j)=>choice.add(new Option((j+2)+(j+1===shown.i?' ✓':'')+'  ·  '+fixed(score,2),j+1)));
    choice.value=String(shown.i);showWeights();$('.dn-details').scrollTop=0;
    open.setAttribute('aria-expanded','true');panel.hidden=false;choice.focus();
  };
  choice.onchange=showWeights;
  $('.dn-close').onclick=()=>dismiss(true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();dismiss(true)}
  },{signal,capture:true});
  function load(num){
    if(!ready||!valid(num))return;
    const url=new URL(location.href);
    url.searchParams.set('domino',num);history.replaceState(history.state,'',url);
    api.start({seed:num});
  }
  preset.onchange=()=>load(+preset.value);
  $('.dn-prev').onclick=()=>load(layouts[(layouts.indexOf(seed)+layouts.length-1)%layouts.length]);
  $('.dn-next').onclick=()=>load(layouts[(layouts.indexOf(seed)+1)%layouts.length]);
  seedField.oninput=()=>seedField.setCustomValidity('');
  $('.dn-jump').onsubmit=e=>{
    e.preventDefault();
    const n=Number(seedField.value);
    if(!valid(n)){
      seedField.setCustomValidity('50006 · 36000–36999 · 65000–65255');
      seedField.reportValidity();return;
    }
    load(n);
  };
  for(const key of ['top','zoom']){
    const btn=$('.dn-'+key);
    btn.onclick=()=>{
      const on=btn.getAttribute('aria-pressed')!=='true';
      btn.setAttribute('aria-pressed',on);
      if(key==='zoom'){
        zoom=on;renderer.draw(shown,zoom?shown?.i:undefined);
      }
      renderer[key](on);
    };
  }
  $('.dn-arena canvas').addEventListener('pointermove',e=>{
    if(e.buttons===1)$('.dn-top').setAttribute('aria-pressed','false');
  },{signal});
  function reset(c){
    dismiss();context={};shown=null;seed=c.seed;
    seedField.value=String(seed);seedField.setCustomValidity('');
    for(const option of [...preset.options])if(!presets.includes(+option.value))option.remove();
    if(!presets.includes(seed))preset.add(new Option(seed+' · '+ntiles(seed)+t(' tiles',' 张'),seed));
    preset.value=String(seed);
    bench.dataset.seed=seed;
    return program(t);
  }
  function paint(e){
    if(e!==shown)dismiss();
    shown=e;
    const n=ntiles(seed),active=e?.i!=null;
    bench.dataset.tile=active?e.i+1:'';
    bench.dataset.frames=e?.frames?.join('/')||'';
    bench.dataset.verdict=e?.results?.map(v=>v?v[0]:'-').join('/')||'';
    bench.dataset.turn=e?.angle!=null?degree(turn(e)):'';
    bench.dataset.position=e?.pos??'';
    open.disabled=!ready||!e?.weights;
    $('.dn-arena canvas').style.visibility=e?.xy?'':'hidden';
    if(e?.xy)renderer.draw(e,zoom?e.i:undefined);
    labels.forEach((lane,j)=>{
      const result=e?.results?.[j],time=(e?.frames?.[j]||0)*.033;
      lane.querySelector('span').textContent=active?
        '#'+(e.i+1)+'  '+(j&&e.angle!=null?'Δ '+signed(degree(turn(e)))+'°':j?'':fixed(degree(e.angles[e.i]),1)+'°'):'';
      lane.querySelector('em').textContent=result?(result[0]?t('Clear','通过'):t('Miss','未通过')):time?fixed(time,2)+' s':'';
      lane.dataset.ok=result?result[0]:'';
      lane.querySelector('output').textContent=total(e?.hit?.[j])+' / '+n;
    });
    const caption=n+t(' tiles',' 张')+' · μ '+fixed(friction(seed));
    status.textContent=!e?caption:e.last?[
      t('Both missed','两局都失败'),t('One turn saved it','转一张，救回一局'),
      t('The turn broke the chain','转动反而打断了传递'),t('Both cleared','两局都通过')
    ][e.results[0][0]*2+e.results[1][0]]:
      e.pos===7?t('Top score','最高分')+' '+fixed(e.values[e.i-1],2):
      e.pos===8?t('Aim at #','对准第 ')+(e.i+2)+t('',' 张'):caption;
  }
  return {
    files:info=>info.files,
    ready(){
      ready=true;
      for(const el of bench.querySelectorAll('.stage-head [disabled]'))el.disabled=false;
      return {seed};
    },
    program:reset,
    value(e){
      // Keep the actual previous pose for code events between physics steps.
      // Each selected event owns its readout even when replayed backwards.
      for(const k of ['xy','angles','i','angle','x','weights','values','hit','frames','results','poses']){
        if(k in e)context[k]=e[k];
        else if(k in context)e[k]=context[k];
      }
      return readout(e,t);
    },
    paint,resume:()=>dismiss()
  };
}
export function mount(context){
  const {tr:t}=context;
  view(context,{
    id:'domino',boot:{},style:new URL('./style.css',import.meta.url),
    top:header(t),html:markup(t),cycles:true,showInitial:true,followFiles:true,
    chunk:120,link:project,
    loading:t('Loading the original policy and two MuJoCo worlds…','正在加载原策略和两组 MuJoCo 仿真…'),
    note:t('Can one turn save a chain? The program reads the layout once, rotates one tile in the lower row, then lets both rows fall. Drag to orbit. Try 50006, 36000–36999 or 65000–65255.',
      '只转一张，能救活整排吗？程序读一次开局，只在下排转动一张牌，之后任两排自行倒下。拖动旋转视角。可输入 50006、36000–36999 或 65000–65255。'),
    traceNote:t('The worker runs the published Python decision once and the two original simulation loops side by side. The upper loop is run[0]. Each checkpoint covers 99 ms. Select a line to inspect a computed value.',
      '浏览器执行一次原版 Python 决策，再并排推进两个原始仿真循环。run[0] 为上排。每 99 毫秒判定一次。点选代码行查看实际计算值。'),
    bind
  });
}
