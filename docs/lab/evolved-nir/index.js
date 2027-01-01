import {view} from '../program-view/view.js?v=survey4';
import {base} from './manifest.js';
import {program,value,experiments,regimes,targetNames,format,number,unit} from './guide.js';
import {plot} from './plot.js';
import {params} from './params.js';
import {modes,file,remote} from './engine.js';

const link=(href,text)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+text+' ↗</a>';
const choose=(name,label)=>'<select class="nr-'+name+'" aria-label="'+label+'"></select>';
const metric=(name,label)=>'<div><small>'+label+'<span class="nr-unit"></span></small><output class="nr-'+name+'">—</output></div>';
const button=(name,label)=>'<button type="button" class="nr-'+name+'">'+label+'</button>';
function markup(t){
  return '<div class="nr-stage">'+
    '<div class="nr-tabs">'+
      ['wave','parameters','holdout'].map((name,i)=>
        '<button type="button" data-pane="'+name+'" aria-pressed="'+(i===0)+'">'+
        [t('Spectrum','光谱'),t('Weights','参数'),t('Holdout','留出集')][i]+'</button>').join('')+
      button('verdict',t('Why KILL?','为何未通过？'))+
    '</div>'+
    '<div class="nr-wave" data-view="wave">'+
      '<div class="nr-metrics">'+metric('truth',t('Measured','参考值'))+
        metric('pred',t('Predicted','预测值'))+metric('delta',t('Difference','差值'))+'</div>'+
      '<div class="nr-figure"><canvas role="slider" tabindex="0" aria-valuemin="0" aria-label="'+
        t('Wavelength. Click or use arrow keys to inspect each channel.','波长。点击或按方向键选择通道。')+'"></canvas></div>'+
      '<div class="nr-pointer"><span class="nr-readout"></span>'+button('impulse',t('Spike here','在此加尖峰'))+'</div>'+
      '<div class="nr-track"><div class="nr-legend">'+
        metric('original',t('Scan','实测'))+metric('input',t('Input','输入'))+metric('corrected',t('Processed','处理后'))+
      '</div><div class="nr-band"></div></div>'+
      '<div class="nr-signal"><b></b><span></span></div>'+
      '<div class="nr-hint"></div>'+
    '</div>'+
    '<div class="nr-parameters" data-view="parameters" hidden>'+
      '<div class="nr-pcount"></div><div class="nr-normal"></div><div class="nr-local"></div>'+
      '<div class="nr-nav">'+choose('array',t('Parameter array','参数数组'))+
        '<input type="number" min="0" step="1" value="0" class="nr-offset" aria-label="'+t('Parameter index','参数下标')+'"></div>'+
      '<div class="nr-pcaption"></div><div class="nr-rows"></div>'+
      '<div class="nr-nav">'+button('before','−16')+'<output class="nr-coef"></output>'+button('after','+16')+'</div>'+
      '<div class="nr-pnote"></div></div>'+
    '<div class="nr-holdout" data-view="holdout" hidden>'+
      '<div class="nr-hline"><strong class="nr-summary"></strong>'+button('evaluate',t('Rerun all','重算全部'))+'</div>'+
      '<p class="nr-run-label"></p>'+
      '<table><thead><tr><th>'+t('Target','目标')+'</th><th>'+t('This run','本次')+'</th><th>'+
        t('Published','原报告')+'</th><th>CV</th></tr></thead><tbody></tbody></table>'+
      '<p class="nr-score-caption"></p><div class="nr-reasons"></div>'+
      '<div class="nr-audit-links">'+link(base+'results/holdout_verdict.json',t('Report','原报告'))+
        link(base+'app/public/data/'+file,t('Samples','样本'))+
        link(new URL('TECATOR.txt',import.meta.url),t('Tecator notice','Tecator 声明'))+'</div>'+
    '</div>'+
    '<div class="nr-offline" role="status" hidden><p></p><div>'+button('cancel',t('Back to Tecator','返回肉样'))+
      button('open',t('Open local copy','打开本地文件'))+
      '<input type="file" class="nr-file" accept=".json" hidden></div>'+
      link(remote,file)+'</div></div>';
}
const itemNames={tecator:'Tecator',diesel:'Diesel'};
const members=t=>({tecator:t('Meat','肉样'),diesel:t('Diesel','柴油')});
function fill(select,items){
  select.replaceChildren();
  for(const [k,label] of Object.entries(items))select.add(new Option(label,k));
}
function parse(){
  const p=new URLSearchParams(location.search);
  return {dataset:p.get('nir')==='diesel'?'diesel':'tecator',target:p.get('nirTarget'),
    sample:Number(p.get('sample')),mode:p.get('nirTest'),channel:Number(p.get('nirChannel')??-1)};
}
function write(c,data,channel){
  if(location.hash!=='#evolved-nir'&&location.hash!=='#notes-evolved-nir')return;
  const url=new URL(location.href),p=url.searchParams;
  const set=(key,v,skip)=>{if(skip)p.delete(key);else p.set(key,String(v))};
  const meat=c.dataset==='tecator';
  set('nir',c.dataset,meat);
  set('sample',data.sample_ids[c.i],data.sample_ids[c.i]===(meat?69:data.sample_ids[0]));
  set('nirTarget',c.target,c.target===(meat?'fat':'bp50'));
  set('nirTest',c.mode,c.mode==='clean');
  const persistent=c.mode==='spike'?c.channel:channel;
  set('nirChannel',persistent,persistent===Math.floor(data.wavelengths_nm.length/2));
  if(url.href!==location.href)history.replaceState(null,'',url);
}
function bind(api){
  const {$,all,t,signal,bench}=api;
  const titles=targetNames(t),modesText=experiments(t),branch=regimes(t),datasets=members(t);
  const dataset=$('.nr-dataset'),sample=$('.nr-sample'),target=$('.nr-target'),test=$('.nr-test');
  let info=null,config=null,frame=null,pane='wave',channel=0,inspect=null,ticket=0;
  const initial=parse(),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offline=$('.nr-offline'),status=offline.querySelector('p'),fileInput=$('.nr-file');
  const set=(sel,v)=>{const el=$(sel);if(el.textContent!==v)el.textContent=v};
  const data=()=>info.datasets[config.dataset];
  const report=()=>info.verdict_metrics[config.dataset][config.target];
  fill(dataset,datasets);fill(test,modesText);
  dataset.disabled=true;
  const draw=plot($('.nr-figure canvas'),i=>{
    if(!config||signal.aborted||i===channel)return;
    channel=i;write(config,data(),channel);render();
  },signal);

  function parameters(){
    inspect(config,channel);
  }
  function metrics(){
    const ds=data(),d=frame?.state||{},y=ds.holdout_y[config.target][config.i];
    const fmt=n=>format(config.target,n),units=unit[config.target];
    const change=units==='%'?t('pp','百分点'):units;
    all('.nr-metrics .nr-unit').forEach((el,i)=>{el.textContent=' · '+(i===2?change:units)});
    set('.nr-truth',fmt(y));set('.nr-pred',d.pred==null?'—':fmt(d.pred));
    set('.nr-delta',d.pred==null?'—':(d.pred>y?'+':'')+fmt(d.pred-y));
  }
  function render(){
    if(!config||signal.aborted)return;
    bench.dataset.nirLine=frame?.pos||'';
    bench.dataset.nirBranch=frame?.state.regime||'';
    if(pane==='parameters'){parameters();return}
    if(pane!=='wave')return;
    metrics();
    const ds=data(),d=frame?.state||{},original=ds.holdout_X[config.i];
    const wave=ds.wavelengths_nm,here=wave[channel],bands=report().top3_bands;
    const applied=d.input&&config.mode!=='clean'?d.input:null;
    const current=d.curve??((d.repaired!=null||d.delta!=null)?d.x:null);
    const hit=!!d.input&&config.mode==='mask';
    draw({wavelengths:wave,original,intervention:applied,current,selected:channel,bands,hit,
      spike:config.mode==='spike'&&applied?config.channel:undefined});
    const at=v=>v?v[channel].toFixed(5):'—';
    set('.nr-readout',here.toFixed(2)+' nm · '+t('channel ','通道 ')+channel);
    set('.nr-original',at(original));set('.nr-input',at(d.input));set('.nr-corrected',at(current));
    const n=bands.findIndex(b=>here>=b.start_nm&&here<=b.end_nm);
    set('.nr-band',n<0?t('Outside bands','频段外'):t('Band ','波段 ')+(n+1)+' · '+number(bands[n].weight));
    const state=frame?.pos===191?t('Start clean','原始初值'):d.regime?branch[d.regime]:
      d.level!=null?t('Level ','等级 ')+d.level:d.repaired!=null?t('Repaired ','修复 ')+d.repaired:
        d.pass?t('Pass ','第 ')+d.pass+t('',' 遍'):t('Input','输入');
    set('.nr-signal b',state);
    const focus=frame?.pos;
    let detail='';
    if(focus===229)detail=hit?t('Replaced ','已替换 ')+d.masked+t(' channels',' 个通道'):modesText[config.mode];
    else if(focus===184)detail=d.target+' · '+d.n+' ch';
    else if(focus===186)detail='Float64 · '+d.channels;
    else if(focus===102)detail=wave[d.channel].toFixed(1)+' nm · Δ '+number(-d.delta);
    else if(focus===83||focus===187||focus===188)detail=frame.value;
    else if(d.pred!=null)detail='Δλ '+number(d.shift)+' ch · '+t('repairs ','修复 ')+d.repaired;
    else if(d.viewIndex!=null)detail=t('View ','特征组 ')+(d.viewIndex+1)+' · '+(focus===170?'d² '+number(d.distance):
      focus===173?'ℓ '+d.length:focus===175?'Σ '+number(d.sum):d.partial!=null?'out '+number(d.partial):'a[0] '+number(d.projection[0]));
    else if(d.shift!=null)detail='r '+number(d.rough)+' · Δλ '+number(d.shift);
    else detail=itemNames[config.dataset]+' #'+ds.sample_ids[config.i];
    set('.nr-signal span',detail);
    const hint=config.mode==='spike'?
      t('Impulse +0.2 at ','尖峰 +0.2 位于 ')+wave[config.channel].toFixed(2)+' nm. '+t('Pick a channel, then tap Spike here.','点选通道后按“在此加尖峰”。'):
      config.mode==='mask'?t('The three shaded bands use training means. Keep the same sample to compare.','三段阴影内各通道用训练均值替换。保留同一样本即可比较。'):
      config.mode==='shift'?t('Shift the input by 1.5 channels and watch how much it corrects.','输入偏移 1.5 个通道，观察程序估算的校正量。'):
      config.mode==='mild'||config.mode==='noise'?t('Added Gaussian noise. The seed is fixed for each sample.','叠加高斯噪声。每条光谱使用固定的随机种子。'):
      t('The three shaded bands are the model’s most sensitive regions. Pick a wavelength to inspect it.',
        '阴影标出模型最敏感的三段波长，点选任意位置即可查看通道值。');
    set('.nr-hint',hint);
  }
  function batch(){
    if(!config||!info)return;
    const d=data(),r=info.verdict_metrics[config.dataset];
    const {dataset,mode,channel}=config,gate=info.gate;
    set('.nr-summary',itemNames[dataset]+' · '+d.n_holdout+' × 3');
    set('.nr-run-label',t('RMSEP · ','均方根预测误差 · ')+modesText[mode]);
    $('.nr-evaluate').disabled=true;
    const table=$('.nr-holdout tbody');table.replaceChildren();
    for(const key of d.targets){
      const row=table.insertRow();
      const v=r[key].hl_winner;
      row.dataset.key=key;
      row.dataset.fail=String(v.cv_to_holdout_gap_pct>gate.limit);
      row.insertCell().textContent=titles[key]+' ('+unit[key]+')';
      row.insertCell().textContent='…';
      row.insertCell().textContent=format(key,v.holdout_rmsep);
      row.insertCell().textContent=format(key,v.cv_rmsep);
    }
    set('.nr-score-caption',t('Lower error is better. Published and cross-validation (CV) values use the unmodified input.',
      '误差越小越好。原报告和交叉验证（CV）均基于未扰动输入。'));
    const causes=Object.entries(gate.gaps).map(([k,g])=>titles[k.split('.')[1]]+' +'+g.toFixed(2)+'%').join(' · ');
    set('.nr-reasons',gate.verdict+' · '+t('The author allows a '+gate.limit+'% increase from CV to holdout. Two targets exceeded it.',
      '作者要求留出误差较交叉验证增幅不超过 '+gate.limit+'%，有两项超限。')+' '+causes);
    api.check({kind:'evaluate',id:++ticket,dataset,mode,channel});
  }
  function scoreReply(d){
    if(d.id!==ticket||signal.aborted)return;
    $('.nr-evaluate').disabled=false;
    if(d.error){set('.nr-run-label',t('Batch error','批量计算出错'));return}
    for(const tr of all('.nr-holdout tbody tr')){
      const key=tr.dataset.key,v=d.result[key].rmsep;
      tr.cells[1].textContent=format(key,v);
      tr.cells[1].title=String(v);tr.cells[1].dataset.rmsep=v;
    }
  }
  function tab(next){
    pane=next;
    for(const b of all('[data-pane]'))b.setAttribute('aria-pressed',String(b.dataset.pane===pane));
    for(const div of all('[data-view]'))div.hidden=div.dataset.view!==pane;
    if(!config)return;
    if(next!=='wave')api.pause();
    if(pane==='holdout')batch();
    render();
  }
  function chooseConfig(opts,run=true){
    const kind=opts.dataset||dataset.value,ds=info.datasets[kind];
    const meat=kind==='tecator';
    if(!ds)return;
    dataset.value=kind;
    const requested=ds.sample_ids.indexOf(Number(opts.sample));
    const i=requested>=0?requested:meat?ds.sample_ids.indexOf(69):0;
    channel=Number.isInteger(opts.channel)&&opts.channel>=0&&opts.channel<ds.wavelengths_nm.length?
      opts.channel:Math.floor(ds.wavelengths_nm.length/2);
    const key=ds.targets.includes(opts.target)?opts.target:meat?'fat':'bp50';
    const mode=modes.includes(opts.mode)?opts.mode:'clean';
    if(config?.dataset!==kind){
      fill(sample,Object.fromEntries(ds.sample_ids.map(id=>[id,'#'+id])));
      fill(target,Object.fromEntries(ds.targets.map(k=>[k,titles[k]])));
    }
    sample.value=ds.sample_ids[i];target.value=key;test.value=mode;
    config={dataset:kind,i,target:key,mode,channel};
    frame=null;
    if(run){
      write(config,ds,channel);
      api.start(config,pane==='wave'&&!reduce);
      if(pane==='holdout')batch();
    }
    return config;
  }
  let afterLoad;
  function lock(is){
    for(const el of [dataset,sample,target,test])el.disabled=is;
    offline.hidden=!is;
  }
  function getDiesel(opts,blob){
    afterLoad=opts;
    api.edit();lock(true);dataset.value='diesel';
    status.textContent=t('Verifying the author’s diesel samples…','正在核对作者发布的柴油光谱…');
    api.check({id:++ticket,kind:'diesel',blob});
  }
  function received(d){
    if(d.id!==ticket||signal.aborted)return;
    if(d.error){
      status.textContent=t('Could not verify the data. Open the exact JSON file from the author’s release below or go back to meat samples.',
        '未能核验数据。可打开下方作者发布的原版 JSON 文件，或返回肉样。');
      return;
    }
    lock(false);info.datasets.diesel=d.data;
    chooseConfig(afterLoad);
  }
  const apply=()=>chooseConfig({dataset:dataset.value,sample:sample.value,target:target.value,mode:test.value,channel});
  function ready(d){
    info=d;inspect=params(api,d);
    dataset.add(new Option(t('EthanolLevel','乙醇浓度'),'ethanol'));dataset.disabled=false;
    for(const b of all('[data-pane]'))b.onclick=()=>tab(b.dataset.pane);
    $('.nr-verdict').onclick=()=>tab('holdout');
    $('.nr-evaluate').onclick=batch;
    $('.nr-impulse').onclick=()=>{test.value='spike';apply()};
    $('.nr-cancel').onclick=()=>{
      ++ticket;lock(false);chooseConfig({dataset:'tecator',mode:'clean',sample:69,target:'fat'});
    };
    $('.nr-open').onclick=()=>fileInput.click();
    fileInput.onchange=async()=>{
      const f=fileInput.files[0];fileInput.value='';if(!f)return;
      if(f.size!==222300){status.textContent=t('Expected the original 222,300-byte JSON file.','请选择 222,300 字节的原版 JSON 文件。');return}
      const bytes=await f.arrayBuffer();
      if(!signal.aborted&&!offline.hidden)getDiesel(afterLoad,bytes);
    };
    dataset.onchange=()=>{
      if(dataset.value==='ethanol'){location.hash='ethanol-window';return}
      const opts={dataset:dataset.value,mode:test.value};
      if(opts.dataset==='diesel'&&!info.datasets.diesel)getDiesel(opts);
      else chooseConfig(opts);
    };
    sample.onchange=target.onchange=test.onchange=apply;
    if(initial.dataset==='diesel')queueMicrotask(()=>{if(!signal.aborted)getDiesel(initial)});
    return chooseConfig(initial.dataset==='diesel'?{dataset:'tecator'}:initial,false);
  }
  return {files:data=>data.source,ready,program:()=>program(t),
    value:e=>value(t,e),report:d=>d.kind==='diesel'?received(d):scoreReply(d),
    resume(){if(pane!=='wave')tab('wave')},
    paint(e,c){if(!c)return;frame=e;config=c;render()}};
}

export function mount(context){
  const t=context.tr;
  view(context,{
    id:'evolved-nir',link:base+'model/best_candidate.py',delay:180,chunk:52,
    style:new URL('./style.css',import.meta.url),
    loading:t('Checking the model and measured spectra…','正在核对模型和实测光谱…'),
    note:t('ranxxxyu · Compare sample 69 before and after masking. The author’s overall verdict was KILL. Select Diesel to load its spectra from the author.',
      'ranxxxyu · 试试 69 号肉样，比较遮挡前后的脂肪预测。原版总体判定未通过。切换到柴油时从作者处加载光谱。'),
    top:choose('dataset',t('Spectral dataset','光谱数据集'))+choose('sample',t('Measured sample','实测样本'))+
      choose('target',t('Prediction target','预测目标'))+choose('test',t('Input perturbation','输入扰动')),
    html:markup(t),bind
  });
}
