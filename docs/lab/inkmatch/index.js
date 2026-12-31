import {view,tag} from '../program-view/view.js?v=inkmatch1';
import {index,project,local} from './assets.js';
import {program as makeProgram} from './program.js';
import {pixels,field,pencil} from './plot.js';
import {models,names,explain,terms,sign,label} from './scores.js';

const id='inkmatch';
const lane=(e,t)=>['',t('Local A','局部 A'),t('Local B','局部 B'),t('Polynomial A','多项式 A'),t('Polynomial B','多项式 B')][e?.lane||0];

function settings(labels){
  const p=new URLSearchParams(location.search),s=p.get('split');
  const suite=Object.hasOwn(labels,s)?s:'fresh';
  const position=(k,n)=>{const index=Number(p.get(k))-1;return Number.isInteger(index)&&index>=0&&index<n?index:0};
  return {suite,arm:p.get('pow')==='arm64',episode:position('episode',labels[suite].length),item:position('item',20),
    model:Math.max(0,models.indexOf(p.get('metric')))};
}
function update(c,model){
  const url=new URL(location.href);
  for(const [k,v] of Object.entries({split:c.suite,episode:c.episode+1,item:c.item+1,metric:models[model]}))
    url.searchParams.set(k,v);
  if(c.arm)url.searchParams.set('pow','arm64');else url.searchParams.delete('pow');
  url.hash=id;
  history.replaceState(null,'',url);
}

function header(t){
  return '<span class="im-title"></span><select class="im-suite" aria-label="'+t('Image set','测试集')+'" disabled>'+
    '<option value="fresh">'+t('Fresh · 1,880','留出 · 1,880')+'</option>'+
    '<option value="official">'+t('Original · 400','原始 · 400')+'</option>'+
    '<option value="expanded">'+t('Resampled · 3,200','重抽 · 3,200')+'</option></select>'+
    '<select class="im-method" aria-label="'+t('Scoring method','计分方式')+'" disabled>'+
    '<option value="0">Pocket · 8 B</option><option value="1">Full · 544 B</option><option value="2">Lite</option></select>';
}
function markup(t){
  return '<div class="im-body">'+
    '<div class="im-choose"><select class="im-episode" disabled aria-label="'+t('Episode and alphabet','组号与字母表')+'"></select>'+
    '<select class="im-item" disabled aria-label="'+t('Query number','待识别图编号')+'"></select>'+
    '<button class="im-next" disabled title="'+t('Next query','下一题')+'">→</button>'+
    '<button class="im-miss" disabled title="'+t('Next published error for this method','本方法在原表中的下一道错题')+'">'+t('Error case','原表错例')+'</button>'+
    '<button class="im-pencil" disabled>'+t('Draw','书写')+'</button></div>'+
    '<div class="im-power"><span>'+t('Scale','尺度')+'</span>'+
      '<button class="im-numpy" disabled>NumPy</button><button class="im-arm" disabled>Arm64</button>'+
      '<output></output><button class="im-why" type="button" disabled></button></div>'+
    '<div class="im-hero">'+
      '<div class="im-card"><span class="im-query-tag">'+t('Query','待识别图')+'</span><canvas class="im-query"></canvas><span class="im-status"></span></div>'+
      '<div class="im-preview"><canvas class="im-field" aria-label="'+t('Measured alignment of stroke sites','采样点的实际匹配结果')+'"></canvas><span class="im-point" hidden></span>'+
        '<div class="im-legend"><span>'+t('Query','输入')+'</span><button class="im-reverse" type="button" disabled title="'+t('Swap deformation direction','交换形变方向')+'">⟶</button><span>'+t('Ref','参考')+'</span></div></div>'+
      '<div class="im-card"><span class="im-ref-tag"></span><canvas class="im-ref"></canvas><span class="im-cost"></span></div>'+
    '</div>'+
    '<div class="im-result"><b></b><output></output></div>'+
    '<div class="im-tiles" aria-label="'+t('Twenty references, lower costs rank first','20 张参考图，代价越低越好')+'"></div>'+
    '<div class="im-toolbar"><button class="im-lines" aria-pressed="false">'+t('By line','逐行')+'</button>'+
      '<button class="im-inspect" disabled>'+t('Fit','看形变')+'</button>'+
      '<button class="im-score" disabled>'+t('Scores','代价')+'</button>'+
      '<button class="im-coeff" disabled>'+t('Weights','系数')+'</button>'+
      '<button class="im-fast" disabled>'+t('Next pair','下一组')+'</button></div>'+
    '<section class="im-overlay" hidden><header><b></b><button class="im-back">'+t('Back','返回')+' ×</button></header>'+
      '<div class="im-detail"></div>'+
      '<div class="im-input" hidden><canvas aria-label="'+t('Draw a shape in black','用黑色笔画书写字形')+'"></canvas>'+
      '<aside><span></span><canvas></canvas><p></p><button class="im-erase">'+t('Erase','清空')+'</button> '+
      '<button class="im-use">'+t('Match','识别')+'</button></aside></div></section>'+
    '</div>';
}

