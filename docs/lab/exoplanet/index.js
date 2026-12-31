import {view} from '../program-view/view.js?v=exo1';
import {catalogue,origin,source} from './assets.js';
import {number,readout,program,verdict} from './guide.js';
import {curves} from './phase.js';
import {ledger,inspection,comparison} from './panels.js';

const select=(key,label)=>'<select disabled class="exo-'+key+'" aria-label="'+label+'"></select>';
const input=(key,label)=>'<input type="range" min="0" value="0" class="exo-'+key+'" aria-label="'+label+'">';
const step=(key,label,icon)=>'<button type="button" disabled class="exo-'+key+'" aria-label="'+label+'" title="'+label+'">'+icon+'</button>';

function body(t){
  return '<div class="exo-body"><div class="exo-meta">'+
      '<strong class="exo-mission"></strong><span class="exo-period"></span><span class="exo-duration"></span>'+
      '<span class="exo-label"></span></div>'+
    '<div class="exo-tabs"><button data-pane="light">'+t('Curves','光变')+'</button>'+
      '<button data-pane="steps">'+t('Steps','计算')+'</button>'+
      '<button data-pane="all">'+t('Compare 4','对比四版')+'</button><output class="exo-pred"></output></div>'+
    '<div class="exo-views">'+
      '<div data-view="light" class="exo-signal">'+
        '<canvas class="exo-light"></canvas>'+
        '<div class="exo-slider">'+select('channel',t('Light curve','光变曲线'))+
          input('bin',t('Observed sample','观测采样'))+'<output class="exo-sample"></output></div>'+
        '<div class="exo-hint">'+t('P = period · T = duration · Fixed-size timing sketch.',
          'P 为周期，T 为凌星时长。圆盘大小固定。')+'</div></div>'+
      '<div data-view="steps" class="exo-ledger" hidden>'+
        '<div class="exo-sections"><button data-kind="feature">'+t('14 features','14 个特征')+'</button>'+
          '<button data-kind="term">'+t('Signed terms','带符号项')+'</button></div>'+
        '<div class="exo-values"></div></div>'+
      '<div data-view="all" class="exo-comparison" hidden><div class="exo-results"></div>'+
        '<p class="exo-result-note"></p><p>'+t('Direct run on the same four inputs. The trace below stays on the selected program.',
          '四版原作分别读取同一组输入。下方仍为所选程序的执行步骤。')+'</p></div>'+
    '</div>'+
    '<div class="exo-probe"><strong class="exo-operation"></strong><output class="exo-readout"></output>'+
      '<canvas class="exo-array" hidden></canvas>'+input('at',t('Array index','数组索引'))+'</div></div>';
}

// Shortcuts choose observations. They contain no predicted labels or scores.
const examples=[
  'KIC_11804465','EPIC_212428509','TIC_140691463','KIC_9963461',
  'TIC_190271688','TIC_427761355','TIC_365509373','TIC_310854881',
  'KIC_3450040','TIC_387260717','TIC_387664866','KIC_2283362'
];
const missions={kepler:'Kepler',tess:'TESS',k2:'K2'};

