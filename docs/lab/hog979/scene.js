import {hero,chart,tiles,matrix,detail,arrows,coord,clamp,peak} from './paint.js';
import {number} from './inspect.js';
import {drawing,openImage} from '../ftlc/input.js';
import {misses} from './misses.js';

const flag=(node,value)=>node.setAttribute('aria-pressed',String(value));
const eight=[7,0,1,3,4,8,11,902];
const tag=n=>'#'+String(n).padStart(4,'0');
const wi=f=>288*f.cls+36*f.angle+f.cell;
const locationName=f=>'['+(f.cell/6|0)+','+f.cell%6+']';
const decode=w=>({cls:w/288|0,angle:(w%288)/36|0,cell:w%36});
const describe=(bytes)=>{
  const start=bytes.indexOf(34)+1,offsets=[];
  for(let i=start;i<bytes.length&&bytes[i]!==34;i++){
    const k=i;
    if(bytes[i]===92)i++;
    offsets.push([k,i]);
  }
  if(offsets.length!==576)throw Error('Invalid packed literal');
  return offsets;
};
function picker(node,max,take,move,click){
  node.setAttribute('aria-valuemax',max);
  node.onclick=e=>click(...coord(e,node));
  node.onkeydown=e=>{
    const b={ArrowLeft:-1,ArrowRight:1,ArrowUp:-move,ArrowDown:move,Home:-max,End:max}[e.key];
    if(b===undefined)return;
    e.preventDefault();take(clamp(+node.getAttribute('aria-valuenow')+b,0,max));
  };
}
function fillNumber(input,read,set){
  input.onchange=()=>{
    if(input.validity.valid&&Number.isInteger(input.valueAsNumber))set(input.valueAsNumber);
    input.value=read();
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();if(input.reportValidity())input.blur()}
    if(e.key==='Escape'){input.value=read();input.blur()}
  };
}

