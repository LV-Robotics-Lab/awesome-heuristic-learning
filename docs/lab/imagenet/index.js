import {tracePanel} from '../trace-panel.js';
import {source,lines,bytes,dictionaryBytes} from './engine.js?v=stream';
import {decode,digest,rectangle} from './image.js?v=views';
import {display,pipeline} from './preview.js?v=stream';
import {CallLog,invoke} from '../calls.js';
import {weights} from './weights.js';

const dataset='https://huggingface.co/datasets/vaishaal/ImageNetV2/resolve/d626240be2538720e83103a0e1178d24aca8b12c/imagenetv2-matched-frequency.tar.gz';
const modelFile=source.replace('github.com','raw.githubusercontent.com').replace('/blob/','/')+'model.py';
const modelHash='975d91b0dd980d7c88977646cca1c3472d02c4d3d7b74466a359ad1ecd4c5f80';
const safe='target="_blank" rel="noopener noreferrer"';
const fmt=n=>n.toLocaleString('en-US');
const mib=count=>(count/1048576).toFixed(2),mb=mib(bytes);
// Ten didactic examples from the existing pinned 90-photo archive, across
// all nine classes. Eight correct, two mistakes (one still inside Top 5).
// Selection is based on published answers; it is not an accuracy estimate.
export const curatedPhotos=Object.freeze([11,32,21,28,61,1,41,54,74,81].map(i=>i-1));
export function sampleStats(rows){
  return rows.reduce((s,r)=>({n:s.n+1,one:s.one+Number(r.v63[0]===r.label),
    five:s.five+Number(r.v63.includes(r.label))}),{n:0,one:0,five:0});
}
export function gallerySelection(url,photos){
  const item=Number(url.searchParams.get('photo'));
  const direct=Number.isInteger(item)&&item>0&&item<=photos.length;
  const tour=!direct||url.searchParams.get('gallery')==='showcase'&&curatedPhotos.includes(item-1);
  return {index:direct?item-1:curatedPhotos[0],tour};
}

async function sample(row,signal){
  const response=await fetch(dataset,{credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
    headers:{Range:'bytes='+row.begin+'-'+(row.begin+row.size-1)}});
  if(response.status!==206){
    await response.body?.cancel();
    throw Error('ImageNetV2 range request returned '+response.status);
  }
  const data=new Uint8Array(await response.arrayBuffer());
  if(data.length!==row.size||await digest(data)!==row.hash)throw Error('JPEG digest differs');
  return data;
}