export async function mount(context){
  const {tr:t,signal}=context,query=new URL(location.href).searchParams;
  const observations=await catalogue(signal);
  if(signal.aborted)return;
  const byId=new Map(observations.map(star=>[star.id,star]));
  let star=byId.get(query.get('star'))||byId.get(examples[0]);
  let size=Number(query.get('model'))||141;
  const top=select('star',t('Test target','测试目标'))+
    step('prev',t('Previous target','前一目标'),'‹')+step('next',t('Next target','后一目标'),'›')+
    select('size',t('NumPy program','NumPy 程序'));
  const note=t('Scrub G, L, O or E to read relative flux and a time estimate. Each panel scales independently. Only these arrays reach the classifiers. Try EPIC_212428509 in Compare 4.',
    '拖动 G、L、O 或 E 读取相对光通量与近似时差。各图纵轴独立缩放，只有这四组数组输入分类器。可选择 EPIC_212428509 对比四版。');
  view(context,{
    id:'exoplanet',link:origin+'README.md',style:new URL('./style.css?v=exo1',import.meta.url),
    loading:t('Loading NumPy and four original transit programs…','正在加载 NumPy 与四个凌星分类程序…'),
    note,delay:330,chunk:70,seekChunk:1,showInitial:true,top,html:body(t),
    traceNote:t('One stop per expanded row. › follows observed Python calls, including k and S. Arithmetic operators and indexing need no explicit call. Original follows the compressed line.',
      '按展开代码逐行暂停。› 跟随实际 Python 调用，包括 k 和 S。运算符和索引不一定有显式调用。原始代码按压缩版行号同步。'),
    bind(api){
      const {$,all,bench}=api,picker=$('.exo-star'),choice=$('.exo-size');
      const signalView=curves(api),stats=ledger(api),inspect=inspection(api);
      function group(label,stars){
        const g=document.createElement('optgroup');g.label=label;
        for(const row of stars)g.append(new Option(row.id,row.id));
        picker.append(g);
      }
      group(t('Examples · 3 missions','示例 · 三项任务'),examples.slice(0,6).map(id=>byId.get(id)));
      group(t('141 B · NaN','141 B · 非有限分数'),examples.slice(6,8).map(id=>byId.get(id)));
      group(t('Near the four cutoffs · in size order','接近四个阈值 · 按程序大小排序'),examples.slice(8).map(id=>byId.get(id)));
      for(const [mission,title] of Object.entries(missions)){
        const rows=observations.filter(r=>r.mission===mission&&!examples.includes(r.id));
        group(title,rows.sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true})));
      }
      const credits=document.createElement('a');
      credits.href=source;credits.target='_blank';credits.rel='noopener noreferrer';
      credits.textContent=t('bingbangboom · CC BY 4.0 ↗','光变数据 · bingbangboom CC BY 4.0 ↗');
      credits.title='bingbangboom · NASA Kepler / K2 / TESS · MAST';
      credits.className='exo-credit';
      $('.lab-caption').append(credits);
      let models,m,history=[],event=null,pane='light';
      const compare=comparison(api,v=>start(star,v));
      const config=()=>({size,light:star.light});
      function sync(){
        picker.value=star.id;choice.value=String(size);
        bench.dataset.star=star.id;bench.dataset.model=String(size);
        $('.exo-mission').textContent=missions[star.mission];
        const period=$('.exo-period'),duration=$('.exo-duration'),label=$('.exo-label');
        period.textContent='P '+number(star.period,5)+' d';period.title=star.period+' d';
        duration.textContent='T '+number(star.duration,4)+' h';duration.title=star.duration+' h';
        label.textContent=t('Label · ','标签 · ')+verdict(t,star.label);
        m=models.find(s=>s.size===size);
        $('.original-link').href=origin+m.file;
      }
      function position(){
        const url=new URL(location.href);
        url.searchParams.set('star',star.id);url.searchParams.set('model',size);
        window.history.replaceState(null,'',url);
      }
      function start(starNext,n){
        if(!m)return;
        star=starNext;size=n;sync();position();compare.clear();pane='light';
        expose();api.start(config(),!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      // The shared viewer highlights a physical line. The compact files can
      // have 14 feature computations on one line, so highlight the exact
      // original ASCII source interval after that shared paint finishes.
      function original(){
        if(signal.aborted||bench.dataset.mode!=='raw'||!event||!m)return;
        for(const old of all('.rv-raw mark.exo-mark'))old.replaceWith(old.textContent);
        if($('.rv-raw select').value!==m.raw)return;
        const cell=$('.rv-raw .rv-hot code');
        if(!cell)return;
        const [lo,hi]=event.span,str=cell.textContent;
        const mark=document.createElement('mark');
        mark.className='exo-mark';mark.textContent=str.slice(lo,hi);
        cell.replaceChildren(str.slice(0,lo),mark,str.slice(hi));
        const scroller=$('.scrollcode'),b=mark.getBoundingClientRect(),s=scroller.getBoundingClientRect();
        if(b.top<s.top+44||b.bottom>s.bottom-8)scroller.scrollTop+=b.top-s.top-s.height*.42;
      }
      function draw(e){
        event=e;
        const pred=$('.exo-pred');
        pred.textContent=e?.last?(e.pred===star.label?'✓ ':'× ')+verdict(t,e.pred):'p = …';
        pred.dataset.match=e?.last?String(e.pred===star.label):'';
        bench.dataset.pos=e?.pos||'';
        bench.dataset.kind=e?.kind||'';
        bench.dataset.raw=e?.raw||'';
        bench.dataset.score=e?.last?String(e.numbers[1]):'';
        bench.dataset.pred=e?.last?String(e.pred):'';
        bench.dataset.rank=e?.last?String(e.rank):'';
        bench.dataset.checked=e?.checked?'true':'false';
        signalView.update(star,e);stats(m,e,history);inspect(e);queueMicrotask(original);
      }
      function expose(){
        for(const b of all('[data-pane]'))b.setAttribute('aria-pressed',String(b.dataset.pane===pane));
        for(const v of all('.exo-views > [data-view]'))v.hidden=v.dataset.view!==pane;
      }
      expose();
      for(const b of all('[data-pane]'))b.onclick=()=>{
        if(!m)return;
        pane=b.dataset.pane;expose();draw(event);
        if(pane==='all')compare.run(star);
      };
      picker.onchange=()=>start(byId.get(picker.value),size);
      choice.onchange=()=>start(star,+choice.value);
      function move(n){
        const i=(picker.selectedIndex+n+picker.length)%picker.length;
        start(byId.get(picker.options[i].value),size);
      }
      $('.exo-next').onclick=()=>move(1);
      $('.exo-prev').onclick=()=>move(-1);
      return {
        files(info){return info.files},
        ready(info){
          models=info.models;
          if(!models.some(x=>x.size===size))size=141;
          for(const item of models)choice.add(new Option(item.size+' B',String(item.size)));
          for(const el of all('.stage-head [disabled],.exo-channel'))el.disabled=false;
          sync();return config();
        },
        program(){history=[];return program(t,m)},
        value(e){return readout(t,e)},
        report:compare.receive,
        received(e){
          if(e.i>0&&(e.kind==='term'||e.kind==='factor'))e.previous=history[e.pos-1].numbers[0];
          history[e.pos]=e;
        },
        paint(e){
          if(!e&&pane==='all'){pane='light';expose()}
          draw(e);
        }
      };
    }
  });
}
