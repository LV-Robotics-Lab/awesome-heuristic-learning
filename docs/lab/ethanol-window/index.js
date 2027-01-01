import {view} from '../program-view/view.js?v=survey4';
import {bottle,render} from './scan.js';
import {levels} from './fit.js';

const repo='https://github.com/troy-writes-code/ethanol-in-7-lines/blob/439c94b1b1b794add5d1607d347da0983bfa5d5f/';
const py='ridge958.py',js='fit.js';
const sourcePos=[0,3,4,5,5,5,5,5,6,6,6,7];
const pick=(key,title)=>`<select class="ew-${key}" aria-label="${title}"></select>`;
const click=(key,txt,title='')=>`<button type="button" class="ew-${key}" ${title?'aria-label="'+title+'"':''}>${txt}</button>`;
const link=(href,txt)=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${txt}</a>`;
const stat=(key,title)=>`<div><small>${title}</small><output class="ew-${key}">—</output></div>`;
const signed=(v,d=3)=>(v>=0?'+':'')+v.toFixed(d);
const pct=v=>v.toFixed(2)+'%';

function guide(t){
  return [
    [1,t('Measured scan','读入光谱'),t('Each bottle has 1,751 readings. The original splits keep bottle types separate. The browser uses the verified .ts equivalent of the author’s .txt inputs. The bottle drawing illustrates the measurement.','每个酒瓶样本含 1,751 个光谱读数。训练集和测试集的瓶型没有交集。浏览器使用与作者 .txt 原始文件逐值一致的 .ts 数据。酒瓶图示意测量方式。')],
    [2,t('Keep 470 channels','取 470 个通道'),t('The search chose zero-based indices 1200 through 1669. The archive gives channel indices, so the plot does not assume a wavelength scale.','搜索选定了从零计数的 1200 到 1669 号通道。原数据以通道编号表示，图上未换算成波长。')],
    [3,t('Center training data','训练数据中心化'),t('Map training labels to 35%, 38%, 40% or 45%. Subtract each training column’s mean and the average target. Test labels stay out of fitting.','把训练标签换算成 35%、38%、40% 或 45%。各列减去训练均值，目标值减去训练浓度均值。拟合不用测试标签。')],
    [4,t('Ridge penalty','岭回归正则项'),t('Add the 470 population variances and multiply by 0.0003. This penalty discourages large coefficients.','将 470 个通道在训练集上的总体方差相加并乘 0.0003。该参数限制系数过大。')],
    [5,t('Training system','回归方程'),t('Compute XᵀX + αI and Xᵀy from the centered training rows. Only the lower triangle is needed because the matrix is symmetric.','用中心化后的训练行计算 XᵀX + αI 与 Xᵀy。矩阵对称，只需下三角。')],
    [6,t('Fit 470 weights','拟合 470 个权重'),t('Solve the system with a Cholesky factorization. Select Weights to inspect the fitted values. The coefficients come from training data. The seven lines specify the procedure.','使用 Cholesky 分解求解。点击权重可查看每个拟合结果。七行程序指定计算方法，回归系数来自训练数据。')],
    [7,t('Recover intercept','还原截距'),t('The intercept equals the training mean concentration minus the dot product of the training mean spectrum and fitted coefficients.','截距为训练浓度均值减去训练平均光谱与拟合系数的点积。')],
    [8,t('Channel effects','逐点贡献'),t('Begin with the training mean. Add (reading − training mean reading) × weight for ten channels per step. Green adds percentage points and orange subtracts them. Partial sums may go outside the four classes.','从训练浓度均值开始，每步计算 10 个通道的（读数 − 训练读数均值）× 权重。绿色为正贡献，橙色为负贡献，单位是百分点。中间和可能超过四档范围。')],
    [9,t('Predict all scans','预测全部光谱'),t('Apply the same dot product plus intercept to all 500 test scans. Check the selected raw score against the centered sum above. This number estimates alcohol concentration.','对 500 条测试光谱分别计算点积加截距。当前样本的结果和上面中心化后的累加值交叉核对。数值估计酒精浓度。')],
    [10,t('Choose a level','确定档位'),t('Pick the nearest of 35%, 38%, 40% and 45%. Cut points are 36.5, 39 and 42.5. An exact tie goes to the lower level.','取最接近的 35%、38%、40% 或 45%。分界点为 36.5、39 和 42.5，正好落在分界点时取较低一档。')],
    [11,t('Score all 500','全部 500 条计分'),t('Only now compare predictions with test labels. The ordered decisions must match the author’s published SHA-256. The seven-line model was a comparison. The preselected primary scored 477/500.','现在才对照测试标签。预测序列须与作者发布的 SHA-256 一致。七行版本是对照模型，预先选定的主模型为 477/500。')]
  ];
}
function format({pos,data:d}){
  return ['','(504 + 500) × '+d.raw?.length,'['+d.from+', '+d.to+')',pct(d.baseline??0),
    'α '+(d.alpha||0).toPrecision(6),'470 × 470','w[0] '+(d.w?.[0]||0).toPrecision(5),
    'b '+(d.bias||0).toFixed(6),`${1200+d.lo}–${1199+d.hi} · ${signed(d.delta||0)} pp`,
    pct(d.estimate||0),levels[d.label]+'%',d.correct+' / '+d.count][pos];
}

function bind(api){
  const {$,t,signal}=api;
  const dataset=$('.ew-dataset'),sample=$('.ew-sample'),canvas=$('.ew-plot'),drawer=$('.ew-drawer');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lines=guide(t),jsPos=[],statements=[];
  let source,state={},record={},current=0,pane='';
  const text=(k,s)=>{$('.ew-'+k).textContent=s};
  const change=i=>{
    const c=(i+500)%500;
    const url=new URL(location.href);
    if(c)url.searchParams.set('sample',c+1);else url.searchParams.delete('sample');
    history.replaceState(null,'',url);
    close();api.start({i:c},!reduce);
  };
  dataset.add(new Option(t('Meat','肉样'),'tecator'));
  dataset.add(new Option(t('Diesel','柴油'),'diesel'));
  dataset.add(new Option(t('EthanolLevel','乙醇浓度'),'ethanol'));
  dataset.value='ethanol';
  dataset.onchange=()=>{
    if(dataset.value==='ethanol')return;
    const url=new URL(location.href);
    if(dataset.value==='diesel')url.searchParams.set('nir','diesel');
    else url.searchParams.delete('nir');
    history.replaceState(null,'',url);
    location.hash='evolved-nir';
  };
  for(let i=0;i<500;i++)sample.add(new Option(t('Test ','测试 ')+(i+1)+' / 500',i));
  sample.onchange=()=>change(+sample.value);
  $('.ew-prev').onclick=()=>change(current-1);
  $('.ew-next').onclick=()=>change(current+1);
  const close=()=>{pane='';drawer.hidden=true};
  $('.ew-close').onclick=close;
  const updatePlot=()=>render(canvas,t,state);
  const observer=new ResizeObserver(updatePlot);observer.observe(canvas);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function table(){
    if(!state.w)return;
    api.pause();pane='weights';drawer.hidden=false;
    text('title',t('Weights','权重')+' · 470'+(state.bias!=null?' · b '+state.bias.toFixed(5):''));
    const grid=$('.ew-table');
    grid.scrollTop=0;
    const headers=[t('Index','编号'),t('Reading','读数'),t('Train μ','训练 μ'),t('Weight','权重'),t('Effect','贡献')];
    grid.innerHTML='<table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+
      '</tr></thead><tbody>'+Array.from(state.w,(v,j)=>{
        const values=[j+1200,state.raw[j+1200],state.mean[j],v,j<state.hi?state.terms[j]:'—'];
        return '<tr>'+values.map((u,k)=>'<td title="'+u+'">'+(k&&u!=='—'?u.toPrecision(6):u)+'</td>').join('')+'</tr>';
      }).join('')+'</tbody></table>';
  }
  $('.ew-weights').onclick=table;
  function audit(){
    if(!state.hashMatch)return;
    api.pause();pane='all';drawer.hidden=false;
    text('title',t('Test split','测试集')+' · '+state.correct+'/500');
    const grid=$('.ew-table');
    grid.innerHTML='<div class="ew-key">'+t('Select a scan. Orange marks an error.','点击光谱重算，橙色为错例。')+'</div><div class="ew-grid"></div>';
    grid.scrollTop=0;
    const cell=$('.ew-grid');
    for(let i=0;i<500;i++){
      const b=document.createElement('button');
      b.type='button';b.textContent=i+1;b.dataset.ok=state.pred[i]===state.truths[i];
      b.title=(i+1)+' · '+pct(state.predicted[i])+' → '+levels[state.pred[i]]+'% · '+t('True ','实际 ')+levels[state.truths[i]]+'%';
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>change(i);
      if(i===current)b.setAttribute('aria-current','true');
      cell.append(b);
    }
  }
  $('.ew-results').onclick=audit;
  return {
    files:info=>info.files,
    ready(info){
      source=info.files[py]?py:js;
      info.files[js].text.split('\n').forEach((s,i)=>{
        const m=s.match(/\/\/ @(\d+)$/);if(!m)return;
        jsPos[+m[1]]=i+1;statements[+m[1]]=s.slice(0,m.index).trim();
      });
      if(!info.files[py])api.note(t('Showing the browser source. Open Source for the author’s seven lines.','当前显示浏览器源码，可点击「源码」查看作者的七行程序。'));
      let n=Number(new URLSearchParams(location.search).get('sample'));
      if(!Number.isInteger(n)||n<1||n>500)n=1;
      return {i:n-1};
    },
    program(){return {size:'R05_02 · JS',file:source,lines}},
    sourceLine:i=>source===py?sourcePos[i]:jsPos[i],
    statement:i=>statements[i],
    value:format,
    resume:close,
    received(e){
      if(e.pos===1)record={};
      const data={...e.data};
      if(e.pos===8){
        const terms=record.terms?.slice()||new Float64Array(470);
        terms.set(data.terms,data.lo);data.terms=terms;
      }
      e.snapshot=record={...record,...data};
    },
    paint(e,c){
      if(!c)return;
      if(pane&&e?.snapshot!==state)close();
      state=e?.snapshot||{};
      current=c.i;sample.value=String(current);
      $('.ew-weights').disabled=!state.w;
      $('.ew-results').disabled=!state.hashMatch;
      const labeled=state.label!=null,final=!!state.hashMatch;
      $('.ew-beam').style.opacity=state.raw?1:0;
      $('.ew-sweep').setAttribute('cx',30+(state.hi||0)/470*109);
      text('sticker',labeled?levels[state.label]+'%':'?');
      text('action',e?lines[e.pos-1][1]:t('Ready to scan','准备读取'));
      text('amount',state.estimate!=null?pct(state.estimate):state.sum!=null?pct(state.sum):state.baseline!=null?pct(state.baseline):'—');
      text('true',final?levels[state.truth]+'%':'—');
      text('score',final?state.correct+' / '+state.count:'—');
      text('descriptor',state.estimate!=null?t('Estimate','估计浓度'):t('Running sum','当前累加值'));
      const winner=state.label;
      $('.ew-levels').querySelectorAll('span').forEach((s,i)=>{
        s.classList.toggle('ew-choice',i===winner);s.classList.toggle('ew-error',final&&i===winner&&state.truth!==winner);
      });
      const scale=$('.ew-marker'),v=state.estimate??state.sum??state.baseline;
      scale.hidden=v==null;
      if(v!=null)scale.style.left=Math.max(0,Math.min(100,100*(v-33)/14))+'%';
      text('verdict',final?(winner===state.truth?t('Correct','正确'):t('Incorrect','错误')):labeled?t('Prediction','预测结果'):t('Class','档位'));
      $('.ew-verdict').dataset.ok=final?String(winner===state.truth):'';
      updatePlot();
    }
  };
}

export function mount(ctx){
  const {tr:t,svg}=ctx;
  view(ctx,{
    id:'ethanol-window',link:repo+py,worker:new URL('./worker.js',import.meta.url),
    style:new URL('./style.css',import.meta.url),chunk:64,
    loading:t('Checking 1,004 measured spectra…','正在核对 1,004 条实测光谱…'),
    note:t('R05_02 · The browser refits the model on 504 scans. Select a weight or one of the 500 test cases after inference.',
      'R05_02 · 浏览器用 504 条训练光谱重新拟合。推理结束后可查看系数并选择全部 500 条测试光谱中的任意一条。'),
    traceNote:t('These stops come from the browser implementation in fit.js. Repeated line numbers map to one Python operation. Each orange band advances the same centered dot product by ten channels.',
      '实际暂停点由浏览器版 fit.js 产生。行号相同表示对应同一行 Python。橙色每次向前推进 10 个通道，与中心化点积同步。'),
    top:pick('dataset',t('Spectral dataset','光谱数据集'))+
      '<div class="ew-pager">'+click('prev',svg('left'),t('Previous scan','上一条'))+
      pick('sample',t('Test spectrum','测试光谱'))+click('next',svg('right'),t('Next scan','下一条'))+'</div>',
    html:`<div class="ew-wrap">
      <div class="ew-row"><strong class="ew-action"></strong>
        ${click('weights',t('Weights','权重'))}${click('results',t('All tests','全部测试'))}
      </div>
      <div class="ew-optics"><figure>${bottle}<figcaption>${t('Schematic','示意图')}</figcaption></figure>
        <canvas class="ew-plot" aria-label="${t('Recorded spectrum and channel effects','实测光谱和逐点贡献')}"></canvas></div>
      <div class="ew-scale"><output class="ew-verdict"></output>
        <div class="ew-levels"><i class="ew-marker" hidden></i>${levels.map((v,i)=>`<span style="left:${100*(v-33)/14}%">${v}%</span>`).join('')}</div></div>
      <div class="ew-stats">${stat('amount','<span class="ew-descriptor"></span>')}
        ${stat('true',t('True level','真实浓度'))}${stat('score',t('Test accuracy','测试准确率'))}</div>
      <div class="ew-credit">${link('https://doi.org/10.5281/zenodo.11190985','TSML Archive Maintainers')}
        · ${link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')} · ${t('Rendered spectra','光谱绘制')}</div>
      <section class="ew-drawer" hidden>
        <header><strong class="ew-title"></strong>${click('close',t('Back','返回'))}</header><div class="ew-table"></div>
      </section></div>`,
    bind
  });
}