export async function mount({panel,signal,svg,tr:t,pretty,imagePicker}){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const control=(cls,label,icon=cls)=>`<button class="${cls}" aria-label="${label}">${svg(icon)}<span>${label}</span></button>`;
  const switcher=(data,choices)=>choices.map(([key,label],index)=>
    `<button data-${data}="${key}" aria-pressed="${!index}">${label}</button>`).join('');
  const views=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['source',t('Original','原始代码')]];
  panel.innerHTML=`<div class="bench imnet">
    <section class="stage">
      <div class="stage-head">
        <select class="im-group" aria-label="${t('Photo group','照片组')}"></select>
        <div class="im-nav">
          <button class="im-prev" aria-label="${t('Previous photo','上一张')}">‹</button>
          <span></span>
          <button class="im-next" aria-label="${t('Next photo','下一张')}">›</button>
        </div>
      </div>
      <div class="im-space">
        <div class="im-stages" aria-label="${t('Classifier stages','分类步骤')}">
          ${[t('Pixels','像素'),t('Edges','边缘'),t('Patches','图块'),t('Features','特征'),t('Scores','打分'),t('Top 5','前五')].map(x=>'<span>'+x+'</span>').join('')}
        </div>
        <div class="im-grid">
          <div class="im-slide">
            <canvas aria-label="${t('Classifier input, gradients and visual patterns','分类器输入、梯度和图案')}"></canvas>
            <div class="im-message"></div>
          </div>
          <div class="im-info">
            <div class="im-live">
              <span class="im-live-title"></span>
              <strong class="im-live-number"></strong>
              <canvas width="300" height="198" aria-hidden="true"></canvas>
              <span class="im-live-detail"></span>
            </div>
            <div class="im-ranks" hidden>
              <div class="im-scores"></div>
              <select aria-label="${t('Result to display','显示结果')}">
                <option value="here" selected>${t('Browser','浏览器')}</option>
                <option value="v63">${t('Author · 6.3','原作 · 6.3')}</option>
                <option value="v62">${t('Author · 6.2','原作 · 6.2')}</option>
                <option value="before" disabled>${t('Before rerank','重排前')}</option>
              </select>
              <ol></ol>
            </div>
            <div class="im-truth"><small>${t('True label','真实标签')}</small><strong></strong></div>
          </div>
        </div>
        <div class="im-layers">
          <div class="version">${switcher('layer',[['photo',t('Photo','照片')],['edge',t('Edges','边缘')],['map',t('Patches','图块')]])}</div>
          <output></output>
        </div>
        <div class="im-conclusion">
          <div class="im-summary" aria-live="polite"></div>
          <button class="im-inspect" hidden>${t('Weights','权重')}</button>
        </div>
      </div>
      <div class="measure">
        <button class="im-upload">${t('Try a photo','选择本地照片')}</button>
        <input type="file" hidden accept="image/png,image/jpeg,image/webp">
        <div class="im-progress"></div>
      </div>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong>
        <span>6.3</span>
        <div class="version" role="group" aria-label="${t('Program view','程序视图')}">${switcher('mode',views)}</div>
      </div>
      <div class="im-body">
        <div class="im-trace"><div class="listing"></div></div>
        <div class="im-guide" hidden></div>
        <div class="im-source" hidden>
          <div class="im-files">
            <a href="${source}model.py" ${safe}>model.py ↗</a>
            <a href="${source}data.pt" ${safe}>data.pt · ${mb} MiB ↗</a>
            <button class="im-load">${t('Load data.pt','载入 data.pt')}</button>
            <input class="im-binary" type="file" hidden accept=".pt">
          </div>
          <pre tabindex="0"></pre>
        </div>
      </div>
      <div class="im-line">
        <div><b></b><output></output></div>
        <p></p>
      </div>
    </section>
    <div class="tools">
      <button class="toggle"></button>
      ${control('step',t('Step line','逐行'))}
      ${control('reset',t('Reset','重置'))}
      <label class="speed">
        <select aria-label="${t('Trace speed','执行速度')}">
          <option value="slow">${t('Slow','慢放')}</option>
          <option selected value="normal">1×</option>
          <option value="fast">${t('Fast','快速')}</option>
        </select>${svg('down')}
      </label>
      <span class="runstate"></span>
      <button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption">
      <div class="im-selection-stats" aria-live="polite"></div>
      <div><small>${t('Fixed sample (90 photos, nine classes): 57/90 Top‑1 (63.3%), 72/90 Top‑5 (80%). Previous browser runs matched these counts. Author 6.3: ImageNet 50k 65.99% Top‑1 / 83.90% Top‑5; ImageNetV2 10k 52.12% / 71.43%. The fixed sample is not a random benchmark.',
        '固定样本（90 张、9 类）：Top‑1 57/90（63.3%），Top‑5 72/90（80%），此前浏览器复跑计数相同。作者 6.3：ImageNet 5 万张 Top‑1 65.99% / Top‑5 83.90%；ImageNetV2 1 万张 52.12% / 71.43%。固定样本不是随机评测。')}</small></div>
      <div><small>${t('The browser extracts features and scores 1,000 classes on your device. Your photos stay local.',
        '浏览器在本机提取特征、计算 1,000 个类别的分数。自行上传的照片不离开此设备。')}</small></div>
    </div>
    <span class="references">
      <button class="notes">${t('Project details','项目资料')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" ${safe} href="https://huggingface.co/datasets/vaishaal/ImageNetV2">ImageNetV2 ↗</a>
    </span>
  </div>`;
  const main=$('.bench'),group=$('.im-group'),rank=$('.im-ranks select');
  const speed=$('.speed select'),step=$('.step'),toggle=$('.toggle'),file=$('input[type=file]');
  $('.stage-head').prepend(imagePicker('imagenet'));
  const panelImage=display($('canvas'),$('.im-layers output'),t,id=>params.select(id));
  const visuals=pipeline(main,t,panelImage,layer);
  const cropLog=new CallLog();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let raw=null,pending=null,held=null,requestAuto=false;
  const layers=all('[data-layer]');
  const viewKeys=all('[data-mode]');
  const hint=$('.im-progress'),message=$('.im-message');
  let session=0,idx=curatedPhotos[0],tour=true,photo=null,row=null,custom=false,failed=false,problem='',loaded=false;
  let at=-1,byLine=[],timer=0,selected=null,waiting=false,mode='idle',pre=null,final=null,ready=false;
  let localWeights=null,abort,worker=null,reading=false,retrieved=false,view='trace',received=0,decoding=true;
  let buffered=0,blocked=null;
  const details=[
    t('A center crop keeps the short side at 480 pixels. The classifier reads the RGB pixels. The published answers stay outside the worker.',
      '从中心裁剪并把短边缩放到 480 像素。分类器读取 RGB 像素，原作者的答案不传给计算程序。'),
    t('Start streaming data.pt. All nine edge grids use only the RGB crop, so they can run while the checkpoint arrives.',
      '开始读取 data.pt。九个尺度的边缘计算只需要当前的 RGB 裁图，可以与参数下载同时进行。'),
    t('The short side takes nine sizes from 480 down to 36 pixels. This lets the same pattern appear at different scales.',
      '短边从 480 到 36 像素共九个尺度，让不同大小的相似图案能被同一个模式识别。'),
    t('Each patch spans 4 × 4 cells. The program measures color, position and gradients. Edge hue shows the strongest direction and brightness shows the total gradient.',
      '每个图块覆盖 4 × 4 个小格。程序提取颜色、位置和梯度。边缘图的色相表示最强方向，亮度表示梯度总强度。'),
    t('Verify the first '+mib(dictionaryBytes)+' MiB. They contain the learned dictionary for 992 patterns. Match the original patches and then their horizontal reflections.',
      '校验前 '+mib(dictionaryBytes)+' MiB，其中包含训练得到的 992 个模式。先匹配原图图块，再匹配水平翻转的图块。'),
    t('Each patch votes for patterns. Accumulate the differences in count, mean and variance. In Patches, point to a region to see the strongest pattern and its share of the vote.',
      '每块给各模式分配权重，累积数量、均值和方差的偏差。切到「图块」，指向任一区域可看最匹配的模式及其权重。'),
    t('Combine both views, normalize and round to signed bytes. Each pattern contributes 241 values. Together the 992 patterns give 239,072 features.',
      '合并原图与镜像，归一化并量化为有符号字节。每个模式有 241 项，992 个模式合计 239,072 项。'),
    t('Verify all '+mb+' MiB before reading the class weights. Subtract the learned center, then divide by the vector length to form q.',
      '校验完整的 '+mb+' MiB 参数文件后再读取分类权重。减去训练集估计的中心，再除以向量长度，得到 q。'),
    t('For each of the 1,000 classes, unpack the one-bit and two-bit weights, take their dot product with q and apply the class gain.',
      '对 1,000 类逐一解开一位和两位的权重，与 q 做点积，再乘上类别系数。'),
    t('Divide the scores by their standard deviation. Before rerank shows the leaders at this point. These scores are not probabilities.',
      '分数除以标准差。「重排前」展示此刻排在前面的类别。分数不代表概率。'),
    t('Correct the top 25 using other class scores and quadratic terms. Subtract a learned frequency adjustment for every class.',
      '对前 25 名，结合其他类别的得分和二次项做修正。再对各类减掉学到的频率调整项。'),
    t('Return five class IDs in score order. Compare this browser run with the two published rankings. The green tick marks the dataset label.',
      '按得分顺序返回前五个类别编号。可以对照两版原始排名，绿勾标出数据集标签。')
  ];

  const listing=lines.map((line,i)=>{
    const entry=document.createElement('div');
    const button=document.createElement('button');button.className='statement';
    button.innerHTML='<b>'+(i+1)+'</b><code></code>';
    button.lastChild.append(pretty(line));
    button.onclick=()=>{pause();selected=i;inspect()};
    entry.append(button);$('.listing').append(entry);
    const section=document.createElement('div');
    section.innerHTML='<code></code><p></p>';
    section.firstChild.append(pretty(line.trim()));section.lastChild.textContent=details[i];
    $('.im-guide').append(section);
    return entry;
  });
  const desc=document.createElement('p');
  desc.textContent=t('This is an expanded trace of a WebAssembly port. Source opens the author’s Python and the parameter file.',
    '这里逐行显示 WebAssembly 移植版的展开逻辑。「原始代码」提供作者的 Python 和参数文件。');
  const about=document.createElement('p');
  about.textContent=t('The agent improved the program using evaluation results. It sampled 32,768 training images to fit the pattern dictionary, then refit the classifier on 1,281,167 labeled images. This version uses a linear solve and reranking. The gradients in line 4 measure pixel changes. ',
    '智能体根据评测改进程序。它用 32,768 张训练图片拟合视觉字典，最后用 1,281,167 张有标签图片重估分类器。这版用线性求解和重排，第 4 行的梯度衡量像素变化。');
  const training=document.createElement('a');
  training.href=source.replace('/model/','/training/freeze.md');
  training.textContent=t('Training protocol ↗','训练流程 ↗');training.target='_blank';training.rel='noopener noreferrer';
  about.append(training);
  $('.im-guide').prepend(desc,about);
  const params=weights({panel,t,label,open(){
    setView('guide');layer('map');
  },request(label,word){
    if(final&&!signal.aborted)worker?.postMessage({session,detail:true,label,word});
  }});
  async function original(){
    if(reading||retrieved)return;
    const pre=$('.im-source pre');reading=true;pre.textContent=t('Fetching model.py…','正在读取 model.py…');
    try{
      const res=await fetch(modelFile,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),credentials:'omit',referrerPolicy:'no-referrer'});
      const data=new Uint8Array(await res.arrayBuffer());
      if(!res.ok||await digest(data)!==modelHash)throw Error('Source integrity check failed');
      retrieved=true;
      pre.textContent=new TextDecoder().decode(data);
    }catch{
      if(!signal.aborted)pre.textContent=t('Could not verify the file. Open model.py above.','文件校验未完成，可从上方直接查看原文件。');
    }finally{reading=false}
  }
  let execution={seq:0,complete:false,ops:[],visited:[]};
  const calls=tracePanel($('.im-body'),t,i=>listing[i].firstChild.click());
  function setView(next){
    view=next;
    viewKeys.forEach(b=>{
      const on=b.dataset.mode===next;b.setAttribute('aria-pressed',String(on));
      $('.im-'+b.dataset.mode).hidden=!on;
    });
    if(next!=='trace'){requestAuto=false;calls.close();pause()}
    inspect();
    if(next==='source')original();
  }
  viewKeys.forEach(b=>b.onclick=()=>setView(b.dataset.mode));
  function layer(next,auto=false){
    layers.forEach(b=>b.setAttribute('aria-pressed',String(next===b.dataset.layer)));
    panelImage.show(next,auto);
  }
  layers.forEach(b=>b.onclick=()=>{pause();layer(b.dataset.layer)});

  function explain(e){
    if(!e)return '—';
    switch(e.line){
      case 0:return photo.width+' × '+photo.height+' × 3';
      case 1:return e.cached?t('Reused data.pt','复用 data.pt'):t('Reading data.pt','正在读取 data.pt');
      case 2:return 'n = '+e.n;
      case 3:return fmt(e.total)+' '+t('patches','个图块');
      case 4:return 'flip = '+(e.side?'True':'False');
      case 5:return (e.side?'↔ ':'')+fmt(e.done)+' / '+fmt(e.total);
      case 6:return 'x[:5] = ['+e.preview.join(', ')+']';
      case 7:return 'q[:2] = ['+e.preview.slice(0,2).map(x=>x.toFixed(5)).join(', ')+']';
      case 8:return fmt(e.done)+' / 1,000';
      case 9:return 'argmax = '+e.pre[0].id;
      case 10:return 'k = 25';
      case 11:return '['+e.final.map(x=>x.id).join(', ')+']';
    }
  }
  function inspect(){
    const active=pending??at,i=selected??active;
    $('.im-line b').textContent=i<0?t('Input','输入'):t('Line '+(i+1),'第 '+(i+1)+' 行');

    $('.im-line p').textContent=details[Math.max(0,i)];
    listing.forEach((div,j)=>{
      div.classList.toggle('on',j===active);
      div.classList.toggle('inspected',j===selected);
    });
    const visit=calls.paint({trace:execution,line:at,values:byLine.map(explain)},view==='trace',listing,selected??-1);
    $('.im-line output').textContent=pending===i?amount():(visit?.value??(i<0?'RGB':explain(byLine[i])));
    if(view==='trace'&&!calls.expanded&&i>=0){
      const box=$('.im-trace'),el=listing[i],a=el.getBoundingClientRect(),b=box.getBoundingClientRect();
      if(a.top<b.top)box.scrollTop-=b.top-a.top+4;
      if(a.bottom>b.bottom)box.scrollTop+=a.bottom-b.bottom+4;
    }
  }
  function controls(){
    const busy=mode==='play'||mode==='line';
    const label=problem?t('Retry','重试'):busy?t('Pause','暂停'):final?t('Run again','重跑'):t('Run','运行');
    toggle.innerHTML=svg(busy?'pause':'play')+'<span>'+label+'</span>';
    toggle.disabled=decoding||!loaded;
    $('.reset').disabled=decoding||!loaded;
    step.disabled=!!final||!raw||!!problem||mode==='line';
    group.disabled=decoding||!loaded;
    $('.im-upload').disabled=!loaded;
    $('.im-load').disabled=!loaded||!raw;
    for(const key of ['.im-next','.im-prev'])$(key).disabled=decoding||!loaded;
    main.classList.toggle('playing',busy);
    $('.runstate').textContent=decoding?t('Opening','读取中'):problem?t('Unavailable','未就绪'):
      final?t('Finished','已完成'):busy?t('Running','运行中'):at<0?t('Ready','就绪'):t('Paused','已暂停');
  }
  function amount(){
    const expected=pending===4?dictionaryBytes:bytes;
    return received>=expected?t('Verifying…','正在校验…'):
      mib(received)+' / '+mib(expected)+' MiB';
  }
  function transfer(){
    if(mode==='idle')return;
    received=buffered;
    if(blocked!==null){
      pending=blocked;
      visuals.loading(pending,Math.min(received,pending===4?dictionaryBytes:bytes),
        pending===4?dictionaryBytes:bytes);
      inspect();
    }
    progress();
  }
  function progress(){
    const warn=problem||(failed?t('JPEG decoding differs from the reference.','图片解码与原版不同。'):'');
    hint.textContent=warn||(decoding?t('Opening photo…','正在读取照片…'):
      !ready&&at>=1?(localWeights?t('Local file','本地文件'):t('Weights','参数'))+
        ' · '+mib(received)+' / '+mb+' MiB':
      !ready&&localWeights?t('Local data.pt selected','已选择本机 data.pt'):
      !ready?t('First run downloads '+mb+' MiB.','首次运行需下载 '+mb+' MiB。'):
      !raw?'':row?t('ImageNetV2 · Photo ','ImageNetV2 · 图片 ')+(idx+1)+' / 90':
        t('Private photo · local only','本地照片 · 不上传'));
    hint.classList.toggle('warning',!!warn);
  }
  const zhClasses={986:'黄花杓兰',388:'大熊猫',25:'火蝾螈',718:'栈桥',972:'悬崖',185:'诺福克梗',343:'疣猪',171:'意大利灵缇',515:'牛仔帽'};
  let photos=[],classes=[];
  function label(id){
    return t(classes[id][0],zhClasses[id]||classes[id][0]);
  }
  function selectionStats(){
    const out=$('.im-selection-stats');
    if(!row){out.textContent=t('Your own photo · no known ground truth.','自选照片 · 无已知真实标签。');return}
    const groupRows=tour?curatedPhotos.map(i=>photos[i]):photos.slice(Math.floor(idx/10)*10,Math.floor(idx/10)*10+10);
    const s=sampleStats(groupRows);
    const scope=tour?t('Curated demonstration (not a benchmark)','精选演示（非评测集）'):label(row.label)+' · '+t('fixed class sample','该类固定样本');
    out.textContent=scope+' · '+t('Author 6.3','原作 6.3')+': Top‑1 '+s.one+'/'+s.n+' · Top‑5 '+s.five+'/'+s.n;
  }
  function ranking(e){
    if(!final&&!e)return;
    const live=!final;
    $('.im-ranks').hidden=false;rank.hidden=live;
    const heading=$('.im-scores');heading.hidden=!live;
    if(live)heading.textContent=e.line===8?fmt(e.done)+' / 1,000':e.line===9?t('Standardized','归一化得分'):t('Updated scores','修正得分');
    const items=live?(e.leaders||e.corrections||e.pre):rank.value==='here'?final:rank.value==='before'?pre:
      row?.[rank.value]?.map(id=>({id}));
    const limit=Math.max(1e-12,...items.map(x=>Math.abs(x.score||0)));
    const list=$('.im-ranks ol');list.replaceChildren();
    for(let i=0;i<5;i++){
      const el=document.createElement('li'),item=items?.[i];
      const text=document.createElement('span');
      text.textContent=item?label(item.id):'—';
      if(item){
        el.title=classes[item.id].join(' · ')+' (#'+item.id+')';
        if(!live&&row?.label===item.id)el.classList.add('hit');
      }
      const value=document.createElement('b');
      if(item&&Number.isFinite(item.score)){
        value.textContent=item.score.toFixed(2);
        el.style.setProperty('--score',100*Math.abs(item.score)/limit+'%');
        el.classList.toggle('negative',item.score<0);
      }
      el.append(text,value);list.append(el);
    }
    $('.im-truth').hidden=live||!row;
    $('.im-truth strong').textContent=!live&&row?label(row.label):'';
    let feedback='';
    if(live)feedback=e.line===8?t('Current leaders among the classes scored so far.','当前只比较已经计算的类别。'):e.line===9?t('Scores divided by their standard deviation.','分数已除以标准差。'):t('Scores updated. The rows keep their previous order until sorting.','得分已修正，排序前保留原顺序。');
    else if(rank.value==='before')feedback=t('Browser scores before the top 25 are adjusted.','浏览器中前 25 名重排之前的分数。');
    else if(rank.value==='v62'||rank.value==='v63'){
      feedback=t('Published ranking for this photo.','此图的原始排名。');

    }else if(final){
      if(!row)feedback=t('Five highest class scores for your photo.','本地照片得分最高的五类。');
      else if(failed)feedback=t('Different decoded pixels. Check the labels manually.','解码像素有差异，请直接比较类别。');
      else if(final.every(({id},i)=>id===row.v63[i]))feedback=t('All five ranks match the published 6.3 result.','五个名次都与 6.3 的原始记录一致。');
      else if(final[0].id===row.v63[0])feedback=t('Same first choice as 6.3. Lower ranks differ.','首选与 6.3 一致，后续名次有差异。');
      else feedback=t('First choice differs from the published 6.3 result.','首选与 6.3 的原始记录不同。');
    }else if(photo)feedback=t('Run to compute the top five on this device.','点击「运行」，在本机计算得分最高的五类。');
    $('.im-summary').textContent=feedback;
  }
  rank.onchange=()=>ranking();
  function pause(){
    clearTimeout(timer);mode='idle';controls();
  }
  function reset(){
    session++;clearTimeout(timer);waiting=false;blocked=pending=held=photo=null;
    hint.removeAttribute('title');
    execution={seq:0,complete:false,ops:[],visited:[]};
    byLine=[];pre=final=null;at=-1;selected=null;problem='';mode='idle';
    rank.options[0].disabled=false;
    rank.options[1].disabled=rank.options[2].disabled=!row;
    rank.options[3].disabled=true;
    rank.value='here';$('.im-ranks ol').replaceChildren();$('.im-truth strong').textContent='';
    layers[1].disabled=layers[2].disabled=true;
    params.reset();panelImage.clear();visuals.clear();
    if(raw){panelImage.setImage(raw);visuals.input()}
    layer('photo');
    $('.im-trace').scrollTop=0;inspect();progress();ranking();controls();
  }
  async function choose(number,local,manual=false){
    raw=null;requestAuto=manual||(!reduced.matches&&view==='trace');
    abort?.abort();abort=new AbortController();
    idx=number;
    row=local?null:photos[idx];custom=!!local;photo=null;decoding=true;failed=false;
    group.value=custom?'custom':tour?'showcase':String(Math.floor(idx/10));
    $('.im-nav span').textContent=custom?'—':((tour?curatedPhotos.indexOf(idx):idx%10)+1)+' / 10';
    const url=new URL(location.href);
    if(custom)url.searchParams.delete('photo');else url.searchParams.set('photo',String(idx+1));
    if(tour&&!custom)url.searchParams.set('gallery','showcase');else url.searchParams.delete('gallery');
    history.replaceState(null,'',url);
    reset();selectionStats();
    const job=session;
    message.textContent=t('Opening photo…','正在读取照片…');
    try{
      if(local&&local.size>20000000)throw Error('Use a file smaller than 20 MB');
      const buf=local?new Uint8Array(await local.arrayBuffer()):await sample(row,abort.signal);
      if(signal.aborted||job!==session)return;
      const {rgb,width,height}=await decode(buf);
      const mismatch=!local&&await digest(rgb)!==row.rgb;
      if(signal.aborted||job!==session)return;
      failed=mismatch;raw={data:rgb,width,height};decoding=false;message.textContent='';
      panelImage.setImage(raw);visuals.input();
      if(requestAuto)start('play');
    }catch(e){
      if(signal.aborted||job!==session)return;
      decoding=false;problem=t('Choose a different photo or retry.','请换图或重试。');
      message.textContent=t('Photo unavailable','无法读取图片');hint.title=String(e);
    }
    controls();progress();
  }

  const byNumber=v=>Math.max(0,Math.min(89,Number(v)||0));
  function update(e){
    pending=blocked=null;received=buffered;
    if(e.line===1){ready=e.cached;received=buffered=Math.max(buffered,e.received)}
    if(e.line===7){ready=true;localWeights=null}
    if(e.line===3)layers[1].disabled=false;
    if(e.line===5)layers[2].disabled=false;
    if(e.line>=8&&e.line<11)layer('photo',true);
    visuals.draw(e);
    delete e.edge;delete e.batch;delete e.field;
    if(e.pre){pre=e.pre;rank.options[3].disabled=false}
    if(e.final){final=e.final;params.ready(final);rank.value='here'}
    if(e.line>=8)ranking(e);
    at=e.line;byLine[at]=e;
    execution.seq=1;execution.visited[at]=1;execution.complete=!!e.final;
    execution.ops.push({line:at,value:explain(e),owner:e.owner||'advance',calls:e.calls});
    inspect();
    if(e.final||mode==='line')pause();
    else if(mode==='play'){
      // One worker reply per atomic call, even when a loop stays on one line.
      const dwell=[370,370,65,235,310,e.partial?13:190,700,700,88,800,950,0][at];
      const delay=speed.value==='fast'?0:speed.value==='slow'?Math.max(165,dwell*2.5):dwell;
      timer=setTimeout(advance,delay);
    }
    progress();controls();
  }
  function failure(reason){
    if(signal.aborted)return;
    waiting=false;ready=false;worker?.terminate();worker=null;buffered=received=0;
    blocked=pending=null;
    problem=localWeights?t('Check data.pt or retry online.','请检查权重文件或在线重试。'):
      t('Retry, or load data.pt under Original.','请重试或在「原始代码」载入 data.pt。');
    localWeights=null;
    hint.title=String(reason);pause();visuals.unavailable();inspect();progress();
  }
  function makeWorker(){
    const w=new Worker(new URL('./worker.js?v=stream',import.meta.url),{type:'module'});
    w.onmessage=({data:d})=>{
      if(signal.aborted||d.session!==session||w!==worker)return;
      if(d.detail){params.update(d.detail);return}
      if(d.received!==undefined){
        buffered=d.received;
        if(d.pending!==undefined)blocked=d.pending;
        transfer();return;
      }
      waiting=false;
      // An in-flight operation may settle during a pause. Do not paint it
      // or advance the trace until the user resumes or steps a line.
      if(mode==='idle')held=d;
      else if(d.error)failure(d.error);
      else update(d.ev);
    };
    w.onerror=e=>{if(w===worker)failure(e.message)};
    return w;
  }
  function advance(){
    if(mode==='idle'||signal.aborted||!raw||final)return;
    if(waiting){transfer();return}
    if(document.hidden||document.querySelector('dialog[open]')){
      timer=setTimeout(advance,250);return;
    }
    if(held){const d=held;held=null;if(d.error)failure(d.error);else update(d.ev);return}
    if(at===-1){
      const {data,width,height}=raw;
      function* prepare(){
        photo=invoke('rectangle',()=>rectangle(data,width,height));
        yield cropLog.emit(0);
      }
      const first=cropLog.next(prepare(),'advance').value;
      panelImage.setImage(photo);layer('photo',true);
      const job=session;
      if(row&&!failed)digest(photo.data).then(hash=>{
        if(job===session&&!signal.aborted&&hash!==row.crop){failed=true;progress()}
      });
      update(first);return;
    }
    waiting=true;
    try{
      worker??=makeWorker();
      worker.postMessage({session,image:at===0?photo:null,weights:at===0&&!ready?localWeights:null});
    }catch(e){failure(e)}
  }
  function start(next){
    if(problem&&!raw){choose(idx,null,true);return}
    if(!raw)return;
    if(final||problem)reset();
    selected=null;clearTimeout(timer);
    setView('trace');mode=next;controls();advance();
  }
  toggle.onclick=()=>mode==='idle'?start('play'):pause();
  step.onclick=()=>start('line');
  $('.reset').onclick=()=>{
    if(decoding||!loaded)return;
    if(!ready&&worker){worker.terminate();worker=null;buffered=received=0}
    if(!raw)choose(idx);
    else reset();
  };
  const binary=$('.im-binary');
  $('.im-load').onclick=()=>binary.click();
  binary.onchange=()=>{
    const f=binary.files[0];binary.value='';
    if(!f||!raw)return;
    if(f.size!==bytes){
      hint.textContent=t('Expected a 65,197,749-byte data.pt.','data.pt 应为 65,197,749 字节。');
      hint.classList.add('warning');return;
    }
    worker?.terminate();worker=null;buffered=received=0;ready=false;localWeights=f;
    reset();start('play');
  };
  $('.im-upload').onclick=()=>file.click();
  file.onchange=()=>{
    const f=file.files[0];file.value='';
    if(f)choose(idx,f);
  };
  group.onchange=()=>{
    tour=group.value==='showcase';
    choose(tour?curatedPhotos[0]:byNumber(Number(group.value)*10));
  };
  function navigate(direction){
    if(tour){
      const at=curatedPhotos.indexOf(idx);
      choose(curatedPhotos[(at+direction+curatedPhotos.length)%curatedPhotos.length]);
    }else choose((idx+direction+photos.length)%photos.length);
  }
  $('.im-prev').onclick=()=>navigate(-1);
  $('.im-next').onclick=()=>navigate(1);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'imagenet'}));
  function expand(){
    const on=main.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    $('.enlarge').setAttribute('aria-label',on?t('Shrink demo','退出放大'):t('Expand demo','放大实验'));
  }
  $('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&main.classList.contains('expanded'))expand();
  },{signal});
  signal.addEventListener('abort',()=>{
    session++;clearTimeout(timer);worker?.terminate();abort?.abort();
  },{once:true});
  reset();
  const url=new URL(location.href);
  const manifest=await fetch(new URL('./examples.json',import.meta.url),{signal});
  if(!manifest.ok)throw Error('Missing ImageNet photo index');
  ({classes,photos}=await manifest.json());
  if(signal.aborted)return;
  group.add(new Option(t('Curated demo (10)','精选演示（10 张）'),'showcase'));
  for(let j=0;j<9;j++)group.add(new Option(label(photos[j*10].label),String(j)));
  const own=new Option(t('My photo','我的照片'),'custom');
  own.hidden=own.disabled=true;group.add(own);
  loaded=true;
  const initial=gallerySelection(url,photos);tour=initial.tour;choose(initial.index);
}
