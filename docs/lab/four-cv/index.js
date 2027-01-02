import {get,github,published} from './assets.js';
import {tracePanel} from '../trace-panel.js';

const displayLines=[
  'image = test_image(index)',
  'views = make_views(image)',
  'for view in views:',
  '    for branch in (0, 1):',
  '        for flip in (False, True):',
  '            for size in scales:',
  '                edges = gradient(view, size, flip)',
  '                z = describe(edges, branch)',
  '                vote(z, dictionary[branch])',
  '            f[flip] = fisher()',
  '        pairs[branch] = combine(f)',
  '    total += join(pairs)',
  'x = (unit(total) - mean) * row',
  'scores = classify(x, unpack3(q), col)',
  'return top5(scores)'
];
const safe='target="_blank" rel="noopener noreferrer"';
const fmt=n=>n.toLocaleString('en-US');
function raster(canvas,data,n,style,share){
  const ctx=canvas.getContext('2d');
  if(canvas.width!==n)canvas.width=canvas.height=n;
  const img=ctx.createImageData(n,n),a=img.data;
  for(let i=0;i<data.length;i++){
    const v=data[i],k=i*4;
    if(style==='words'){
      // Stable hues index the winning component. Brightness is the size
      // of the winning share, before the additional spatial weighting.
      const theta=v*2.39996323,gain=.18+.82*share[i];
      for(let j=0;j<3;j++)a[k+j]=gain*(134+69*Math.cos(theta+j*2.094395));
    }else if(style==='vector'){
      const gain=Math.min(1,Math.abs(v)*175);
      a[k]=v<0?245*gain:99*gain;a[k+1]=v<0?110*gain:220*gain;a[k+2]=v<0?53*gain:185*gain;
    }else if(style==='edge'){
      a[k]=v;a[k+1]=v*.75;a[k+2]=v*.46;
    }else a[k]=a[k+1]=a[k+2]=v;
    a[k+3]=255;
  }
  ctx.putImageData(img,0,0);
}
export async function mount({panel,signal,svg,tr:t,pretty,imagePicker}){
  const $=s=>panel.querySelector(s);
  const label=i=>t(['T-shirt / top','Trouser','Pullover','Dress','Coat','Sandal','Shirt','Sneaker','Bag','Ankle boot'][i],
    ['T 恤 / 上衣','长裤','套衫','连衣裙','外套','凉鞋','衬衫','运动鞋','包','短靴'][i]);
  const modes=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['source',t('Original','原始代码')]];
  const description=[
    t('Only the 784 gray pixels enter the worker. It receives neither the correct answer nor the author’s ranking.','工作线程只接收 784 个灰度像素，不接收真实类别或原作者的排名。'),
    t('Enlarge the image to 384 × 384. The ten views vary tilt, crop and brightness. The first two are identical on a square input.','图像放大至 384 × 384。十个视图改变倾角、裁剪范围和亮度。方形输入的前两个视图相同。'),
    t('Each view has 13 sizes, from 384 down to 24. The two dictionaries and their mirror passes examine 107,764 patches per view.','每个视图按 384 至 24 像素的 13 个尺度处理。两套字典分别处理正向和镜像，每个视图合计检查 107,764 块。'),
    t('Branch 0 uses the strongest color or luminance gradient. Branch 1 uses luminance only. Grayscale images have identical RGB planes, but the learned dictionaries differ.','分支 0 选颜色或亮度中最强的梯度，分支 1 只用亮度。灰度图的三个通道相同，两套训练字典不同。'),
    t('Process each view once as shown and once mirrored. The maps align with the input. They show the latest 384 px pass in normal playback. Step through the loop to see each smaller scale.','每个视图分别处理原图和镜像。图块与输入方向对齐。正常播放时显示最近一次 384 像素尺度的结果，逐行执行可查看其他尺度。'),
    t('Scan the same image at 13 resolutions. The grid spacing decreases from four pixels to two below 128 pixels.','同一图像以 13 种分辨率扫描。小于 128 像素时，网格步长从四个像素减到两个。'),
    t('Bright edges indicate large differences between neighboring pixels. Image gradients describe the picture.','相邻像素差值越大，边缘越亮。这里的梯度用于描述图像。'),
    t('Each patch covers 4 × 4 cells. Project the gradient histogram, brightness statistics and position into 80 components.','每块覆盖 4 × 4 个单元。将方向直方图、亮度统计与所在位置投影到 80 个分量。'),
    t('Each patch votes for 512 patterns. Colors distinguish the winning pattern, brightness shows its share. The live number is for the center patch.','每块向 512 个模式投票。颜色区分得票最高的模式，亮度表示其权重占比。实时数值对应中心块。'),
    t('For each pattern, collect deviations in mean and variance. The first 256 normalized values are shown, orange for negative and mint for positive.','按模式计算均值和方差的偏差。图中显示归一化后的前 256 个值，橙色为负，薄荷色为正。'),
    t('Normalize each pair after adding the original and mirrored features. Each branch contributes 512 × 160 values.','原图和镜像的特征相加后归一化。每个分支贡献 512 × 160 个数值。'),
    t('Concatenate both branches and accumulate the ten feature vectors. No class is predicted until the final vector is ready.','拼接两个分支并累加十个视图的特征向量。最终向量准备好后才开始分类。'),
    t('Normalize the total, subtract a learned mean and multiply each feature by its fitted scale.','将累加结果归一化，减去学到的均值，再按训练获得的系数逐项缩放。'),
    t('Each class uses 163,840 three-bit indices. A lookup table turns each into a weight. Take a dot product and apply the class scale. Scores are not probabilities.','每类使用 163,840 个三位索引。查表还原权重，做点积并乘以类别系数。分数不表示概率。'),
    t('Sort the ten scores. Compare the five leaders to the published list and check the top class against the dataset label.','将十个分数排序，对照作者公布的前五名，再用数据集标签检查第一名。')
  ];
  panel.innerHTML=`<link rel="stylesheet" href="${new URL('./style.css',import.meta.url)}">
  <div class="bench fcv">
    <section class="stage">
      <div class="stage-head">
        <form class="fcv-pick"><button type="button" class="fcv-back" aria-label="${t('Previous image','上一张')}">‹</button>
          <label># <input type="number" min="0" max="9999" required aria-label="${t('Test image number','测试图编号')}"></label>
          <button type="button" class="fcv-next" aria-label="${t('Next image','下一张')}">›</button></form>
      </div>
      <div class="fcv-main">
        <div class="fcv-strip">${Array.from({length:10},()=>'<canvas width="80" height="80"></canvas>').join('')}</div>
        <div class="fcv-scene">
          <div><canvas class="fcv-photo" width="28" height="28" aria-label="${t('Input view','当前视图')}"></canvas><small class="fcv-view"></small></div>
          <div class="fcv-analysis">${[t('Edges','边缘'),t('Dictionary A','字典 A'),t('Dictionary B','字典 B'),t('Features 1–256','特征 1–256')].map(name=>'<div><canvas width="28" height="28" aria-label="'+name+'"></canvas><small>'+name+'</small></div>').join('')}</div>
          <div class="fcv-result" hidden><div class="fcv-result-head"></div><ol></ol><small></small></div>
        </div>
        <div class="fcv-summary" role="status"></div>
        <progress value="0" max="1077640" aria-label="${t('Patches processed','已处理图块')}"></progress>
      </div>
      <div class="measure"><span class="fcv-tally"></span><button class="fcv-error">${t('Try #17','试试 #17')}</button></div>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong><span class="program-size">3 bit</span>
        <div class="version">${modes.map(([key,title])=>'<button data-mode="'+key+'">'+title+'</button>').join('')}</div>
      </div>
      <div class="scrollcode"><div class="listing"></div></div>
      <div class="fcv-guide" hidden></div>
      <div class="fcv-source" hidden><nav><button>model.py</button><button>class_controls.py</button></nav>
        <p><a href="${github}predictions/fashion/dictionary.npz" ${safe}>dictionary.npz ↗</a> · <a href="${github}predictions/fashion/linear.npz" ${safe}>linear.npz ↗</a></p><pre></pre></div>
      <div class="watch"><span></span><output></output><p></p></div>
    </section>
    <div class="tools">
      <button class="toggle"></button><button class="step">${svg('step')}<span>${t('Step line','逐行')}</span></button>
      <button class="reset">${svg('reset')}${t('Reset','重置')}</button>
      <label class="speed"><select aria-label="${t('Trace speed','执行速度')}"><option value="0">1×</option><option value="80">${t('Slow','慢放')}</option><option value="-1">${t('Fast','快速')}</option></select>${svg('down')}</label>
      <span class="runstate"></span><button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note">
    <div class="lab-caption">${t('Jiayi Weng’s three-bit classifier scored 93.61% on 10,000 test images. Enter a number from 0 to 9,999 to run it here.','翁家翌的三位量化分类器在一万张测试图上的准确率为 93.61%。输入 0 到 9,999 之间的编号即可运行。')}</div>
    <span class="references"><button class="notes">${t('Project details','项目资料')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" href="${github}class_controls.py#L26-L53" ${safe}>${t('Source','源码')} ↗</a></span>
  </div>`;
  $('.stage-head').prepend(imagePicker('four-cv'));
  const thumb=[...panel.querySelectorAll('.fcv-strip canvas')];
  const input=$('.fcv-pick input'),main=$('.bench'),photo=$('.fcv-photo'),visuals=[...panel.querySelectorAll('.fcv-analysis canvas')],summary=$('.fcv-summary');
  let worker,images,labels,reference,views,job=0,ready=false,playing=false,done=false,busy=false,failed=false,timer,first=true;
  let held=[],stepQueued=false;
  let state,trace,mode='trace',pin=-1,selectedFile='',current=0;
  const listing=displayLines.map((line,i)=>{
    const row=document.createElement('div'),help=document.createElement('section');
    row.innerHTML='<button class="statement"><b>'+(i+1)+'</b><code></code></button>';
    row.querySelector('code').append(pretty(line));row.firstChild.onclick=()=>inspect(i);
    $('.listing').append(row);
    help.innerHTML='<code></code><p></p>';help.firstChild.append(pretty(line));help.lastChild.textContent=description[i];
    $('.fcv-guide').append(help);
    return row;
  });
  const protocol=document.createElement('p');
  protocol.textContent=t('The author refit two dictionaries and a weighted ridge classifier on Fashion-MNIST. This browser runs the frozen model. The trace expands the CUDA equations and groups operations by view.','作者在 Fashion-MNIST 上重新拟合两套字典和加权岭回归分类器。这里运行冻结后的模型，按视图展示展开后的 CUDA 计算。');
  $('.fcv-guide').prepend(protocol);
  const calls=tracePanel($('.scrollcode'),t,(line,i,record)=>inspect(line,record),{signal,note:t('Calls from the most recent view. Each line records an operation actually completed by the worker. Select a call to inspect its value.','显示最近一幅视图的调用。每一行来自工作线程实际完成的操作。选择调用可查看当时的值。')});
  function controls(){
    $('.toggle').innerHTML=svg(playing?'pause':'play')+(failed?t('Retry','重试'):playing?t('Pause','暂停'):done?t('Replay','重播'):t('Run','运行'));
    $('.step').disabled=!ready||(busy&&!playing)||done||failed;
    $('.reset').disabled=!ready||failed;
    $('.toggle').disabled=!ready&&!failed;
    $('.runstate').textContent=failed?t('Error','出错'):!ready?t('Loading','加载中'):done?t('Finished','已完成'):playing?t('Running','运行中'):t('Paused','暂停');
    main.classList.toggle('playing',playing);
  }
  function paint(event){
    const i=pin<0?state.line:pin;
    listing.forEach((r,j)=>r.classList.toggle('on',j===i));
    calls.paint(state,mode==='trace',listing,pin);
    $('.watch span').textContent=i<0?t('Input','输入'):t('Line ','第 ')+(i+1)+t('',' 行');
    $('.watch output').textContent=event?.value??state.values[i]??(i<0?'28 × 28':t('Not reached','尚未执行'));
    $('.watch p').textContent=i<0?t('Choose a line to inspect it.','点击代码查看说明。'):description[i];
    if(i>=0&&pin<0&&mode==='trace'&&!calls.expanded){
      const row=listing[i],sc=$('.scrollcode');
      if(row.offsetTop<sc.scrollTop||row.offsetTop+row.offsetHeight>sc.scrollTop+sc.clientHeight)sc.scrollTop=row.offsetTop-sc.clientHeight*.42;
    }
  }
  function inspect(i,event){
    pause();pin=i;paint(event);
  }
  async function original(key){
    selectedFile=key;
    for(const b of panel.querySelectorAll('.fcv-source button'))b.setAttribute('aria-pressed',b.textContent===key);
    const pre=$('.fcv-source pre');pre.textContent=t('Verifying source…','正在校验源码…');
    try{
      const data=await get(key,signal);
      if(key===selectedFile){pre.textContent=new TextDecoder().decode(data);$('.fcv-source').scrollTop=0}
    }catch{if(key===selectedFile)pre.textContent=t('Source unavailable. Open the source link below.','暂时无法获取源码，请打开下方链接。')}
  }
  function setMode(key){
    mode=key;
    for(const b of panel.querySelectorAll('.version button'))b.setAttribute('aria-pressed',b.dataset.mode===key);
    $('.exec-view').hidden=key!=='trace';$('.fcv-guide').hidden=key!=='guide';$('.fcv-source').hidden=key!=='source';
    if(key==='source'&&!selectedFile)original('model.py');
    paint();
  }
  for(const b of panel.querySelectorAll('.version button'))b.onclick=()=>setMode(b.dataset.mode);
  for(const b of panel.querySelectorAll('.fcv-source button'))b.onclick=()=>original(b.textContent);
  function results({scores,top}){
    const upstream=published(reference,current),truth=labels[current+8];
    const target=$('.fcv-result');
    target.hidden=false;$('.fcv-analysis').hidden=true;
    target.querySelector('.fcv-result-head').textContent=t('Browser · score','本机得分')+'  /  '+t('Author rank','原排名');
    target.querySelector('ol').innerHTML=top.map(id=>{
      const rank=upstream.indexOf(id)+1;
      return '<li class="'+(id===truth?'fcv-right':'')+'"><strong>'+label(id)+'</strong><code>'+scores[id].toFixed(4)+'</code><span>'+(rank||'–')+'</span></li>';
    }).join('');
    target.querySelector('small').textContent=top.join()===upstream.join()?t('Top 5 order matches','前五名顺序一致'):t('Top 5 order differs','前五名顺序不同');
    raster(photo,images.subarray(16+current*784,16+(current+1)*784),28);
    $('.fcv-view').textContent=t('Label · ','标签 · ')+label(truth);
    summary.textContent=(top[0]===truth?'✓ ':'')+t('Prediction · ','预测 · ')+label(top[0]);
    $('.fcv-tally').textContent=t('Test image #','测试图 #')+current+' · 28 × 28';
    main.dataset.top=top.join(',');
  }
  function update(events){
    for(const e of events){
      if(e.views){
        views=e.views;
        for(let i=0;i<10;i++)raster(thumb[i],views.subarray(i*147456,(i+1)*147456),384);
      }
      if(e.i!=null){
        state.i=e.i;
        if(e.i){trace.ops=[];trace.seq++}
        trace.label=t('View ','视图 ')+(e.i+1)+' / 10';
        raster(photo,views.subarray(e.i*147456,(e.i+1)*147456),384);
        thumb.forEach((canvas,i)=>canvas.classList.toggle('active',i===e.i));
      }
      if(e.branch!=null)state.branch=e.branch;
      if(e.flip!=null)state.flip=e.flip;
      if(e.n)state.n=e.n;
      if(e.d)state.d=e.d;
      if(e.count)state.count+=e.count;
      const showAll=state.stepping||$('.speed select').value==='80';
      if((showAll||state.n===384)&&e.edge){
        raster(visuals[0],e.edge,e.n,'edge');
        visuals[0].classList.toggle('mirror',!!state.flip);
      }
      if((showAll||state.n===384)&&e.ids){
        const grid=visuals[state.branch+1];
        raster(grid,e.ids,state.d,'words',e.shares);
        grid.classList.toggle('mirror',!!state.flip);
      }
      if(e.features)raster(visuals[3],e.features,16,'vector');
      if(e.scores)state.scores=e.scores;
      const {line,value}=e.op;
      state.line=line;state.values[line]=value;trace.visited[line]=trace.seq;trace.ops.push(e.op);
      if(e.done){done=true;playing=false;trace.complete=true}
    }
    const last=events.at(-1);
    const active=state.line===6?0:state.line===8?state.branch+1:last.features?3:-1;
    visuals.forEach((v,i)=>v.classList.toggle('active',i===active));
    $('.fcv-view').textContent=t('View ','视图 ')+(state.i+1)+' / 10';
    $('.fcv-tally').textContent=t('Patches · ','已处理图块 · ')+fmt(state.count);
    $('.fcv-main progress').value=state.count;
    const line=last.op.line;
    summary.textContent=line===0?t('Reading gray pixels','读取灰度像素'):line<3?t('Preparing ten views','生成十个视图'):line===3?t('Selecting a dictionary','选择字典'):line<10?
      t('Dictionary ','字典 ')+['A','B'][state.branch]+' · '+(state.flip?t('Reflected','镜像'):t('Original','正向'))+' · '+state.n+' px':
      line===10?t('Combining reflections','合并镜像特征'):line===11?t('Adding this view','累加当前视图'):line===12?t('Centering 163,840 features','将 163,840 个特征中心化'):t('Scoring ten classes','计算十类分数');
    if(last.done)results({...last,scores:state.scores});
    paint();controls();
  }
  function pause(){playing=false;clearTimeout(timer);controls()}
  function advance(single=false){
    if(signal.aborted||!ready||done||busy||failed)return;
    if(!single&&(document.hidden||document.querySelector('dialog[open]'))){timer=setTimeout(()=>advance(),250);return}
    pin=-1;
    if(held.length){
      state.stepping=single;
      update(held.splice(0,single?1:held.length));
      if(playing)timer=setTimeout(()=>advance(),0);
      return;
    }
    busy=true;
    const request={job,single:single||$('.speed select').value==='80'};
    state.manual=single;state.stepping=request.single;
    if(first){request.sample=images.slice(16+784*current,16+784*(current+1));first=false}
    worker.postMessage(request);
    if(single)controls();
  }
  function reset(autoplay){
    clearTimeout(timer);job++;held=[];stepQueued=false;first=true;busy=false;done=false;pin=-1;playing=autoplay;
    trace={seq:1,label:t('Image #','图 #')+current,ops:[],visited:[],complete:false};
    state={trace,values:[],line:-1,i:0,count:0,flip:0,n:384};
    delete main.dataset.top;
    input.value=current;$('.fcv-error').textContent=t('Try #','试试 #')+(current===17?0:17);
    $('.fcv-result').hidden=true;$('.fcv-analysis').hidden=false;
    $('.fcv-view').textContent='28 × 28';
    for(const v of visuals){v.classList.remove('active','mirror');v.getContext('2d').clearRect(0,0,v.width,v.height)}
    summary.textContent=ready?t('Ready to classify','等待分类'):t('Loading verified data…','正在加载并校验数据…');
    $('.fcv-main progress').value=0;
    $('.fcv-tally').textContent=t('Test image #','测试图 #')+current;
    if(images){
      const sample=images.subarray(16+784*current,16+(current+1)*784);
      raster(photo,sample,28);
    }
    for(const c of thumb){c.classList.remove('active');c.getContext('2d').clearRect(0,0,c.width,c.height)}
    paint();controls();
    if(autoplay)advance();
  }
  function choose(id){
    if(!Number.isInteger(id)||id<0||id>9999||id===current)return;
    current=id;
    const url=new URL(location.href);url.searchParams.set('fashion',current);
    history.replaceState(history.state,'',url);
    reset(ready);
  }
  function failure(reason){
    if(signal.aborted)return;
    failed=true;pause();worker?.terminate();ready=false;
    summary.textContent=t('Could not start. Retry to reload.','启动失败，请重试。');
    $('.fcv-tally').textContent=String(reason).slice(0,90);controls();
  }
  async function boot(){
    failed=false;ready=false;reset(false);
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onerror=e=>failure(e.message);
    worker.onmessage=({data})=>{
      if(signal.aborted||failed)return;
      if(data.error){failure(data.error);return}
      if(data.ready){ready=true;reset(true);return}
      if(data.job!==job)return;
      busy=false;
      if(!playing&&!state.manual){
        held=data.events;controls();
        if(stepQueued){stepQueued=false;advance(true)}
        return;
      }
      stepQueued=false;
      update(data.events);
      if(playing){
        const delay=Number($('.speed select').value);
        const highlight=[1,2,12,13].includes(state.line);
        timer=setTimeout(()=>advance(),delay<0?0:highlight?Math.max(delay,110):delay);
      }
    };
    try{
      const names=['dictionary','linear','images','labels','reference'];
      let count=0;
      const data=await Promise.all(names.map(async key=>{
        const raw=await get(key,signal);
        if(!signal.aborted&&!failed)summary.textContent=t('Verified files · ','已校验文件 · ')+(++count)+' / 5';
        return raw;
      }));
      if(signal.aborted||failed)return;
      images=data[2];labels=data[3];reference=data[4];const model=data[1];
      const packed=model.subarray(183,186),bits=packed[0]+packed[1]*256+packed[2]*65536;
      const code=document.createElement('p');
      const lookup=new DataView(model.buffer,model.byteOffset+1925861,32);
      code.textContent=t('Class 0 · first three bytes ','类别 0 · 前三个字节 ')+[...packed].join(' ')+' → '+Array.from({length:8},(_,i)=>(bits>>>(3*i))&7).join(' ')+t('. Weight table ', '。权重表 ')+Array.from({length:8},(_,i)=>lookup.getFloat32(i*4,true).toPrecision(4)).join(', ');
      $('.fcv-guide section:nth-of-type(14)').append(code);
      worker.postMessage({model:{dictionary:data[0],linear:data[1]}});
    }catch(e){failure(e.message)}
  }
  $('.fcv-pick').onsubmit=e=>{e.preventDefault();choose(input.valueAsNumber)};
  input.onchange=()=>{if(input.validity.valid&&current!==input.valueAsNumber)choose(input.valueAsNumber)};
  $('.fcv-back').onclick=()=>choose((current+9999)%10000);
  $('.fcv-next').onclick=()=>choose((current+1)%10000);
  $('.fcv-error').onclick=()=>choose(current===17?0:17);
  $('.toggle').onclick=()=>{
    if(failed){boot();return}
    if(done){reset(true);return}
    if(playing)pause();else{playing=true;pin=-1;controls();advance()}
  };
  $('.reset').onclick=()=>reset(false);
  $('.step').onclick=()=>{pause();if(busy)stepQueued=true;else advance(true)};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'four-cv'}));
  function expand(){
    const on=main.classList.toggle('expanded');document.body.classList.toggle('big-lab',on);
    $('.enlarge').setAttribute('aria-label',on?t('Shrink demo','退出放大'):t('Expand demo','放大实验'));
  }
  $('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&main.classList.contains('expanded'))expand()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker?.terminate()},{once:true});
  const n=Number(new URL(location.href).searchParams.get('fashion'));
  current=Number.isInteger(n)&&n>=0&&n<10000?n:0;
  boot();setMode('trace');
}
