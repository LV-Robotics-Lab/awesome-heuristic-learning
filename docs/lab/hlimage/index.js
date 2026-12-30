import {pythonPanel} from '../trace-panel.js';
import {jpeg,program,read} from './bytes.js';

const resource=path=>new URL(path,import.meta.url);
const src='hlinet/classifier/predict.py';
const labels={banana:'香蕉',orange:'橙子',brown_bear:'棕熊',golden_retriever:'金毛犬',school_bus:'校车',
  sports_car:'跑车',mushroom:'蘑菇',teapot:'茶壶',king_penguin:'王企鹅',jellyfish:'水母'};
const pairNames={
  fruit:['Banana & orange','香蕉与橙子'],animals:['Dog & bear','金毛犬与棕熊'],
  vehicles:['Bus & car','校车与跑车'],forest:['Bear & mushroom','棕熊与蘑菇'],
  ocean:['Jellyfish & penguin','水母与王企鹅'],orange:['Teapot & orange','茶壶与橙子']
};
function explain(line,t){
  if(line<159)return t('One photo enters predict(). Each pixel has blue, green and red channels.','predict() 接收一张照片，像素按蓝、绿、红三通道排列。');
  if(line===159)return t('Split the image into regions and describe their colors, edges and positions.','把图片分成区域，描述颜色、轮廓和位置。');
  if(line<=162)return t('Use the visual features to score each of the ten classes.','根据视觉特征给十个类别打分。');
  if(line<=171)return t('Return “unknown” if no candidate passed the first stage.','如果没有候选类别通过初筛，就返回 unknown。');
  if(line===172)return t('Mix in the similarity to each class’s color histogram.','把颜色直方图与各类别的原型比较，将相似度计入分数。');
  if(line<178)return t('Add a fixed offset for each class. The same offsets apply to every photo.','按类别加一个固定的分数偏移。所有图片共用同一套偏移值。');
  if(line===178)return t('Adjust scores using distances to the class prototypes.','根据照片与各类别原型之间的距离调整分数。');
  if(line===180)return t('Sort the ten candidates from highest to lowest score.','将十个候选类别按得分从高到低排列。');
  if(line<185)return t('Compare candidates in pairs. The leading class can change even if its score stays the same.','两两比较候选类别。即使分数没变，排名也可能改变。');
  if(line===185)return t('Record the leader after pairwise reranking. This is what base_rerank returns.','记下两两比较后的第一名，这就是 base_rerank 的答案。');
  if(line<=189)return t('Test a lower-ranked class against the leader. An image feature can reverse their order.','再拿一个靠后的类别和第一名比较。图像特征满足条件时，两者交换名次。');
  if(line<=193)return t('Apply another set of rules to the current ranking. A later check can undo a previous change.','在当前排序上应用下一组规则。后续检查也能推翻前面的结果。');
  if(line<=197)return t('Read the first label after all eight checks and collect the runners-up.','八轮检查完毕，取第一名和其他候选项。');
  if(line<=207)return t('Return the final category and the visual evidence used by the program.','返回最终类别和程序用到的视觉证据。');
  return t('The condition passed. This statement swaps two labels. See Rule for the measured values.','条件成立，这一行将交换两个类别。点「规则」查看本图的实测值。');
}
const features={
  691:['The program counts warm pixels. It divides the number darker than 120 by the brighter count, using at least one for the divisor. A ratio above 0.6686 favors banana.',
       '程序统计暖色像素，用亮度低于 120 的数量除以其余暖色像素的数量，分母最小取 1。比值大于 0.6686 时，偏向香蕉。'],
  784:['Low average saturation and little fine texture favor golden retriever. The program measures texture in the high-frequency corner of a cosine transform.',
       '平均饱和度较低、细碎纹理较少时，程序偏向金毛犬。它用余弦变换中高频区域的占比衡量纹理。'],
  822:['This branch favors school bus when there is little high-frequency texture and many pixels in the orange hue range.',
       '如果高频纹理较少，橙色在色相直方图中占比较高，这条分支就倾向校车。'],
  855:['This branch favors brown bear when more than half the photo is green and the mean color channels are far apart. It can pick up the grass behind the animal.',
       '绿色占一半以上，且红、绿、蓝三通道均值相差较大时，程序偏向棕熊。背景草地也会触发这条规则。'],
  1230:['The center of the picture is brighter than the whole image by a factor above 1.2098. This moves jellyfish from fourth to first place.',
       '中心区域平均亮度超过整图的 1.2098 倍，程序就把排第四的水母换到第一名。'],
  1081:['If the average red, green and blue values are close enough together, this rule moves teapot from third to first place.',
       '如果红、绿、蓝三通道的均值足够接近，程序就把第三名的茶壶换到第一名。']
};
const number=v=>Number(v.toFixed(6)).toString();
const label=(name,t)=>t(name.replaceAll('_',' '),labels[name]||name);
function element(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
}
function photoCard(caption,truth,t){
  const card=element('button','hi-photo');
  const image=element('img');
  image.alt=truth?label(truth,t):t('Your image','你的图片');
  const title=element('small','hi-source',caption);
  const result=element('div','hi-output');
  const first=element('span','hi-before','—'),last=element('strong','hi-final','—');
  result.append(first,element('i',null,'→'),last);
  card.append(title,image,element('div','hi-truth',truth?t('Label','标签')+' · '+label(truth,t):'64 × 64 RGB'),result,element('div','hi-verdict'));
  return {card,image,first,last,truth,verdict:card.lastChild};
}
async function localPhoto(file){
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>16*1024**2)throw Error('JPEG / PNG · 16 MB');
  const bitmap=await createImageBitmap(file);
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  c.width=c.height=64;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,64,64);
  const edge=Math.min(bitmap.width,bitmap.height);
  ctx.drawImage(bitmap,(bitmap.width-edge)/2,(bitmap.height-edge)/2,edge,edge,0,0,64,64);
  bitmap.close();
  const rgba=ctx.getImageData(0,0,64,64).data;
  const data=new Uint8Array(64*64*3);
  for(let i=0;i<4096;i++)data.set(rgba.subarray(i*4,i*4+3),i*3);
  return {data,raw:true,url:c.toDataURL()};
}
export async function mount({panel,signal,svg,tr:t,pretty,imagePicker}){
  const $=s=>panel.querySelector(s);
  const outside='target="_blank" rel="noreferrer noopener"';
  const [manifest,pairs]=await Promise.all(['source','examples'].map(name=>read(resource(name+'.json')).then(r=>r.json())));
  if(signal.aborted)return;
  const link='https://github.com/xisen-w/hl-imagenet/blob/'+manifest.revision+'/'+src;
  const btn=(cls,title,icon)=>`<button class="${cls}" aria-label="${title}" title="${title}">${svg(icon)}<span>${title}</span></button>`;
  panel.innerHTML=`
    <div class="bench hlimage">
      <section class="stage">
        <div class="stage-head">
          <select class="hi-pair" aria-label="${t('Compare two photos','选择照片组')}"></select>
        </div>
        <div class="hi-content">
          <div class="hi-pictures"></div>
          <div class="hi-summary" role="status"></div>
        </div>
        <div class="hi-action">
          <button class="hi-upload">${t('Try my photo','使用我的照片')} ↗</button>
          <input class="hi-file" type="file" accept="image/jpeg,image/png" hidden>
          <span class="hi-hint"></span>
        </div>
      </section>
      <section class="editor">
        <div class="editor-head">${svg('code')}<strong>predict()</strong>
          <div class="version" role="group" aria-label="${t('Inspect the classifier','查看分类程序')}">
            <button data-view="trace" aria-pressed="true">${t('Live trace','逐行执行')}</button>
            <button data-view="rule" aria-pressed="false">${t('Rule','规则')}</button>
            <button data-view="source" aria-pressed="false">${t('Original','原始代码')}</button>
          </div>
        </div>
        <div class="hi-mid">
          <div class="hi-trace listing" tabindex="0" aria-label="predict.py"></div>
          <div class="hi-rule" tabindex="0" hidden></div>
          <pre class="hi-code compact" tabindex="0" hidden></pre>
        </div>
        <div class="hi-readout"><div><b></b><output></output></div><p></p></div>
      </section>
      <div class="tools">
        <button class="toggle"></button>
        ${btn('step',t('Step line','逐行'),'step')}
        ${btn('reset',t('Reset','重置'),'reset')}
        <label class="hi-review" hidden><span></span><input type="range" min="0" step="1" aria-label="${t('Review actual line events','回看实际执行记录')}"></label>
        <span class="runstate"></span>
        ${btn('enlarge',t('Expand demo','放大实验'),'expand')}
      </div>
    </div>
    <div class="lab-note">
      <div class="lab-caption">${t('Each pair tests one rule on two Tiny ImageNet photos. Only pixels enter the classifier. Select a photo to inspect its trace.',
        '每组用两张 Tiny ImageNet 照片检验同一条规则。分类器只读取像素，点照片可单独查看它的执行过程。')}</div>
      <span class="references">
        <button class="notes">${t('Project details','项目资料')}</button>
        <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
        <a class="upstream" ${outside} href="${link}#L149-L207">${t('Source','原始出处')} ↗</a>
      </span>
    </div>`;
  $('.stage-head').prepend(imagePicker('hlimage'));
  const bench=$('.bench'),photos=$('.hi-pictures'),select=$('.hi-pair'),file=$('.hi-file');
  const summary=$('.hi-summary'),toggle=$('.toggle'),step=$('.step'),range=$('.hi-review input');
  const hint=$('.hi-hint'),trace=$('.hi-trace'),rule=$('.hi-rule'),source=$('.hi-code');
  const views={trace,rule,source};
  const custom=t('Your photo','你的照片');
  const train=t('Training','训练集'),val=t('Validation','验证集');
  for(const name of Object.keys(pairs))select.add(new Option(t(...pairNames[name]),name));
  const customOption=new Option(custom,'local');
  select.add(customOption);
  customOption.hidden=true;
  const params=new URL(location.href).searchParams;
  if(Object.hasOwn(pairs,params.get('pair')))select.value=params.get('pair');
  let python,busy=false,paused=false,suspended=false,canPause=true,ready=false,waiting=false,upload=false;
  let active=0,items=[],currentView='trace',serial=0,code=[],cursor=0,watchdog,error='',progress='';
  const rows=new Map();
  const historyView=pythonPanel($('.hi-mid'),t,rows,(i,pos)=>{
    if(items[active]?.result&&!busy)review(pos);
    else if(rows.get(i+1))rows.get(i+1).firstChild.click();
  });
  function record(){
    const item=items[active];
    historyView(item?.events||[],cursor,currentView==='trace',0,t('Photo ','图片 ')+(active+1),
      !!item?.result,([line,top,branch,owner,paths])=>({
        owner:owner&&owner!=='predict'?'predict › '+owner:'predict',paths,
        value:top?.length?label(top[0][0],t)+' '+top[0][1].toFixed(3):'RGB'
      }));
  }
  function state(){
    const current=items[active],length=current?.events?.length||0;
    const review=!busy&&!!current?.result;
    const title=busy?(paused?t('Resume','继续'):t('Pause','暂停')):
      error?t('Retry','重试'):review?t('Run again','重新运行'):upload?t('Classify','识别'):t('Run both','运行两张');
    const status=busy?(!ready?t('Loading Python','加载 Python'):paused?(suspended?t('Paused','已暂停'):t('Pausing…','暂停中…')):t('Running','运行中')):
      error?t('Unavailable','未就绪'):waiting?t('Loading','加载中'):!review?t('Ready','就绪'):
      cursor<length-1?t('Reviewing','回看中'):t('Finished','已完成');
    toggle.innerHTML=svg(busy&&!paused?'pause':'play')+'<span>'+title+'</span>';
    toggle.disabled=waiting||(busy&&(!canPause||!ready));
    step.disabled=waiting||!!error||(busy&&(!ready||!canPause||paused&&!suspended))||(!busy&&!review&&ready&&!canPause)||(review&&cursor>=length-1);
    select.disabled=$('.hi-upload').disabled=busy;
    $('.runstate').textContent=status;
    bench.classList.toggle('playing',busy&&!paused);
    $('.hi-review').hidden=!review;
    if(review){
      range.max=length-1;range.value=cursor;
      $('.hi-review span').textContent=(cursor+1)+' / '+length;
    }
    for(const [i,v] of items.entries()){
      v.card.disabled=busy||waiting;
      v.card.setAttribute('aria-pressed',String(i===active));
    }
    hint.textContent=busy&&!ready?progress:!ready?t('First run downloads about 55 MB.','首次运行约下载 55 MB。'):
      upload?t('64 px center crop · Stays in this tab','居中裁剪至 64 像素 · 仅在本页处理'):
      busy||review&&cursor<length-1?t('First guess → current choice','初次判断 → 当前判断'):
      t('First guess → after 8 checks','初次判断 → 八轮检查后');
  }
  function show(name){
    currentView=name;
    for(const b of panel.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===name));
    for(const k in views)views[k].hidden=k!==name;
    if(name==='trace')focusLine(items[active]?.events[cursor]?.[0]);
    record();
    if(name==='rule')rules();
    if(name==='source'&&code.length)source.textContent=code.join('\n');
  }
  function focusLine(n){
    const old=trace.querySelector('.on');
    old?.classList.remove('on');
    if(!n||!code.length)return;
    let row=rows.get(n);
    if(!row&&n>207){
      // Insert a call into the active trace at the Python statement that made it.
      const events=items[active].events;
      const index=events.findIndex(e=>e[0]===n);
      const owner=events.slice(0,index).reverse().find(e=>e[0]>=185&&e[0]<=193)?.[0];
      if(owner&&rows.has(owner)){
        row=statement(n);
        row.classList.add('hi-branch');
        const context=element('div','hi-condition');
        const test=events[index][2].test;
        const indent=code[test-1].search(/\S/);
        for(let k=test;k<n;k++){
          const statement=element('div');
          const snippet=element('code');snippet.append(pretty(code[k-1].slice(indent)));
          statement.append(element('b',null,k),snippet);
          context.append(statement);
        }
        rows.get(owner).after(context,row);
      }
    }
    if(!row)return;
    row.classList.add('on');
    if(currentView==='trace'){
      const box=trace.getBoundingClientRect(),r=row.getBoundingClientRect();
      if(n>207||r.top<box.top||r.bottom>box.bottom)trace.scrollTop+=r.top-box.top-box.height*(n>207 ? .66 : .35);
    }
  }
  function statement(n){
    const row=element('div'),button=element('button','statement'),line=element('code');
    line.append(pretty(n>207?'    '+code[n-1].trim():code[n-1]));
    button.append(element('b',null,n),line);
    row.append(button);rows.set(n,row);
    button.onclick=()=>{
      if(busy&&!paused&&canPause)hold(true);
      const i=items[active]?.events.findIndex(e=>e[0]===n);
      if(!busy&&i>=0){review(i);return}
      // Looking ahead changes only the annotation. The displayed line,
      // values and call path still belong to Python's actual suspension.
      const current=items[active]?.events[cursor];
      readout(...(current||[]));
      if(n!==current?.[0])$('.hi-readout p').textContent='L'+n+' · '+explain(n,t);
    };
    return row;
  }
  function listing(){
    rows.clear();trace.replaceChildren();
    trace.append(statement(149));
    for(let n=156;n<=207;n++)
      if(code[n-1]?.trim()&&n!==157&&!(n>=165&&n<=170))trace.append(statement(n));
    trace.scrollTop=0;
  }
  function readout(line,top,branch){
    const marker=$('.hi-readout b'),output=$('.hi-readout output'),note=$('.hi-readout p');
    marker.textContent=line?'L'+line:t('Input','输入');
    output.textContent=branch?valuesText(branch):top?.length?
      top.slice(0,2).map(([k,v])=>label(k,t)+' '+v.toFixed(3)).join('  ·  '):'64 × 64 × 3';
    note.textContent=line?explain(line,t):t(
      'Predict one of ten labels. Step through the code or run it on both photos to see when the first guess changes.',
      '从十个类别中选一个。逐行执行，或运行两张照片，看程序在哪一行改变了第一判断。');
  }
  function valuesText(branch){
    return Object.entries(branch.values).map(([k,v])=>k+' = '+number(v)).join(' · ');
  }
  function rules(){
    const item=items[active],events=item?.events.slice(0,cursor+1)||[];
    const complete=item?.result&&events.length===item.events.length;
    rule.replaceChildren();
    const swaps=events.filter(event=>event[2]);
    if(!swaps.length){
      rule.append(element('h3',null,complete?t('The first choice held','保留初次判断'):t('What can change a prediction?','什么会让它改判？')),
        element('p',null,complete?t('None of the eight checks moved a new label to first place.','八轮检查中没有其他类别升到第一名。'):
          t('The extra checks compare specific labels. Run the classifier to see which comparisons actually moved a label into first place.',
           '额外检查会比较特定的候选类别。运行后，这里会显示真正把另一个类别换到第一名的条件。')));
    }
    for(const [n,top,branch] of swaps){
      const i=events.findIndex(e=>e[0]===n),after=events[i+1]?.[1]?.[0]?.[0];
      rule.append(element('small',null,(item.caption||custom)+' · L'+n),
        element('h3',null,label(top[0][0],t)+' → '+(after?label(after,t):'…')));
      if(features[n])rule.append(element('p',null,t(...features[n])));
      const excerpt=element('pre');
      const indent=code[branch.test-1].search(/\S/);
      for(let line=branch.test;line<=n;line++){
        const statement=element('div');statement.append(pretty(code[line-1].slice(indent)));excerpt.append(statement);
      }
      rule.append(excerpt);
      const group=element('div','hi-values');
      for(const other of items){
        const event=other.events.find(e=>e[0]===n);
        if(!event)continue;
        const b=element('button');
        b.append(element('b',null,other.caption),element('code',null,valuesText(event[2])||'L'+n));
        b.disabled=busy;
        b.onclick=()=>{activate(items.indexOf(other));review(other.events.indexOf(event))};
        group.append(b);
      }
      rule.append(group);
      const a=element('a',null,'predict.py · '+branch.test+'–'+n+' ↗');
      a.href=link+'#L'+branch.test+'-L'+n;a.target='_blank';a.rel='noopener noreferrer';
      rule.append(a);
    }
    if(complete){
      rule.append(element('h4',null,t('Evidence returned by predict()','程序返回的依据')));
      for(const why of item.result.proof)rule.append(element('p','hi-proof',why));
    }
  }
  function renderItem(item,end){
    const events=item.events,first=events.find(e=>e[0]===185),last=events.at(-1);
    const before=first?.[1]?.[0]?.[0]||last?.[1]?.[0]?.[0];
    item.first.textContent=before?label(before,t):'—';
    const chosen=end?item.result.label:first&&last[1]?.[0]?.[0];
    item.last.textContent=chosen?label(chosen,t):'—';
    item.verdict.className='hi-verdict';
    if(!end){
      item.verdict.textContent=busy?(first?t('Checking…','检查中…'):t('Scoring…','计算得分…')):'';
      return;
    }
    const {result,truth}=item;
    if(truth){
      const ok=result.label===truth,initial=result.before===truth;
      item.verdict.textContent=ok?(initial?t('Correct','判断正确'):t('Now correct','改对了')):
        initial?t('Now wrong','改错了'):t('Incorrect','判断错误');
      item.verdict.classList.add(ok?'hi-right':'hi-wrong');
    }else item.verdict.textContent=t('Final prediction','最终预测');
  }
  function renderEvent(event){
    focusLine(event?.[0]);
    record();
    if(!event){readout();return}
    readout(...event);
    if(currentView==='rule'&&(event[2]||items[active].events[cursor-1]?.[2]))rules();
  }
  function activate(index){
    if(items[active]?.result)renderItem(items[active],true);
    active=index;
    const item=items[index];
    cursor=Math.max(0,item.events.length-1);
    if(code.length){
      listing();
      for(const [line,,swap] of item.events)if(swap)focusLine(line);
    }
    renderEvent(item.events[cursor]);
    if(currentView==='rule')rules();
    state();
  }
  function review(i){
    const item=items[active];
    if(busy||!item?.result)return;
    cursor=Math.max(0,Math.min(i,item.events.length-1));
    // A swap row is inserted only if that branch was reached. During
    // review hide the assignment and its context until that same event.
    const seen=new Set(item.events.slice(0,cursor+1).filter(x=>x[2]).map(x=>x[0]));
    for(const [line,row] of rows)if(row.classList.contains('hi-branch')){
      row.hidden=row.previousElementSibling.hidden=!seen.has(line);
    }
    show('trace');
    const event=item.events[cursor];
    renderEvent(event);
    if(cursor===item.events.length-1)renderItem(item,true);
    else{
      renderItem({...item,events:item.events.slice(0,cursor+1)},false);
      item.verdict.textContent=t('Before line '+event[0],'第 '+event[0]+' 行执行前');
    }
    state();describe();
  }
  function describe(){
    summary.replaceChildren();
    if(error){summary.textContent=error;return}
    if(waiting){summary.textContent=t('Loading photos and code…','正在加载图片和代码…');return}
    if(busy){
      summary.textContent=ready?items[active].caption+' · '+(paused&&suspended?t('Paused before this line','暂停在当前行前'):t('Running the original Python','运行原版 Python')):
        t('Preparing Python in this tab…','正在本页启动 Python…');
      return;
    }
    if(!items[active]?.result){
      summary.textContent=upload?t('The ten labels are fixed. Other objects still receive one of them.','候选类别固定，其他物体也会被分到十类之一。'):
        t('What happens when one rule sees two different photos?','同一条规则，放到两张照片上会怎样？');
      return;
    }
    if(cursor<items[active].events.length-1){
      summary.textContent=t('Reviewing this photo before the selected statement.','正在回看这张照片，停在所选语句执行前。');
      return;
    }
    const common=items[0].events.find(e=>e[2]&&items[1]?.events.some(b=>b[0]===e[0]));
    if(common){
      const b=element('button',null,t('See why both changed','查看两次改判的原因')+' · L'+common[0]+' ↗');
      b.onclick=()=>{show('rule');rule.scrollTop=0};
      summary.append(b);
    }else{
      const b=element('button',null,t('Inspect this prediction','查看判断依据')+' ↗');
      b.onclick=()=>show('rule');summary.append(b);
    }
    if(!canPause)summary.append(element('small',null,t('Review after inference only.','当前浏览器仅支持运行后回看。')));
  }
  function clean(){
    for(const item of items)if(item.url?.startsWith('blob:'))URL.revokeObjectURL(item.url);
    items=[];photos.replaceChildren();
  }
  function cancel(){
    clearTimeout(watchdog);
    python?.terminate();python=null;busy=ready=paused=suspended=false;canPause=true;
  }
  function problem(reason,message){
    cancel();
    error=message;waiting=false;
    summary.title=String(reason?.message||reason);
    describe();state();
  }
  async function choose(local){
    const token=++serial;
    waiting=true;error='';summary.title='';active=0;clean();
    upload=!!local;
    customOption.hidden=!upload;
    if(upload)select.value='local';
    const pair=select.value;
    const url=new URL(location.href);
    if(upload||pair==='fruit')url.searchParams.delete('pair');else url.searchParams.set('pair',pair);
    if(location.href!==url.href)history.replaceState(null,'',url);
    photos.classList.toggle('hi-single',upload);
    show('trace');readout();state();describe();
    try{
      const defs=upload?[[custom,{}]]:[[train,pairs[pair].train],[val,pairs[pair].val]];
      for(const [caption,item] of defs){
        const card={caption,...photoCard(caption,item.truth,t),events:[]};
        const idx=items.length;
        card.card.onclick=()=>{
          if(busy||waiting)return;
          activate(idx);describe();
        };
        items.push(card);
        photos.append(card.card);
      }
      state();
      const data=await Promise.all([
        code.length?code:program(manifest,src).then(s=>new TextDecoder().decode(s).split('\n')),
        ...defs.map(([,item])=>upload?localPhoto(local):jpeg(item.file,item.sha).then(data=>({data,rgb:item.rgb})))
      ]);
      if(token!==serial||signal.aborted)return;
      code=data.shift();
      for(const [i,info] of data.entries()){
        const item=items[i];
        Object.assign(item,info);
        item.url??=URL.createObjectURL(new Blob([item.data],{type:'image/jpeg'}));
        item.image.src=item.url;
      }
      await Promise.all(items.map(item=>item.image.decode()));
      if(token!==serial||signal.aborted)return;
      waiting=false;activate(0);show(currentView);describe();
    }catch(e){
      if(token!==serial||signal.aborted)return;
      if(upload){
        select.value='fruit';customOption.hidden=true;
        await choose();
        if(!signal.aborted&&!error)summary.textContent=t('Choose a JPEG or PNG up to 16 MB.','请选择 16 MB 以内的 JPEG 或 PNG。');
      }else problem(e,t('Could not verify the photo or source. Try again.','未能核验图片或源代码，请重试。'));
    }
  }
  function reset(){
    if(busy)cancel();
    if(waiting||error){
      if(select.value==='local')select.value='fruit';
      choose();return;
    }
    for(const item of items){item.result=null;item.events=[];renderItem(item,false)}
    show('trace');activate(0);describe();
  }
  function guard(){
    clearTimeout(watchdog);
    if(busy&&(!ready||!paused||!suspended))watchdog=setTimeout(()=>problem(new Error('Timeout'),t('Python timed out. Try again.','运行超时，请重试。')),ready?90000:240000);
  }
  function hold(value,once=false){
    if(!busy||!canPause||!ready)return;
    paused=value;suspended=false;
    python.postMessage({type:once?'step':paused?'pause':'resume'});
    guard();state();describe();
  }
  function predict(){
    suspended=false;
    const {data:image,raw,rgb}=items[active];
    python.postMessage({type:'predict',image,raw,rgb,paused});
    guard();state();describe();
  }
  function launch(once=false){
    if(busy||waiting||!items.length)return;
    if(error){reset();return}
    reset();
    busy=true;paused=once;progress=t('Preparing files…','准备文件…');
    if(!python){
      const w=python=new Worker(resource('./worker.js?v=paths'),{type:'module'});
      const fail=e=>problem(e,t('Could not run Python. Check the connection and retry.','Python 未能运行，请检查网络后重试。'));
      w.onerror=e=>{if(w===python&&!signal.aborted)fail(e)};
      w.onmessage=({data:d})=>{
        if(signal.aborted||w!==python)return;
        if(d.type==='error'){
          if(d.message==='RGB pixels differ')problem(Error(d.message),t(
            'The decoded pixels differ from the reference. Try a current version of Chrome.',
            '图片解码结果与核验图像不同，请用新版 Chrome 重试。'));
          else fail(Error(d.message));
          return;
        }
        if(d.type==='progress')progress=t('Packages','依赖包')+' · '+d.n+' / '+d.total;
        if(d.type==='packages')progress=t('Loading packages…','正在加载依赖…');
        if(d.type==='source')progress=t('Source files','源文件')+' · '+d.n+' / '+d.total;
        if(d.type==='importing')progress=t('Importing classifier…','正在导入分类器…');
        if(d.type==='ready'){
          canPause=d.canPause;ready=true;
          if(!canPause)paused=false;
          hint.title='OpenCV '+d.versions[0]+' · NumPy '+d.versions[1]+' · Python '+d.versions[2];
        }
        const item=items[active];
        if(d.type==='event'){
          if(item.events.length)item.events.at(-1)[4]=d.prior;
          item.events.push(d.event);cursor=item.events.length-1;
          suspended=!!d.paused&&paused;
          renderEvent(d.event);renderItem(item,false);
          if(suspended){guard();state();describe()}
          return;
        }
        if(d.type==='result'){
          item.result=d;item.events=d.trace;cursor=item.events.length-1;
          renderItem(item,true);renderEvent(item.events[cursor]);
          if(active+1<items.length){
            activate(active+1);predict();return;
          }
          busy=paused=false;
          if(currentView==='rule')rules();
        }
        guard();state();describe();
      };
    }
    predict();
  }
  select.onchange=()=>choose();
  $('.hi-upload').onclick=()=>file.click();
  file.onchange=()=>{const image=file.files[0];file.value='';if(image&&!busy)choose(image)};
  toggle.onclick=()=>busy?hold(!paused):launch();
  step.onclick=()=>{
    show('trace');
    if(busy)hold(true,true);
    else if(items[active]?.result)review(cursor+1);
    else launch(true);
  };
  $('.reset').onclick=reset;
  range.oninput=()=>review(+range.value);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'hlimage'}));
  for(const b of panel.querySelectorAll('[data-view]'))b.onclick=()=>show(b.dataset.view);
  function expand(){
    const open=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',open);
    const b=$('.enlarge');
    b.title=open?t('Exit full screen','退出全屏'):t('Expand demo','放大实验');
    b.setAttribute('aria-label',b.title);
    focusLine(items[active]?.events[cursor]?.[0]);
  }
  $('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))expand();
  },{signal});
  signal.addEventListener('abort',()=>{cancel();clean()},{once:true});
  choose();
}