export function scene({$,all,t,signal,pause,go,start,bytes,editing}){
  const tabs=[$('.hg-trace'),$('.hg-params'),$('.hg-write')],panes=all('[data-page]');
  const slot=$('.hg-slot'),index=$('.hg-index'),angleButtons=all('.hg-tile'),trits=all('.hg-trit');
  const ink=$('.hg-ink'),art=$('.hg-chart'),atlas=$('.hg-matrix'),zoom=$('.hg-detail');
  const raw=$('.hg-raw'),scores=$('.hg-scores'),verdict=$('.hg-answer');
  const focus={raw:false,cell:15,angle:1,cls:0};
  const scoreButtons=Array.from({length:10},(_,k)=>{
    const el=document.createElement('button');scores.append(el);
    el.innerHTML=`<b>${k}</b><span><i></i></span><output></output>`;
    el.onclick=()=>change({cls:k});return el;
  });
  let offsets,sample,idx,data,state,key,pen,examples=[],book=false,page=0,prior;
  const val=(cls,text)=>$(cls).textContent=text;
  const pix=k=>data.images.slice(k*784,(k+1)*784);
  function show(next){
    if(page===1&&next!==1)bytes(null);
    if(page!==next&&(page===2||next===2))editing(next===2);
    page=next;panes.forEach((pane,j)=>pane.hidden=next!==j);tabs.forEach((b,i)=>flag(b,next===i));
  }
  function change(fields){
    pause();Object.assign(focus,fields);repaint();
  }
  function pick(sampleInfo,auto=true){
    tabs[0].disabled=tabs[1].disabled=false;sample=sampleInfo;prior=null;book=false;show(0);
    Object.assign(focus,{raw:false,cell:15,angle:1,cls:0});
    if(sample.kind==='test')idx=sample.index;
    index.value=sample.kind==='test'?idx:'';
    index.placeholder='—';
    const u=new URL(location.href);
    if(sample.kind==='test'&&idx!==7)u.searchParams.set('hogIndex',idx);
    else u.searchParams.delete('hogIndex');
    history.replaceState(null,'',u);
    start(sample,auto);
  }
  function run(k,auto=true){pick({pixels:pix(k),kind:'test',index:k},auto)}
  const pad=drawing($('.hg-pad'),pixels=>{pen=pixels;$('.hg-apply').disabled=!pixels});
  const file=$('.hg-file');
  $('.hg-apply').disabled=true;
  $('.hg-apply').onclick=()=>{if(pen)pick({kind:'pad',pixels:pen})};
  $('.hg-clear').onclick=()=>pad.erase(false);$('.hg-undo').onclick=()=>pad.erase(true);
  $('.hg-open').onclick=()=>file.click();
  file.onchange=async()=>{
    const selection=file.files[0];file.value='';
    if(!selection)return;
    try{
      const item=await openImage(selection);
      if(!signal.aborted&&page===2)pick({kind:'file',pixels:item.pixels});
    }catch{val('.hg-fault',t('Choose a clear single digit in a PNG or JPEG up to 5 MB.','请选择不超过 5 MB 的 PNG 或 JPEG 单个清晰数字。'))}
  };
  $('.hg-prev').onclick=()=>run((idx+9999)%10000);
  $('.hg-next').onclick=()=>run((idx+1)%10000);
  $('.hg-miss').onclick=()=>run(misses.find(k=>k>idx)??misses[0]);
  fillNumber(index,()=>sample?.kind==='test'?idx:'',k=>run(k));
  fillNumber(slot,()=>wi(focus),w=>change(decode(w)));
  tabs.forEach((b,i)=>b.onclick=()=>{
    pause();val('.hg-fault','');book=false;
    if(i===1&&!state.weights){show(0);book=true;go('weights');return}
    show(i);repaint();
  });
  raw.onclick=()=>change({raw:!focus.raw});
  angleButtons.forEach((b,i)=>b.onclick=()=>{
    if(state.compass)change({angle:i});
    else if(examples[i])run(examples[i].index);
  });
  trits.forEach((b,j)=>b.onclick=()=>change(decode(wi(focus)%576+j*576)));
  const select=cell=>change({cell,raw:false});
  picker(ink,35,i=>{if(state.window)select(i)},6,(x,y)=>{
    const q=v=>clamp(Math.round((v*28-4.5)/3.8),0,5);
    if(state.window)select(6*q(y)+q(x));
  });
  picker(atlas,79,k=>change({angle:k%8,cls:k/8|0}),8,(x,y)=>{
    const angle=clamp(Math.floor((x*574-58)/64),0,7);
    const cls=clamp(Math.floor((y*700-54)/64),0,9);
    change({angle,cls});
  });
  picker(zoom,35,select,6,(x,y)=>select((x*6|0)+6*(y*6|0)));
  art.onclick=e=>{
    const [x,y]=coord(e,art);
    if(key==='hist'||key==='features')change({angle:x*8|0});
    else if(key==='total')select((x*6|0)+6*(y*6|0));
  };
  $('.hg-address').onclick=()=>bytes(offsets[wi(focus)%576],true);
  function drawWeights(d){
    const w=wi(focus),i=w%576,place=w/576|0,byte=d.packed[i],power=d.radix[place];
    const learn=d.weights[w]-1,feature=d.features?.[w%288];
    const [a,b]=offsets[i];
    bytes([a,b]);
    if(document.activeElement!==slot)slot.value=w;
    matrix(atlas,d,focus);detail(zoom,d,focus);
    atlas.setAttribute('aria-valuenow',focus.cls*8+focus.angle);
    atlas.setAttribute('aria-valuetext',focus.cls+' · '+arrows[focus.angle]);
    zoom.setAttribute('aria-valuenow',focus.cell);
    val('.hg-address',t('File','源码')+' ['+a+(a!==b?'…'+b:'')+']');
    val('.hg-code','ord['+i+'] = '+byte+' · 0x'+byte.toString(16).padStart(2,'0'));
    val('.hg-w-caption',t('Digit ','数字 ')+focus.cls+' · '+arrows[focus.angle]+' '+locationName(focus));
    val('.hg-fit',t('At training','训练值')+' '+(learn>0?'+':'')+learn);
    val('.hg-product',feature==null?t('Feature pending','待计算特征'):
      feature.toFixed(4)+' × '+d.weights[w]+' = '+(feature*d.weights[w]).toFixed(4));
    trits.forEach((b,j)=>{
      const z=j*576+i,k=z/288|0;
      flag(b,j===place);
      b.innerHTML=`<small>${t('Digit','数字')} ${k}</small><span>3<sup>${j}</sup>  ·  <b>${d.trits[z]}</b></span>`;
    });
    val('.hg-formula','W['+w+'] = '+byte+' // '+power+' % 3 = '+d.weights[w]);
  }
  function drawScores(d){
    const lo=Math.min(...d.scores),hi=Math.max(...d.scores);
    const order=Array.from(d.scores.keys()).sort((a,b)=>d.scores[b]-d.scores[a]);
    scoreButtons.forEach((node,j)=>{
      node.querySelector('output').textContent=d.scores[j].toFixed(3);
      node.querySelector('i').style.width=((d.scores[j]-lo)/(hi-lo||1)*100)+'%';
      node.classList.toggle('hg-best',d.winner?.[0]===j);
      flag(node,!!d.winner&&focus.cls===j);
    });
    val('.hg-chart-label',t('Scores','类别分数'));
    val('.hg-units',t('Min ','基线 ')+lo.toFixed(2));
    val('.hg-chart-info',d.winner?order[0]+' − '+order[1]+' · Δ '+(hi-d.scores[order[1]]).toFixed(4):'10 × 288');
  }
  function drawViews(d){
    const source=sample.kind==='test'?tag(sample.index):sample.kind==='file'?t('File','本机图片'):t('Ink','手写');
    const showRaw=focus.raw||!d.warp;
    val('.hg-img-label',source+' · '+(showRaw?t('Input','输入'):t('Aligned','矫斜后')));
    raw.hidden=!d.warp;raw.textContent=focus.raw?t('Align','矫正'):t('Raw','原图');
    ink.setAttribute('aria-valuenow',focus.cell);ink.tabIndex=d.window?0:-1;
    ink.classList.toggle('hg-active',!!d.window);
    hero(ink,d,focus);
    const moments=d.slope?'s = '+d.slope[0].toFixed(4):'28 × 28';
    val('.hg-ink-info',!d.window||focus.raw?moments:t('Window ','窗口 ')+locationName(focus)+' · '+arrows[focus.angle]);
    scores.hidden=!d.scores;art.hidden=!!d.scores;
    art.classList.toggle('hg-active',['hist','total','features'].includes(key));
    if(d.scores)drawScores(d);
    else{
      chart(art,d,key,focus);
      const captions={
        input:[t('Ink by row','各行笔迹'),'Σx X'],axis:[t('Row axis','行坐标'),'A'],
        xy:[t('Cross term','横纵乘积'),'x·y·X'],yy:[t('Row energy','纵向平方'),'y²·X'],
        slope:[t('Row shifts','行偏移'),'Δx'],warp:[t('Raw + shift','原图与偏移'),'Δx'],
        grad:[t('Gradient','梯度'),'gy · gx'],window:[t('Gaussian','高斯窗口'),'R × R'],
        compass:[t('Directions','方向'),'π/4'],project:[t('Projection','投影'),arrows[focus.angle]],
        clip:[t('Rising edges','亮度上升'),arrows[focus.angle]],cube:[t('Cubed','立方'),arrows[focus.angle]],
        vertical:[t('Pooled rows','按行汇总'),'6 × 28'],hist:[t('Histogram','局部直方图'),'H'],
        packed:[t('Codes','字符编码'),'576'],radix:[t('Divisors','位权'),'3⁰…3⁴'],
        trits:[t('Ternary digits','三进制位'),'5 × 576'],weights:[t('Weights','权重'),'10 × 288'],
        total:[t('Total','窗口总和'),'6 × 6'],features:[t('Local features','局部特征'),'F']
      };
      const [name,unit]=captions[key];
      val('.hg-chart-label',name);val('.hg-units',unit);
      const row={input:'Σ X = '+d.input.reduce((x,y)=>x+y,0),
        axis:'−13.5 … +13.5',grad:t('− falling   + rising','− 减小   + 增大'),
        warp:'s = '+number(d.slope?.[0]),window:'exp(−(δ / 2.7)²)',
        compass:'θ = '+focus.angle*45+'°',radix:'1 · 3 · 9 · 27 · 81',
        packed:t('576 characters','576 个字符'),weights:t('Inspect weights','查看权重'),
        trits:'0 · 1 · 2',hist:locationName(focus),features:locationName(focus),
        total:'Σ = '+number(d.total?.[focus.cell])};
      val('.hg-chart-info',row[key]||(d[key].length===1?number(d[key][0]):'max |v| = '+number(peak(d[key]))));
    }
    tiles(angleButtons,d,key,focus,examples);
    angleButtons.forEach((node,i)=>{
      const title=d.compass?t('Direction ','方向 ')+i+' · '+(i*45)+'°':t('Run image ','运行图像 ')+tag(examples[i]?.index??0);
      node.title=node.ariaLabel=title;
    });
    val('.hg-map-label',!d.compass?t('Try an image','换一张试试'):d.features?t('288 features','288 个特征'):
      d.hist?t('36 windows','36 个窗口'):t('Eight directions','八个方向'));
    const k=focus.angle*36+focus.cell,feat=d.features?.[k];
    const text=feat!=null?'F['+k+'] '+feat.toFixed(4)+(d.scores?' × '+d.weights[wi(focus)]+' → '+(feat*d.weights[wi(focus)]).toFixed(4):''):
      d.hist?'H['+k+'] '+number(d.hist[k]):d.compass?'θ = '+focus.angle*45+'°':'MNIST · 10,000';
    val('.hg-bin',text);
    const tip=key==='return'?t('Select a score, a window and an arrow to inspect one contribution.','点选类别、窗口和箭头，查看一个特征的贡献。'):
      d.hist?t('Select a window on the digit and a direction below it.','点选图中的窗口和下方的方向。'):
      d.compass?t('Choose an arrow to follow a direction.','点选箭头，追踪一个梯度方向。'):
      t('Follow the highlighted expression or select a step in the program.','跟随高亮的表达式，或在程序中点选一步。');
    val('.hg-hint',tip);
  }
  function repaint(){
    if(!sample||!state)return;
    if(page===1&&!state.weights)show(0);
    const result=state.return?.[0],label=sample.kind==='test'&&result!=null?data.labels[sample.index]:null;
    verdict.textContent=page===2?'':result==null?'f → …':'f → '+result+(label==null?'':result===label?'  ✓':' · '+t('label ','标签 ')+label);
    verdict.classList.toggle('hg-wrong',label!=null&&label!==result);
    if(page===1)drawWeights(state);
    if(page===0)drawViews(state);
  }
  function paint(history){
    state=Object.fromEntries(history.map(e=>[e.key,e.values]));
    key=history.at(-1)?.key||'input';state.input??=sample?.pixels;
    if(state.winner&&prior!==state.winner)focus.cls=state.winner[0];
    if(!state.winner&&prior)focus.cls=0;
    prior=state.winner;
    if(page===2)return;
    if(book&&state.weights){show(1);book=false}
    repaint();
  }
  function ready(info,set,startIndex,auto){
    offsets=describe(info.bytes);data=set;idx=startIndex;
    if(data){
      examples=eight.map(index=>({index,pixels:pix(index)}));
      run(startIndex,auto);
    }else{
      $('.hg-nav').hidden=true;
      tabs[0].disabled=tabs[1].disabled=true;
      show(2);
      val('.hg-fault',t('MNIST download failed. Try your own digit or reload to retry.',
        'MNIST 下载失败。可自行手写或刷新重试。'));
    }
  }
  return {ready,paint};
}
