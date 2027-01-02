import {load,upstream,two,episode} from './data.js';
import {reference,ranking} from './ridge.js';
import {tracePanel} from '../trace-panel.js';

const displayLines=[
  'G, reg = gram(support)',
  'for c in classes: W[c] = fit(G, reg, c)',
  'gain = calibrate(G, W)',
  'views = make_views(query)',
  'for view in views:',
  '    for branch in (0, 1):',
  '        for flip in (False, True):',
  '            for n in scales:',
  '                g = gradient(view, n, flip)',
  '                z = describe(g, branch)',
  '                vote(z, branch)',
  '            f[flip] = fisher()',
  '        pairs[branch] = combine(f)',
  '    total += join(pairs)',
  'q = half(unit(total))',
  'x = cross(support, q)',
  'for c in classes: s[c] = (x @ W[c]) * gain[c]',
  'return argmax(s)'
];
const safe='target="_blank" rel="noopener noreferrer"';
function raster(canvas,pixels,side,mode='input'){
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(side,side);
  for(let i=0;i<pixels.length;i++){
    const v=pixels[i];
    for(let j=0;j<3;j++){
      img.data[4*i+j]=mode==='edges'?v*(1-j*.28):mode==='words'?118+69*Math.cos(v*2.39996323+j*2.094395):v;
    }
    img.data[4*i+3]=255;
  }
  ctx.putImageData(img,0,0);
}
export function mount({panel,signal,svg,tr:t,pretty,imagePicker}){
  const $=s=>panel.querySelector(s);
  const modes=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['source',t('Original','原始代码')]];

  const description=[
    t('Each of the 20 reference glyphs represents a different class. Load their cached six-bit descriptors and center the 20 × 20 matrix of pairwise similarities.','每类只有一个参考字符，共 20 类。读取预先提取的六位特征，计算 20 × 20 相似度矩阵并中心化。'),
    t('Solve a weighted ridge regression for each class. Its own example gets weight 26, the other 19 get 31 each.','对每一类求解一次加权岭回归。本类样本权重为 26，另外 19 个样本各为 31。'),
    t('Calibrate each class by the size of its scores on the support set. The test labels are withheld.','根据训练示例上的分数大小校准每类权重。模型看不到测试标签。'),
    t('Resize the 105 × 105 query. The ten views include three pairs of rotations with different crops and brightness.','处理 105 × 105 的待识别字符，生成包含三对旋转、不同裁剪和亮度的十幅视图。'),
    t('Build a pyramid of 13 resolutions for this view. The reference glyphs remain fixed throughout.','为当前视图生成 13 种分辨率。旁边的参考字符始终不变。'),
    t('Use both dictionaries fitted on the separate Omniglot background alphabets.','依次使用在独立的背景字母表上拟合的两套字典。'),
    t('Run each dictionary in both directions. The preview aligns the mirrored maps with the input.','每套字典处理正向和镜像两个版本。镜像结果在展示时与输入方向对齐。'),
    t('Visit each of the 13 image sizes. Larger images produce more overlapping patches.','依次处理 13 种分辨率。分辨率越高，提取的重叠图块越多。'),
    t('Measure changes between nearby pixels, from 384 px to 24 px. The two previews retain the 384 px results.','从 384 到 24 像素逐级测量相邻像素的变化。两幅预览保留 384 像素尺度的结果。'),
    t('A gradient histogram, brightness and position give each local patch an 80-dimensional descriptor.','结合梯度直方图、亮度和位置生成每个图块的 80 维描述。'),
    t('Accumulate weighted statistics for 512 patterns. Color indicates the strongest component. The live value is the center patch.','向 512 个模式累计加权统计量。颜色代表得分最高的模式，实时显示中心块的编号。'),
    t('Record how each pattern differs from its learned mean and variance. This produces a Fisher vector.','统计每个模式相对已学均值和方差的偏差，得到 Fisher 向量。'),
    t('Add this branch’s two directions and normalize to length 1/√2.','把该分支正向与镜像的向量相加，归一化到长度 1/√2。'),
    t('Join both branches and accumulate all ten views, with 1,077,640 patches in total.','拼接两个分支并累加十个视图，共处理 1,077,640 个图块。'),
    t('Normalize the 163,840 components, then round to half precision as in the author’s test pipeline.','归一化 163,840 维向量，再按原测试流程转为半精度。'),
    t('Compare the centered query descriptor with every centered support descriptor.','把待识别字符与所有参考字符的特征中心化，再计算相似度。'),
    t('For each class, combine all 20 similarities using its fitted coefficients and calibration factor. Scores can be negative.','用本类回归系数和校准值加权组合 20 个相似度，得分可以为负。'),
    t('Choose the highest score, then compare it with the official label and the published choice. The numbered cards start at 1.','选分数最高的类别，再揭示真实标签与作者的选择。卡片编号从 1 开始。')
  ];
  panel.innerHTML=`<link rel="stylesheet" href="${new URL('../four-cv/style.css',import.meta.url)}">
  <link rel="stylesheet" href="${new URL('./style.css',import.meta.url)}">
  <div class="bench fcv omni">
    <section class="stage">
      <div class="stage-head"><select class="om-choose" aria-label="${t('Test glyph','测试字符')}">
        ${Array.from({length:20},(_,i)=>'<option value="'+i+'">'+t('Query ','测试 ')+two(i)+' / 20</option>').join('')}</select></div>
      <div class="om-body">
        <div class="om-columns">
          <div class="om-inspect">
            <b>${t('Query','待识别字符')}</b>
            <canvas class="om-photo" aria-label="${t('Current view','当前视图')}"></canvas>
            <div class="om-previews"><div><canvas></canvas><small>${t('Edges','边缘')}</small></div><div><canvas></canvas><small>${t('Patterns','模式')}</small></div></div>
            <div class="om-verdict" hidden></div>
          </div>
          <div class="om-samples"><b>${t('One example per class','每类一个示例')}</b><div class="om-bank"></div></div>
        </div>
        <div class="om-summary" role="status"></div>
        <progress max="1077640" value="0" aria-label="${t('Patches processed','已处理图块')}"></progress>
      </div>
      <div class="measure"><span class="fcv-tally"></span><button type="button" class="fcv-error"></button></div>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong><span class="program-size">20-way</span>
        <div class="version">${modes.map(([key,title])=>'<button data-mode="'+key+'">'+title+'</button>').join('')}</div>
      </div>
      <div class="scrollcode"><div class="listing"></div></div>
      <div class="fcv-guide" hidden></div>
      <div class="fcv-source" hidden><nav><button>heads.py</button><button>encode.py</button><button>one_shot.py</button></nav>
        <p><a href="${upstream}predictions/omni/dictionary.npz" ${safe}>dictionary.npz ↗</a> · <a href="${upstream}author/model.py" ${safe}>model.py ↗</a></p><pre></pre></div>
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

    <div class="lab-caption">${t('Weng’s weighted ridge classifier matched 15 of 20 glyphs in the first Omniglot episode and 256 of 400 across all episodes. Try any query in episode 1.','翁家翌的加权岭回归分类器在 Omniglot 首轮识别正确 15/20，全 20 轮合计 256/400。这里可运行第一轮的全部题目。')}</div>
    <span class="references"><button class="notes">${t('Project details','项目资料')}</button>
      <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
      <a class="upstream" href="${upstream}heads.py" ${safe}>${t('Source','源码')} ↗</a></span>
  </div>`;
  $('.stage-head').prepend(imagePicker('omni'));
  const input=$('.om-choose'),main=$('.bench'),photo=$('.om-photo'),summary=$('.om-summary');
  const maps=[...panel.querySelectorAll('.om-previews canvas')];
  const cards=Array.from({length:20},(_,i)=>{
    const c=document.createElement('div');
    c.innerHTML='<span>'+two(i)+'</span><output></output>';
    $('.om-bank').append(c);return c;
  });
  let worker,images,answers,views,job=0,ready=false,playing=false,done=false,busy=false,failed=false,timer,first=true;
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
  protocol.textContent=t('The twenty reference descriptors were prepared with OpenCV and the same WebAssembly encoder. Every run fits the 20 classifiers, encodes the selected test image and computes all scores locally.','20 个参考字符的特征由 OpenCV 和同一套 WebAssembly 编码器预先生成。每次运行都会在本机重新拟合分类器、提取待识别特征并计算全部得分。');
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
    $('.watch output').textContent=event?.value??state.values[i]??(i<0?'105 × 105':t('Not reached','尚未执行'));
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
      const data=await load(key,signal);
      if(key===selectedFile){pre.textContent=new TextDecoder().decode(data);$('.fcv-source').scrollTop=0}
    }catch{if(key===selectedFile)pre.textContent=t('Source unavailable. Open the source link below.','暂时无法获取源码，请打开下方链接。')}
  }
  function setMode(key){
    mode=key;
    for(const b of panel.querySelectorAll('.version button'))b.setAttribute('aria-pressed',b.dataset.mode===key);
    $('.exec-view').hidden=key!=='trace';$('.fcv-guide').hidden=key!=='guide';$('.fcv-source').hidden=key!=='source';
    if(key==='source'&&!selectedFile)original('heads.py');
    paint();
  }
  for(const b of panel.querySelectorAll('.version button'))b.onclick=()=>setMode(b.dataset.mode);
  for(const b of panel.querySelectorAll('.fcv-source button'))b.onclick=()=>original(b.textContent);

  function results(order){
    const chosen=order[0],truth=images.targets[current],ref=reference(answers,current);
    const author=ranking(ref)[0];
    cards[truth].classList.add('correct');
    if(truth!==chosen)cards[chosen].classList.add('wrong');
    raster(photo,images.tests[current].pixels,105);
    $('.om-previews').hidden=true;
    const verdict=$('.om-verdict');verdict.hidden=false;
    verdict.innerHTML='<strong>'+t('Match ','匹配 ')+two(chosen)+'</strong><span>'+t('Label ','标签 ')+two(truth)+'</span><span>'+t('Published ','原结果 ')+two(author)+'</span>';
    const err=Math.max(...ref.map((s,i)=>Math.abs(s-state.scores[i])));
    summary.textContent=t('Top three · ','前三名 · ')+order.slice(0,3).map(two).join('   ›   ');
    $('.fcv-tally').textContent=t('Max score error · ','得分最大误差 · ')+err.toExponential(2);
    main.dataset.top=chosen;
  }
  function update(events){
    for(const e of events){
      if(e.fit!=null)cards[e.fit].classList.add('fitted');
      if(e.views)views=e.views;
      if(e.i!=null){
        state.i=e.i;
        if(e.i){trace.ops=[];trace.seq++}
        trace.label=t('View ','视图 ')+(e.i+1)+' / 10';
        raster(photo,views.subarray(e.i*147456,(e.i+1)*147456),384);
      }
      if(e.branch!=null)state.branch=e.branch;
      if(e.mirror!=null)state.mirror=e.mirror;
      if(e.side)state.side=e.side;
      if(e.edge){
        raster(maps[0],e.edge,state.side,'edges');
        maps[0].classList.toggle('flip',!!state.mirror);
      }
      if(e.patterns){
        raster(maps[1],e.patterns,e.d,'words');
        maps[1].classList.toggle('flip',!!state.mirror);
      }
      if(e.count)state.count+=e.count;
      if(e.j!=null){
        state.scores[e.j]=e.value;
        cards[e.j].querySelector('output').textContent=e.value.toFixed(4);
        const best=state.scores.indexOf(Math.max(...state.scores));
        cards.forEach((c,i)=>c.classList.toggle('leading',i===best));
      }
      const {line,value}=e.op;
      state.line=line;state.values[line]=value;trace.visited[line]=trace.seq;trace.ops.push(e.op);
      if(e.done){done=true;playing=false;trace.complete=true}
    }
    $('.om-body progress').value=state.count;
    const line=state.line,last=events.at(-1);
    summary.textContent=line===0?t('Comparing the examples','比较参考字符'):
      line===1?t('Fitting class ','拟合类别 ')+two(last.fit)+' / 20':
      line===2?t('Calibrating the scores','校准得分'):
      line===3?t('Building the ten views','生成十个视图'):
      line<14?t('View ','视图 ')+(state.i+1)+' / 10 · '+t('Dictionary ','字典 ')+(state.branch+1)+' · '+(state.mirror?t('Mirror','镜像'):t('Original','正向')):
      line===14?t('Normalizing 163,840 features','归一化 163,840 维特征'):
      line===15?t('Comparing all twenty examples','比较全部 20 个示例'):
      t('Scoring class ','计算类别得分 ')+two(last.j??19)+' / 20';
    $('.fcv-tally').textContent=t('Patches · ','已处理图块 · ')+state.count.toLocaleString('en-US');
    if(last.done)results(last.order);
    paint();controls();
  }
  function pause(){playing=false;clearTimeout(timer);controls()}
  function advance(single=false){
    if(signal.aborted||!ready||done||busy||failed)return;
    if(!single&&(document.hidden||document.querySelector('dialog[open]'))){timer=setTimeout(()=>advance(),250);return}
    pin=-1;
    if(held.length){
      update(held.splice(0,single?1:held.length));
      if(playing)timer=setTimeout(()=>advance(),0);
      return;
    }
    busy=true;
    const request={job,single:single||$('.speed select').value==='80'};
    state.manual=single;
    if(first){request.pixels=images.tests[current].pixels;first=false}
    worker.postMessage(request);
    if(single)controls();
  }
  function reset(autoplay){
    clearTimeout(timer);job++;held=[];stepQueued=false;first=true;busy=false;done=false;pin=-1;playing=autoplay;

    trace={seq:1,label:t('Query ','测试 ')+two(current),ops:[],visited:[],complete:false};
    state={trace,values:[],line:-1,i:0,count:0,branch:0,mirror:0,scores:[]};
    delete main.dataset.top;input.value=current;
    $('.fcv-error').textContent=t('Try query ','试试第 ')+two(current===0?2:0)+t('',' 题');
    $('.om-previews').hidden=false;$('.om-verdict').hidden=true;
    for(const c of cards){c.className='';c.querySelector('output').textContent=''}
    for(const v of maps)v.getContext('2d').clearRect(0,0,v.width,v.height);
    summary.textContent=ready?t('Ready to match','等待匹配'):t('Checking the data…','正在校验数据…');
    $('.om-body progress').value=0;
    $('.fcv-tally').textContent=t('Episode 1 · 20 classes','第 1 轮 · 20 类');
    if(images)raster(photo,images.tests[current].pixels,105);
    paint();controls();
    if(autoplay)advance();
  }
  function choose(id){
    if(!Number.isInteger(id)||id<0||id>19||id===current)return;
    current=id;
    const url=new URL(location.href);url.searchParams.set('glyph',current);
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
        const delayMs=state.line===1?40:state.line===16?70:[3,14,15].includes(state.line)?180:0;
        timer=setTimeout(()=>advance(),delay<0?0:Math.max(delay,delayMs));
      }
    };
    try{
      [images,answers]=await Promise.all([load('episodes.zip',signal).then(episode),load('pred.npz',signal)]);
      if(signal.aborted||failed)return;
      cards.forEach((c,i)=>{c.querySelector('canvas')?.remove();c.prepend(images.training[i].canvas)});
      raster(photo,images.tests[current].pixels,105);
      summary.textContent=t('Loading the two dictionaries…','正在加载两套字典…');
      worker.postMessage({init:true});
    }catch(e){failure(e.message)}
  }
  input.onchange=()=>choose(Number(input.value));
  $('.fcv-error').onclick=()=>choose(current===0?2:0);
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
  const n=Number(new URL(location.href).searchParams.get('glyph')??2);
  current=Number.isInteger(n)&&n>=0&&n<20?n:2;
  boot();setMode('trace');
}