function bind(api,labels,note){
  const {$,t,signal,bench}=api;
  const config=settings(labels);
  const standard=$('.im-numpy'),profile=$('.im-arm');
  const suite=$('.im-suite'),episode=$('.im-episode'),item=$('.im-item'),method=$('.im-method');
  const next=$('.im-next'),mistake=$('.im-miss'),draw=$('.im-pencil');
  const query=$('.im-query'),ref=$('.im-ref'),fig=$('.im-field');
  const result=$('.im-result b'),status=$('.im-result output');
  const reverse=$('.im-reverse'),fast=$('.im-fast'),lines=$('.im-lines'),fit=$('.im-inspect');
  const overlay=$('.im-overlay'),details=$('.im-detail'),input=$('.im-input'),use=$('.im-use');
  const plot=field(fig,$('.im-point'),signal,t);
  const sketch=pencil($('.im-input>canvas'),()=>use.disabled=false,signal);
  let recovery,ask=0;
  let model=config.model,selected=0,flipped=false,slow=false,current,state,focus,displayed;
  let visits=[],before=[],last=[],sources,pane='',gallery,ready=false;
  const record=()=>labels[current.suite][current.episode];
  $('.im-title').replaceWith(api.digitPicker(id));
  const tiles=Array.from({length:20},(_,i)=>{
    const root=tag($('.im-tiles'),'button','im-tile');
    root.type='button';
    const img=tag(root,'canvas',''),num=tag(root,'b','',String(i+1));
    const score=tag(root,'span',''),bar=tag(root,'i','');
    root.onclick=()=>{
      if(!displayed?.images)return;
      api.pause();
      selected=i;
      if(!displayed.reviewed&&i!==focus?.pair)inspect(i);
      else repaint();
    };
    return {root,img,num,score,bar};
  });
  function move(c,autoplay=true){
    if(!ready)return;
    c={arm:current?.arm??config.arm,...c};
    api.pause();api.note(note);close();update(c,model);api.start(c,autoplay);
  }
  function go(step){
    const size=labels[current.suite].length*20;
    const k=(20*current.episode+current.item+step+size)%size;
    move({suite:current.suite,episode:Math.floor(k/20),item:k%20});
  }
  function close(){
    overlay.hidden=true;pane='';input.hidden=true;details.hidden=false;
  }
  function jump(k){
    api.pause();
    const seek=$('.rv-seek');
    seek.value=k;seek.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function inspect(i){
    if(last[i]!=null)jump(last[i]);
    else api.forwardTo(e=>e.pair===i&&e.kind==='residual'&&e.lane===3&&e.pass===6);
  }
  function choose(c){
    recovery?.close();recovery=null;ask++;
    bench.dataset.archive='';
    current=c;selected=0;displayed=null;gallery=null;focus=undefined;
    state={pairs:[],fits:[]};visits=[];before=[];last=[];close();
    if(suite.value!==c.suite||!episode.options.length||episode.dataset.kind!==c.suite){
      episode.replaceChildren();
      labels[c.suite].forEach(([alpha],n)=>episode.add(new Option((n+1)+' · '+alpha.replaceAll('_',' '),n)));
      episode.dataset.kind=c.suite;
    }
    suite.value=c.suite;episode.value=c.episode;item.value=c.item;method.value=model;
    episode.title=episode.selectedOptions[0].text;
    bench.dataset.set=c.suite;bench.dataset.episode=c.episode+1;bench.dataset.item=c.item+1;
    bench.dataset.pow=c.arm?'arm64':'numpy';
    standard.setAttribute('aria-pressed',String(!c.arm));
    profile.setAttribute('aria-pressed',String(c.arm));
    $('.im-why').textContent=c.arm?t('832 B table ↗','832 B 幂表 ↗'):t('Powers ↗','幂运算 ↗');
    standard.title=t('Use the original NumPy powers.','使用原版 NumPy 幂运算。');
    profile.title=t('Rerun with all 208 Arm64 power values. The 832 B arithmetic table is separate from the fitted weights.',
      '以 208 个 Arm64 幂值重算。832 字节算术表与拟合系数分开计。');
    bench.dataset.input=c.drawing?'canvas':'Omniglot';
    $('.im-query-tag').textContent=c.drawing?t('Drawing','手写'):t('Query ','待识别图 ')+(c.item+1);
    for(const el of [query,ref,...tiles.map(x=>x.img)])el.width=el.height=105;
  }
  function remember(e){
    const next={...state},v=e.number;
    if(e.images){
      next.images=e.images;next.paths=e.paths;
      bench.dataset.archive=e.archive;
      api.note(e.archive==='file'?t('Verified a local Omniglot ZIP. ','已核对本机的 Omniglot 原始压缩包。')+note:note);
    }
    if(['skeleton','scale','normalize','samples','gallery','glyph','context','features','metric',
       'nibbles','signed','weights','pocket','full','lite','winners','gap'].includes(e.kind))next[e.kind]=v;
    if(e.kind==='review'){next.reviewed=true;next.keep=v}
    if(e.u){
      next.fits=state.fits.slice();
      next.fits[e.pair]={u:e.u,v:e.v,pass:e.pass,lane:e.lane,kind:e.kind,number:v};
    }
    if(e.kind==='pair'){
      next.pairs=state.pairs.slice();next.pairs[e.pair]=v;
      // The default alignment after a pair is its measured channel 56.
      next.fits=state.fits.slice();
      next.fits[e.pair]=visits[last[e.pair]].state.fits[e.pair];
    }
    if(e.kind==='gaps')before[e.pair]=visits.length;
    if(e.kind==='residual'&&e.lane===3&&e.pass===6)last[e.pair]=visits.length;
    e.index=visits.length;
    // The visual snapshot only contains values available at this visit.
    e.state=state=next;visits.push(e);
  }
  function resultText(s){
    const title=names[model];
    const win=s.winners?.[model],truth=current.drawing?null:record()[1][current.item];
    const stage=focus?.kind;
    result.removeAttribute('data-hit');
    if(!focus)return [record()[0].replaceAll('_',' '),t('Loading images…','载入字形…')];
    if(s.reviewed){
      const a=title+' '+label(win);
      const b=truth===null?t('Drawing','手写'):(win===truth?t('Correct','正确'):t('True ','答案 ')+label(truth));
      if(truth!==null)result.dataset.hit=String(win===truth);
      return [a+' · '+b,model===0?(s.keep?t('Keep ','保留 '):t('Review ','复核 '))+'Δ '+s.gap.toFixed(3):
        t('Cost ','代价 ')+sign(s[models[model]][win])];
    }
    if(win!=null)return [title+' '+label(win),s.gap==null?t('Lowest cost','最低代价'):'Pocket Δ '+sign(s.gap)];
    if(focus.pair>=0){
      const n=label(focus.pair),p=s.fits[focus.pair];
      if(p){
        const msg=lane(p,t)+' · '+p.pass;
        return [msg,n+' · '+(p.kind==='residual'||p.kind==='nearest'?sign(p.number[0]):t('updated','已更新'))];
      }
      return [n+' / 20',t('Before alignment','形变前')];
    }
    if(s.signed||s.metric)return [t('Scoring','计分'),models.includes(stage)?names[models.indexOf(stage)]:t('20 candidates','20 个候选')];
    if(s.context)return [t('Reference context','参考图基线'),t('19 neighbours','每张 19 个邻居')];
    if(s.gallery)return [t('Pairing references','比较参考图'),'20 × 20'];
    if(s.samples)return [t('Query features','待识别图特征'),'88 × '+(s.glyph?'78':'2')];
    if(s.scale)return [t('Scale factors','尺度因子'),s.scale[1].map(x=>x.toFixed(6)).join(' · ')];
    if(s.skeleton)return [t('Stroke skeleton','笔画骨架'),s.skeleton.length+t(' pixels',' 像素')];
    return [record()[0].replaceAll('_',' '),t('1 query · 20 references','1 张输入 · 20 张参考图')];
  }
  function repaint(){
    if(!current)return;
    const s=displayed||{pairs:[],fits:[]};
    const costs=s[models[model]],win=s.winners?.[model];
    const truth=s.reviewed&&!current.drawing?record()[1][current.item]:-1;
    const a=costs?Math.min(...costs):0,b=costs?Math.max(...costs):1;
    const show=Boolean(s.images),changed=gallery!==s.images;
    bench.dataset.line=focus?.pos||'';bench.dataset.pair=focus?.pair>=0?focus.pair+1:'';
    bench.dataset.selected=selected+1;bench.dataset.metric=models[model];
    bench.dataset.operation=focus?.kind||'';bench.dataset.decided=String(!!s.reviewed);
    bench.dataset.answer=truth===-1?'':truth+1;
    bench.dataset.winner=win==null?'':win+1;
    bench.dataset.flag=s.reviewed?String(!s.keep):'';
    if(show){
      if(changed)pixels(query,s.images,20);
      pixels(ref,s.images,selected);
      query.title=s.paths[20]||t('Your drawing','本地手写');
      ref.title=s.paths[selected];
    }
    for(let i=0;i<20;i++){
      const {root,img,score,bar}=tiles[i];
      if(show&&changed)pixels(img,s.images,i);
      root.disabled=!show;
      root.dataset.known=String(Boolean(s.pairs[i]||s.fits[i]||costs));
      root.dataset.active=String(i===selected);
      root.dataset.tried=String(focus?.pair===i);
      root.dataset.win=String(win===i);
      root.dataset.truth=String(i===truth);
      const value=costs?.[i];
      root.title=label(i)+(value==null?'':' · '+value)+(i===truth?t(' · answer',' · 答案'):'');
      root.ariaLabel=(t('Reference ','参考图 ')+root.title)+(i===win?t(' · predicted',' · 预测'):'');
      root.setAttribute('aria-pressed',String(i===selected));
      score.textContent=value==null?'':value.toFixed(model===2?4:2);
      bar.style.width=value!=null?Math.max(.02,1-(value-a)/(b-a||1))*100+'%':'0';
    }
    gallery=s.images;
    const extent=$('.im-power output');
    extent.textContent=s.scale?s.scale[1].map(n=>n.toFixed(6)).join(' × '):'';
    extent.title=s.scale?s.scale[0].join(' × ')+' → '+s.scale[1].join(' × '):'';
    $('.im-ref-tag').textContent=t('Ref ','参考 ')+label(selected);
    $('.im-status').textContent=s.glyph?t('88 sites','88 个点'):s.skeleton?s.skeleton.length+' px':'105²';
    $('.im-cost').textContent=costs?sign(costs[selected]):s.fits[selected]?lane(s.fits[selected],t):'—';
    $('.im-cost').title=costs?String(costs[selected]):'';
    [result.textContent,status.textContent]=resultText(s);
    const drawing=Boolean(s.images);
    draw.disabled=!drawing;reverse.disabled=!s.gallery;
    for(const el of [fit,$('.im-why'),$('.im-score'),$('.im-coeff')])el.disabled=!drawing;
    const atFit=focus?.kind==='residual'&&focus?.index===last[selected];
    fit.textContent=(atFit?t('Start ','原形 '):t('Fit ','形变 '))+label(selected);
    fit.title=atFit?t('Revisit this pair before fitting','看这对字形在拟合前的位置'):
      t('Inspect the final polynomial residual of this pair','看这对图的第一种多项式拟合后的残差');
    const size=$('.program-size');
    size.textContent=['8 B','544 B',t('No weights','无系数')][model];
    size.title=t('Fitted coefficients only. Excludes the program and reference images.',
      '只计算拟合系数，不含程序和参考图。');
    fast.disabled=!drawing||!!s.reviewed;
    fast.textContent=s.pairs[19]?t('Decide','出结果'):t('Next pair','下一对');
    plot(s,selected,flipped);
    if(pane==='terms')terms(details,s,model,selected,t);
    if(pane==='scores')board(s);
  }
  function board(s){
    details.replaceChildren();
    tag(details,'p','',t('Lower costs win. Compare ranks across columns, since the three scales differ.',
      '每列独立选择最低代价。三种分数尺度不同，横向比较时请看名次。'));
    const table=tag(details,'table','');
    const head=tag(tag(table,'thead',''),'tr','');
    for(const name of [t('Ref','参考'),...names])tag(head,'th','',name);
    const body=tag(table,'tbody','');
    const scores=s[models[model]];
    const order=Array.from({length:20},(_,i)=>i);
    if(scores)order.sort((a,b)=>scores[a]-scores[b]);
    for(const k of order){
      const row=tag(body,'tr','');
      row.dataset.picked=String(k===selected);
      const truth=s.reviewed&&!current.drawing&&record()[1][current.item]===k;
      const open=tag(tag(row,'td',''),'button','',label(k)+(truth?' ✓':''));
      if(truth)open.title=t('Ground truth','数据集答案');
      open.onclick=()=>{close();tiles[k].root.click()};
      for(let m=0;m<3;m++){
        const cost=s[models[m]]?.[k];
        const td=tag(row,'td','',cost==null?'—':sign(cost));
        td.title=cost==null?'':String(cost);
        if(s.winners?.[m]===k)td.className='im-best';
      }
    }
  }
  // A read-only view of the whole platform arithmetic table. Opening it
  // never changes a prediction or supplies any data to the active worker.
  let fixture,serial=0;
  async function powerPanel(s){
    const ticket=++serial;
    details.replaceChildren();
    const p=tag(details,'p','',current.arm?
      t('Arm64 mode uses native 32-bit powers at line 25. The rest of the matcher still runs in this browser.',
        'Arm64 模式只在第 25 行使用原生单精度幂值。其余匹配仍由此浏览器计算。'):
      t('NumPy evaluates the two powers directly. The table below is inactive in this mode.',
        'NumPy 直接计算这两次幂。下方的表在此模式中不参与计算。'));
    if(s?.scale){
      const [span,value]=s.scale;
      tag(details,'code','im-span','size = ['+span.join(', ')+']');
      tag(details,'code','im-factors','scale = ['+value.join(', ')+']');
      if(!current.arm)tag(details,'code','im-delta','');
      tag(details,'p','',t('The query’s skeleton sets these spans. The next line applies the lower bound. Each reference also has its own scale. Tiny differences can change which sites are sampled.',
        '这里显示当前输入的骨架跨度和第 25 行的计算值。下一行还会设下限。每张参考图也有自己的尺度。微小的舍入差别可能改变选点。'));
    }
    const links=tag(details,'div','im-links');
    for(const [file,number,title] of [
      ['geometry.py',25,t('Original powers','原作幂运算')],
      ['bridge.py',sources['bridge.py'].text.split('\n').findIndex(x=>x.startsWith('def arm64_power('))+1,
        t('Arm64 lookup','Arm64 查表')]
    ]){
      const open=tag(links,'button','',title+' ↗');
      open.onclick=()=>{close();api.detail(file,number)};
    }
    const examples=tag(details,'div','im-example');
    for(const [suite,ep,q,title] of [
      ['fresh',13,8,t('Margin · Fresh 13/8','看分差 · 留出 13/8')],
      ['expanded',36,12,t('Choice · Resampled 36/12','看首选 · 重抽 36/12')]
    ]){
      const button=tag(examples,'button','',title+' →');
      button.title=t('Run Pocket on this query. Switch NumPy and Arm64 to compare.',
        '用 Pocket 重算这道题。切换 NumPy 和 Arm64 查看差异。');
      button.onclick=()=>{model=0;move({suite,episode:ep-1,item:q-1})};
    }
    tag(details,'p','',t('The 832 B arithmetic table covers all positive spans of a 105-pixel image. It was measured independently of the drawings. The model weights are separate.',
      '832 字节算术表覆盖 105 像素图像的所有正跨度，测量时不读取任何字形。模型系数另计。'));
    try{
      fixture??=local('powers.f32',signal);
      const bytes=await fixture;
      if(pane!=='powers'||ticket!==serial||signal.aborted)return;
      const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      if(s?.scale&&!current.arm){
        const [spans,scale]=s.scale;
        const at=(n,j)=>view.getFloat32(8*(n-1)+4*j,true);
        const factor=at(Math.max(...spans),1);
        const delta=spans.map((n,i)=>Math.fround(at(Math.max(n,1),0)*factor)-scale[i]);
        const row=details.querySelector('.im-delta');
        row.textContent='Arm64 − NumPy = ['+delta.map(x=>sign(x)).join(', ')+']';
        row.title=JSON.stringify(delta);
      }
      const table=tag(details,'table','im-domain'),head=tag(tag(table,'thead',''),'tr','');
      for(const name of [t('Span','跨度'),'n ** 0.55','n ** 0.45'])tag(head,'th','',name);
      const body=tag(table,'tbody','');
      for(let n=1;n<=104;n++){
        const row=tag(body,'tr','');
        tag(row,'td','',n);
        for(let k=0;k<2;k++){
          const v=view.getFloat32(8*(n-1)+4*k,true);
          const cell=tag(row,'td','',v.toPrecision(9));
          cell.title=String(v);
          if(current.arm&&s?.scale){
            const dimensions=s.scale[0].map(d=>Math.max(1,d));
            if(k===0?dimensions.includes(n):Math.max(...dimensions)===n)cell.className='im-best';
          }
        }
      }
    }catch(error){
      fixture=null;
      if(!signal.aborted&&pane==='powers')p.textContent=error.message;
    }
  }

  function popup(mode){
    if(!displayed?.images)return;
    api.pause();pane=mode;
    overlay.hidden=false;details.hidden=mode==='draw';input.hidden=mode!=='draw';
    details.scrollTop=0;
    $('.im-overlay header b').textContent=mode==='powers'?t('Scale calculation','尺度计算'):mode==='terms'?t('Terms and weights','特征与系数'):
      mode==='scores'?t('All candidate costs','全部候选代价'):t('Draw a query','书写待识别图');
    if(mode==='powers'){powerPanel(displayed);return}
    if(mode==='draw'){
      sketch.clear();use.disabled=true;
      pixels($('.im-input aside canvas'),displayed.images,selected);
      $('.im-input aside span').textContent=t('Ref ','参考 ')+label(selected);
      $('.im-input p').textContent=t('One black glyph. The drawing stays on this device.','写一个黑色字形。手写图只在本机处理。');
    }else repaint();
  }
  $('.im-why').onclick=()=>popup('powers');
  standard.onclick=()=>{if(current.arm)move({...current,arm:false})};
  profile.onclick=()=>{if(!current.arm)move({...current,arm:true})};
  $('.im-back').onclick=close;
  $('.im-erase').onclick=()=>{sketch.clear();use.disabled=true};
  use.onclick=()=>{
    const drawing=sketch.read();
    const count=drawing.reduce((n,x)=>n+(x<128),0);
    if(count<2||count>8820){
      $('.im-input p').textContent=t('Draw a longer line with some white space around it.','请画更长的线条并保留空白。');return;
    }
    move({...current,drawing});
  };
  for(let i=0;i<20;i++)item.add(new Option(t('Q','题 ')+(i+1),i));
  suite.onchange=()=>move({suite:suite.value,episode:0,item:0});
  episode.onchange=()=>move({suite:suite.value,episode:+episode.value,item:0});
  item.onchange=()=>move({suite:suite.value,episode:+episode.value,item:+item.value});
  next.onclick=()=>go(1);
  mistake.onclick=()=>{
    const sets=labels[current.suite],start=current.episode*20+current.item;
    for(let k=1;k<=sets.length*20;k++){
      const j=(start+k)%(sets.length*20);
      if(sets[Math.floor(j/20)][2][model].includes(j%20))return go(k);
    }
  };
  method.onchange=()=>{
    model=+method.value;
    if(displayed?.winners)selected=displayed.winners[model];
    update(current,model);repaint();
  };
  draw.onclick=()=>popup('draw');
  $('.im-score').onclick=()=>popup('scores');
  $('.im-coeff').onclick=()=>popup('terms');
  lines.onclick=()=>{slow=!slow;lines.setAttribute('aria-pressed',String(slow))};
  fit.onclick=()=>{
    if(focus?.kind==='residual'&&focus?.index===last[selected])jump(before[selected]);
    else inspect(selected);
  };
  fast.onclick=()=>{
    close();
    api.forwardTo(e=>e.kind==='pair'||e.last);
  };
  reverse.onclick=()=>{flipped=!flipped;reverse.textContent=flipped?'⟵':'⟶';repaint()};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!overlay.hidden){e.preventDefault();close()}
  },{signal});
  return {
    files(info){sources=info.files;return sources},
    statement(pos,path){
      // The optional encoder is compiled from this exact expression in
      // bridge.py. Original always shows the untouched author file.
      if(current.arm&&path==='geometry.py'&&pos===25)
        return 'scale = arm64_power(np.maximum(size, 1), 0.55) * arm64_power(size.max(), 0.45)';
      const end=path==='geometry.py'&&pos===102?113:path==='match.cpp'&&pos===278?280:0;
      if(!end)return;
      return sources[path].text.split('\n').slice(pos-1,end).map(s=>s.trim()).join(' ');
    },
    resume(){if(pane)close()},
    ready(){
      ready=true;
      for(const button of [suite,episode,item,method,next,mistake,standard,profile])button.disabled=false;
      return {suite:config.suite,episode:config.episode,item:config.item,arm:config.arm};
    },
    program(c){choose(c);return makeProgram(t,c.arm)},
    received:remember,
    value:e=>explain(e,t),
    paint(e){
      if(e!==focus){
        if(e?.pair>=0)selected=e.pair;
        else if(e?.state?.winners)selected=e.state.winners[model];
        else if(e?.kind==='pixels')selected=0;
      }
      displayed=e?.state;focus=e;repaint();
    },
    delay:()=>slow?220:focus?.pair===0?270:focus?.pair>=0?135:285,
    byLine:()=>slow,
    report(result){recovery?.report(result)},
    reject(why,c){
      if(c&&why.startsWith('Omniglot · ')){
        const ticket=++ask;
        import('./recover.js').then(({recover})=>{
          if(!signal.aborted&&ticket===ask)recovery=recover(api,c,ticket,why);
        }).catch(err=>{if(!signal.aborted&&ticket===ask)api.fail(err.message)});
        return true;
      }
      if(!c?.drawing||!why.includes('insufficient ink'))return false;
      queueMicrotask(()=>{
        if(signal.aborted)return;
        const {suite,episode,item,arm}=c;
        api.start({suite,episode,item,arm},false);
        api.note(t('The matcher needs at least two skeleton pixels. Draw again with a longer stroke.',
          '原程序要求至少两个骨架像素。请点“书写”，再画一条较长的线。'));
      });
      return true;
    }
  };
}

