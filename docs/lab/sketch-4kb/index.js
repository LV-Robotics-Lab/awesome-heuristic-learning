import {view} from '../program-view/view.js?v=step8';
import {verified} from '../upstream.js';
import {link,src,loop,source,testHash} from './pins.js';
import {measure,prefix,fractions} from './metrics.js';
import {program,sources,watch} from './guide.js';
import {sheet,thumbnail,scores,length,through} from './paper.js';

const id='sketch-4kb';
const human='https://github.com/googlecreativelab/quickdraw-dataset#license';
const license='https://creativecommons.org/licenses/by/4.0/';
function layout(t,records){
  return {
    id,style:new URL('style.css',import.meta.url),link:source,chunk:36,followFiles:true,
    bind:ui=>bind(ui,records),
    loading:t('Checking the original sketch program and drawing loop…','正在核验原作程序与逐笔续画循环…'),
    note:t('Arshia Afzal · The worker receives visible strokes only. Select a template to inspect its integers. Draw your own to refit after each added stroke. Distances compare shapes. The recognizer is not included.',
      'Arshia Afzal · 工作线程只收到可见笔迹。点模板检查整数参数。手绘模式每补一笔就重新匹配。距离衡量形状差异，网页未运行识别器。'),
    top:'<strong class="sk-title">'+t('Sketch 4 KB','草图补全')+'</strong>'+
      '<select class="sk-group" aria-label="'+t('Sample group, hidden from F','样例组，F 收不到类别')+'">'+
        '<option value="cat">'+t('Cat','猫')+'</option><option value="face">'+t('Face','人脸')+'</option>'+
        '<option value="bicycle">'+t('Bicycle','自行车')+'</option></select>'+
      '<div class="sk-sample"><button class="sk-back" aria-label="'+t('Previous sample','上一个样例')+'">‹</button>'+
        '<input type="number" min="1" max="250" value="1" aria-label="'+t('Test sample 1–250','测试样例 1–250')+'">'+
        '<button class="sk-forward" aria-label="'+t('Next sample','下一个样例')+'">›</button></div>'+
      '<span class="sk-personal" hidden>'+t('Your strokes · no label','手绘笔迹 · 无类别提示')+'</span>'+
      '<button class="sk-free">'+t('Draw','自己画')+'</button>',
    html:'<div class="sk-live">'+
      '<div class="sk-paper"><canvas class="sk-pad" aria-label="'+t('Visible drawing and the program’s current completion','可见笔迹及程序当前补全')+'"></canvas>'+
        '<div class="sk-empty">'+t('Draw the beginning of a sketch','画几笔，试试让程序接下去')+'</div>'+
        '<span class="sk-legend"></span></div>'+
      '<aside class="sk-side">'+
        '<button class="sk-figure" title="'+t('Inspect decoded stroke values','查看各笔已解码的值')+'"><span></span><canvas></canvas></button>'+
        '<div class="sk-stats"><p class="sk-progress"></p><canvas class="sk-scores" aria-label="'+t('Best fit per tested figure','各已试模板的最佳拟合')+'"></canvas>'+
          '<div class="sk-leader"></div><div class="sk-direction"></div><div class="sk-percent"></div></div>'+
        '<button class="sk-parameters">'+t('Inspect values','查看参数')+' ↗</button></aside>'+
      '<div class="sk-result"><output></output><button class="sk-reveal" disabled></button></div>'+
      '<div class="sk-options"><select class="sk-task" aria-label="'+t('Test method','测试方式')+'">'+
        '<option value="ink">'+t('Ink length','按墨迹长度')+'</option><option value="next">'+t('Next stroke','预测下一笔')+'</option></select>'+
        fractions.map(f=>'<button data-cut="'+f+'">'+f+'%</button>').join('')+'</div>'+
      '<div class="sk-pencil" hidden><button class="sk-undo">'+t('Undo stroke','撤销一笔')+'</button><button class="sk-clear">'+t('Clear','清空')+'</button>'+
        '<button class="sk-draw-run">'+t('Finish in steps','逐笔续画')+' →</button></div>'+
      '<div class="sk-credit"><a target="_blank" rel="noopener noreferrer" href="'+human+'">Google Quick, Draw!</a>'+
        '<a href="'+license+'" target="_blank" rel="noopener noreferrer">CC BY 4.0</a><span></span></div></div>'+
      '<div class="sk-detail" hidden><header><strong>'+t('Decoded strokes','已解码笔画')+'</strong>'+
        '<button aria-label="'+t('Close','关闭')+'">×</button></header>'+
        '<div class="sk-choice"><label>'+t('Figure','模板')+' <select></select></label>'+
          '<label>'+t('Stroke','第几笔')+' <select></select></label></div>'+
        '<div class="sk-inspector"><canvas></canvas><dl></dl></div>'+
        '<p>'+t('The highlighted stroke uses six pairs of integers. Each coordinate combines a midpoint, an end-to-end displacement and four sine waves. This preview shows the decoded shape before scaling and reflection.',
          '高亮这一笔由六对整数表示。每个坐标都包含中点、首尾位移和四个正弦项。此处展示缩放与镜像前的图形。')+'</p>'+
        '<a href="'+link(src)+'" target="_blank" rel="noopener noreferrer">↗ mix3_4096.js · 4,066 B</a></div>'
  };
}

function bind(ui,records){
  const {$,all,t,signal,bench}=ui;
  const group=$('.sk-group'),sample=$('.sk-sample input'),back=$('.sk-back'),forward=$('.sk-forward');
  const free=$('.sk-free'),pad=$('.sk-pad'),hint=$('.sk-empty'),legend=$('.sk-legend');
  const card=$('.sk-figure'),preview=card.querySelector('canvas'),bars=$('.sk-scores'),inspect=$('.sk-parameters');
  const result=$('.sk-result output'),reveal=$('.sk-reveal'),task=$('.sk-task'),cuts=all('[data-cut]');
  const options=$('.sk-options'),pencil=$('.sk-pencil'),clear=$('.sk-clear'),undo=$('.sk-undo'),fill=$('.sk-draw-run');
  const detail=$('.sk-detail'),[figure,pick]=all('.sk-choice select'),numbers=$('.sk-inspector dl');
  const search=new URLSearchParams(location.search);
  const initialGroup=search.get('sketchGroup');
  group.value=['cat','face','bicycle'].includes(initialGroup)?initialGroup:'cat';
  sample.value=String(Math.max(1,Math.min(250,parseInt(search.get('sketchIndex'),10)||1)));
  task.value=search.get('sketchTest')==='next'?'next':'ink';
  let cut=fractions.indexOf(+search.get('sketchCut'));
  if(cut<0)cut=1;
  let hand=!records||initialGroup==='draw',visible=[],item,images=[],event=null,revealed=false;
  let doodle=[],pointer=null,enabled=false,request=0;
  const manual=$('.sk-personal'),speed=$('.speed select');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function idle(){
    // Build the hand-mode listing before any ink exists. This starts no
    // execution and immediately leaves the transport in edit mode.
    ui.start({s:[],hand:true},false);
    ui.edit();
  }
  const top=[group,sample,back,forward,free,task,...cuts];
  top.forEach(b=>b.disabled=true);
  function change(){
    if(!enabled)return;
    close();
    const input=select();
    if(input)ui.start(input);
    else idle();
  }
  function select(){
    event=null;revealed=false;images=[];hint.textContent=t('Start with a few lines','在方格纸上起笔');
    group.disabled=sample.disabled=back.disabled=forward.disabled=hand;
    group.hidden=$('.sk-sample').hidden=hand;manual.hidden=!hand;
    free.disabled=!records;
    free.textContent=hand?t('Examples','测试集'):t('Draw','自己画');
    free.setAttribute('aria-pressed',String(hand));
    if(!hand){
      item=records[group.value][Number(sample.value)-1];
      visible=prefix(item,cut,task.value);
    }else{visible=doodle;item=null}
    bench.dataset.test=hand?'draw':task.value;
    bench.dataset.sample=hand?'':sample.value;
    bench.dataset.cut=hand?'':fractions[cut];
    options.hidden=hand;pencil.hidden=!hand;
    for(const b of cuts)b.setAttribute('aria-pressed',String(fractions[cut]===+b.dataset.cut));
    refresh();
    // No class identifier, index, hidden suffix, or evaluation mode.
    return visible.length?{s:visible,hand}:null;
  }
  function navigate(delta){
    sample.value=(Number(sample.value)-1+delta+250)%250+1;change();
  }
  back.onclick=()=>navigate(-1);forward.onclick=()=>navigate(1);
  sample.onchange=()=>{sample.value=Math.max(1,Math.min(250,Math.round(+sample.value)||1));change()};
  sample.onkeydown=e=>{if(e.key==='Enter')sample.blur()};
  group.onchange=()=>{sample.value=1;change()};
  task.onchange=change;
  free.onclick=()=>{hand=!hand;pointer=null;change()};
  cuts.forEach((b,i)=>b.onclick=()=>{cut=i;change()});
  reveal.onclick=()=>{
    if(hand||!event?.last)return;
    revealed=!revealed;refresh();
  };
  clear.onclick=()=>{doodle=[];change()};
  undo.onclick=()=>{doodle.pop();change()};
  fill.onclick=change;
  function point(e){
    const r=pad.getBoundingClientRect(),at=(v,a,n)=>1080*(v-a)/n;
    return [at(e.clientX,r.left,r.width),at(e.clientY,r.top,r.height)];
  }
  pad.addEventListener('pointerdown',e=>{
    if(!hand||!enabled||pointer!==null||e.button!==0)return;
    if(doodle.length>=32||doodle.flat().length>=1536){result.textContent=t('Undo a stroke to continue','请先撤销一笔');return}
    e.preventDefault();pointer=e.pointerId;pad.setPointerCapture(pointer);
    ui.edit();doodle.push([point(e)]);visible=doodle;event=null;images=[];refresh();
  },{signal});
  pad.addEventListener('pointermove',e=>{
    if(pointer!==e.pointerId)return;
    const last=doodle.at(-1),trail=e.getCoalescedEvents?.();
    let total=doodle.flat().length;
    for(const p of trail?.length?trail:[e]){
      if(total===1536)break;
      const next=point(p),q=last.at(-1);
      if(Math.hypot(q[0]-next[0],q[1]-next[1])>3){last.push(next);total++}
    }
    paper();
  },{signal});
  const up=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;change();
  };
  for(const k of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(k,up,{signal});
  function paper(distance=Infinity){
    const proposal=hand?(event?.last?[]:event?.guess||[]):event?.result||event?.guess||[];
    let accepted=hand?event?.result||event?.accepted||[]:[];
    if(accepted.length&&Number.isFinite(distance))accepted=[...accepted.slice(0,-1),through(accepted.at(-1),distance)];
    const markers=event?.kind==='clean'?event.prepared:event?.kind==='input'?event.ink:null;
    sheet(pad,{ink:visible,hand,completed:!!event?.last,accepted,proposal,
      reference:revealed?item[1]:null,reveal:revealed,next:task.value==='next'&&!hand,markers});
  }
  function renderWeights(){
    const x=images[+figure.value-1],k=+pick.value-1;
    if(!x?.[k])return;
    thumbnail($('.sk-inspector canvas'),x,k);
    const names=[t('Midpoint','中点'),'sin 1','sin 2','sin 3','sin 4',t('Chord','首尾差')];
    numbers.replaceChildren();
    for(let i=0;i<6;i++){
      const name=document.createElement('dt'),v=document.createElement('dd');
      name.textContent=names[i];v.textContent=x[k].slice(i*2,i*2+2).join(', ');numbers.append(name,v);
    }
  }
  function choices(menu,count,choice){
    menu.replaceChildren();
    for(let i=1;i<=count;i++)menu.add(new Option(i+' / '+count,i));
    menu.value=choice;
  }
  function newFigure(){choices(pick,images[+figure.value-1].length,1);renderWeights()}
  function close(){
    if(!detail.hidden){detail.hidden=true;card.focus({preventScroll:true})}
  }
  card.onclick=inspect.onclick=()=>{
    if(!event?.decoded)return;
    ui.pause();detail.hidden=false;
    choices(figure,event.decoded,event.best?.id||Math.min(event.decoded,event.figure||event.decoded));
    newFigure();figure.focus({preventScroll:true});
  };
  figure.onchange=newFigure;pick.onchange=renderWeights;
  detail.querySelector('button').onclick=close;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!detail.hidden){e.preventDefault();close()}
  },{signal});
  function caption(e){
    if(!e){
      if(hand)return visible.length?t('Run to complete your drawing','运行后查看续画'):t('Draw here · your ink stays local','在这里画 · 笔迹只留在本机');
      return t('Only these strokes are given to F','只将这些可见笔迹交给 F');
    }
    if(e.last){
      if(hand)return e.round+t(' calls · ',' 次调用 · ')+e.result.length+t(' strokes added',' 笔续画');
      const d=measure(item,cut,task.value,e.result);
      const label=task.value==='next'?t('Next distance ','下一笔距离 '):t('Distance ','距离 ');
      return label+d.toFixed(4)+' · '+(e.result.length?
        (e.result.length+t(' added',' 笔输出')):t('No addition','无续笔'));
    }
    if(e.kind==='unpack')return t('Decoded ','解码 ')+e.strokes+t(' strokes',' 笔');
    if(e.kind==='clean')return t('Simplifying input','精简输入路径');
    if(e.kind==='input')return e.points+t(' points passed to F',' 个点传入 F');
    if(e.kind==='append')return e.accepted.length+t(' kept · refitting',' 笔已接纳 · 继续匹配');
    if(e.kind==='align')return t('Placing the next point at the pen','下一点对齐笔尖');
    if(!e.best)return t('Trying a mirrored pair','比较正向与镜像');
    return '#'+e.best.id+' · '+e.tries+t(' fits tried',' 次拟合');
  }
  function refresh(){
    const e=event,best=e?.best,number=best?.id||Math.min(e?.decoded||0,e?.figure||e?.decoded||0);
    bench.dataset.trace=e?.kind||'';bench.dataset.figure=e?.figure||0;
    bench.dataset.tries=e?.tries||0;bench.dataset.match=best?.id||'';
    bench.dataset.checked=e?.verified?'true':'false';bench.dataset.reveal=String(revealed);
    hint.hidden=!!visible.length;
    hint.textContent=records?t('Draw the beginning of a sketch','画几笔，让程序继续'):t('Test drawings unavailable. Try drawing here.','测试图暂不可用，可以直接手绘。');
    card.disabled=inspect.disabled=!e?.decoded;
    card.querySelector('span').textContent=number?(best?t('Best ','最佳 '):t('Figure ','模板 '))+'#'+number:t('Templates','图形模板');
    $('.sk-progress').textContent=(e?.kind==='unpack'?t('Decoded ','已解码 '):t('Scanned ','已检查 '))+
      (e?.kind==='unpack'?e.decoded:e?.figure||0)+'/97';
    $('.sk-leader').textContent=t('Fit ','拟合 ')+(best?(100*best.fit).toFixed(1)+'%':'—');
    $('.sk-direction').textContent=best?(best.mirror<0?t('Mirrored','左右镜像'):t('As drawn','原方向')):t('Direction —','方向 —');
    $('.sk-percent').textContent=t('Last stroke ','末笔 ')+(best?Math.round(100*best.done)+'%':'—');
    result.textContent=result.title=caption(e);
    reveal.disabled=!e?.last||hand;reveal.hidden=hand;
    reveal.setAttribute('aria-pressed',String(revealed));
    reveal.textContent=revealed?t('Hide original','收起原图'):t('Human ink','人类原图');
    const info=$('.sk-credit span');
    info.textContent=hand?t('Personal sketch','自由手绘'):'test ['+item[0]+']'+
      (task.value==='next'?' · '+visible.length+'/'+item[1].length:'');
    legend.textContent=revealed?t('Green · human','绿线 · 原图'):e?.last?
      (task.value==='next'&&!hand?t('Purple · first stroke','紫线 · 下一笔'):t('Purple · program','紫线 · 程序')):
      e?.kind==='clean'||e?.kind==='input'?t('Orange · samples','橙点 · 采样'):
      e?.guess?.length?t('Dashes · proposal','虚线 · 候选'):t('Black · input','黑线 · 输入');
    fill.disabled=clear.disabled=undo.disabled=!visible.length;
    paper();thumbnail(preview,images[number-1]);scores(bars,e);
  }
  // A row in the minified trace points to an offset. The source link
  // should open the real physical line even when the file is reflowed.
  const rawLink=$('.rv-raw a');
  const anchor=new MutationObserver(()=>{
    if(!rawLink.href.startsWith('https://raw.githubusercontent.com/'))return;
    const pos=Number(rawLink.hash.slice(2)),file=rawLink.href.includes('/'+loop)?loop:src;
    const original=file===src?29:pos<9?pos:pos===9?3:7;
    rawLink.href=link(file)+(pos?'#L'+original:'');
  });
  anchor.observe(rawLink,{attributes:true,attributeFilter:['href']});
  const adjust=new ResizeObserver(()=>{
    if(!enabled)return;
    refresh();if(!detail.hidden)renderWeights();
  });
  [pad,preview,bars,$('.sk-inspector canvas')].forEach(el=>adjust.observe(el));
  signal.addEventListener('abort',()=>{adjust.disconnect();anchor.disconnect();cancelAnimationFrame(request)},{once:true});
  return {
    files(info){return sources(info.files)},
    ready(){
      enabled=true;top.forEach(b=>b.disabled=false);
      const first=select();
      // When the page opens directly in drawing mode the shared player is idle.
      if(!first)queueMicrotask(()=>{if(!signal.aborted)idle()});
      return first;
    },
    program(c){
      event=null;images=[];revealed=false;close();
      const definition=program(t,c.hand);
      queueMicrotask(()=>{
        if(signal.aborted)return;
        // Links use the original line of the pinned file, not the reflowed row.
        all('.rv-guide section a').forEach((a,i)=>{
          const pos=definition.lines[i][0],file=pos<9?src:loop;
          const line=pos<9?29:pos===9?3:7;
          a.textContent='↗ '+file+' L'+line;a.href=link(file)+'#L'+line;
        });
      });
      return definition;
    },
    value(e){return watch(e,t)},
    received(e){
      if(e.part)images.push(...e.part);
      if(hand){
        if(e.kind==='append')e.delay=Math.max(30,length(e.accepted.at(-1)))/2.4+32;
        else e.delay=e.kind==='candidate'?54:e.kind==='clean'?65:18;
      }
      if(images.length!==e.decoded)throw Error('Invalid sketch decoding order');
      if(e.last&&!e.verified)throw Error('Unverified completion');
    },
    paint(e){
      cancelAnimationFrame(request);
      const changed=e!==event;
      event=e;if(!e?.last)revealed=false;refresh();
      if(changed&&hand&&e?.kind==='append'&&!reduced&&bench.classList.contains('playing')&&!$('.rv-end').disabled){
        const start=performance.now(),distance=length(e.accepted.at(-1));
        function draw(now){
          if(event!==e||!bench.classList.contains('playing'))return paper();
          const at=Math.max(0,now-start)*2.4*Number(speed.value);
          paper(at);
          if(at<distance)request=requestAnimationFrame(draw);
        }
        draw(start);
      }
    },
    resume(){close()}
  };
}

export async function mount(options){
  const {signal,tr:t,panel}=options;
  panel.textContent=t('Opening test drawings…','正在载入测试画稿…');
  let records;
  try{
    const url=new URL('test.json?v='+testHash.slice(0,10),import.meta.url);
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error('Missing test drawings');
    const data=await verified(await response.arrayBuffer(),testHash);
    records=JSON.parse(new TextDecoder().decode(data));
  }catch(error){if(!signal.aborted)console.warn(error.message)}
  if(!signal.aborted)return view(options,layout(t,records));
}