export async function mount(context){
  const {tr:t,signal}=context;
  const labels=await index('labels',signal);
  if(signal.aborted)return;
  const note=t('Compare one query with 20 Omniglot examples. Orange sites move toward the mint ones. Longer bars mean lower costs. Select a candidate and inspect its fit. Pocket flags gaps below 2. Arm64 uses a separate 832 B table for two powers.',
      '把 1 张输入与 20 张 Omniglot 参考图逐一比较。橙色点向绿色点对齐，条越长表示代价越低。选择候选，查看它的形变。Pocket 对分差小于 2 的结果提示复核。Arm64 另用 832 字节表核对两次幂运算。');
  view(context,{
    id,boot:{},style:new URL('./style.css',import.meta.url),
    top:header(t),html:markup(t),cycles:true,showInitial:true,followFiles:true,
    chunk:128,seekChunk:48,link:project,
    loading:t('Starting the Python and C++ matcher…','载入 Python 与 C++ 匹配程序…'),
    note,
    traceNote:t('The Python worker stops between candidate comparisons. Each C++ visit records a call or field during the actual comparison. Select a row to inspect it. Repeated calls on one path are counted together.',
      'Python 线程在候选比较之间暂停。C++ 行在实际计算时记录函数调用或位移场，点选即可回看。同一路径的重复调用合并计数。'),
    bind:api=>bind(api,labels,note)
  });
}
