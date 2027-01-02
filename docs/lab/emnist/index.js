import {view} from '../program-view/view.js?v=letters1';
import {drawing,openImage} from '../ftlc/input.js';
import {letters as dataset,count,link} from './data.js?v=hosted1';
import {letters,label,guide,value,num,sci} from './guide.js';
import {layout} from './template.js';
import {input,diagnostics,features,weights,rank} from './plots.js';

const listing='expanded.py',post='posted.py';
const origin='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/emnist/';
function bind(api){
  const {$,all,t,signal,bench}=api, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arg=new URLSearchParams(location.search),busy=$('.em-busy'),choose=$('.em-index input'),flip=$('.em-orient');
  const raster=$('.em-raster'),maps=$('.em-maps'),grids=$('.em-f'),ranks=$('.em-rank'),take=$('.em-run');
  const row=$('.em-row'),col=$('.em-col'),plane=$('.em-inspect'),sample=$('.em-sheet');
  const notice=$('.em-status'),heading=$('.em-title'),info=$('.em-tag'),reveal=$('.em-reveal');
  const intro=guide(t),names=Object.fromEntries(intro.map(([n,name])=>[n,name]));
  const tabs=all('[data-ep]'),pages=all('.em-page'),classes=all('.em-class button');
  const urlIndex=Number(arg.get('letterIndex'));
  let index=Number.isInteger(urlIndex)&&urlIndex>=0&&urlIndex<count?urlIndex:0;
  let set,boot,code,current,frame=null,ink=null,browse=0,start=0,selected=null,part=0,pick=-1,upload=0;
  let ready=false,want='test',testError=false;
  const namespaced=api.digitPicker('emnist');
  $('.em-picker').replaceWith(namespaced);
  flip.value=arg.get('letterAxes')==='stored'?'stored':'upright';
  choose.value=index;
  const pattern=()=>flip.value==='stored';
  function save(){
    const u=new URL(location.href);
    if(index)u.searchParams.set('letterIndex',String(index));else u.searchParams.delete('letterIndex');
    if(pattern())u.searchParams.set('letterAxes','stored');else u.searchParams.delete('letterAxes');
    history.replaceState(null,'',u);
  }
  function samplePage(){
    if(!set)return;
    classes.forEach((e,i)=>e.setAttribute('aria-pressed',String(i===browse)));
    const targets=set.groups[browse],ids=targets.slice(start,start+10);
    sample.replaceChildren();
    ids.forEach(idx=>{
      const b=document.createElement('button'),im=document.createElement('canvas');
      im.width=im.height=112;input(im,set.image(idx,pattern()));
      b.setAttribute('aria-pressed',String(idx===index));
      const text=document.createElement('span');text.textContent='#'+idx;
      b.append(im,text);b.onclick=()=>activate(idx);sample.append(b);
    });
    $('.em-page-nav output').textContent=letters[browse]+' · '+(start+1)+'–'+(start+ids.length)+' / '+targets.length;
    $('.em-prev10').disabled=start===0;$('.em-next10').disabled=start+10>=targets.length;
  }
  function updateWeights(){
    if(!code)return;
    const i=selected??frame?.winner??0;
    row.value=i;weights(plane,code.key,i,+col.value,frame?.features);
  }
  function pane(i){
    part=i;reveal.hidden=i===1||i===3;
    tabs.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
    pages.forEach((p,k)=>p.hidden=k!==i);
    if(i)api.pause();
    if(i===2)updateWeights();
    if(i===3){
      if(!set){load();return}
      browse=set.labels[index]-1;start=Math.floor(set.groups[browse].indexOf(index)/10)*10;
      samplePage();
    }
  }
  tabs.forEach((b,i)=>b.onclick=()=>pane(i));
  for(let i=0;i<41;i++)row.add(new Option('#'+i+' → '+label(i),i));
  for(let i=0;i<64;i++){
    col.add(new Option(i,i));const b=document.createElement('button');
    b.ariaLabel=t('Weight ','权重 ')+i;b.onclick=()=>{col.value=i;updateWeights()};
    $('.em-weights').append(b);
  }
  row.onchange=()=>{selected=+row.value;updateWeights()};
  col.onchange=updateWeights;
  for(const b of ranks.children)b.onclick=()=>{selected=+b.dataset.row;pane(2)};
  classes.forEach((b,i)=>b.onclick=()=>{browse=i;start=0;samplePage()});
  $('.em-prev10').onclick=()=>{start-=10;samplePage()};
  $('.em-next10').onclick=()=>{start+=10;samplePage()};
  function activate(idx,auto=true){
    if(!set)return;
    want='test';upload++;selected=null;index=(idx+count)%count;choose.value=index;
    current={idx:index,pixels:set.image(index,pattern()),reference:letters[set.labels[index]-1]};
    pane(0);save();
    // The reference class, test index and orientation stay on the UI thread.
    const c={pixels:current.pixels};
    if(auto)api.start(c,!reduced);
    return c;
  }
  function locks(){
    for(const b of [choose,flip,$('.em-prev'),$('.em-next')])b.disabled=!ready||!set;
    tabs.forEach(b=>b.disabled=!ready);
  }
  $('.em-prev').onclick=()=>activate(index-1);
  $('.em-next').onclick=()=>activate(index+1);
  choose.onchange=()=>activate(choose.value!==''&&choose.validity.valid?Number(choose.value):index);
  choose.onkeydown=e=>{if(e.key==='Enter')choose.blur()};
  flip.onchange=()=>activate(index);
  function busyState(error=false){
    busy.hidden=!!set||want==='hand';
    $('.em-retry').hidden=!error;
    busy.querySelector('span').textContent=error?
      t('The test images are unavailable. You can draw a letter here.','测试图暂时无法载入。你可以先写一个字母。'):
      t('Loading 20,800 letters · 4.81 MiB','载入 20,800 个字母 · 4.81 MiB');
    locks();
  }
  function load(){
    if(boot)return;
    want='test';testError=false;busyState();
    boot=dataset(signal).then(data=>{
      if(signal.aborted)return;
      set=data;busyState();
      if(ready&&want==='test')activate(index);
    }).catch(error=>{
      if(signal.aborted)return;
      testError=true;busyState(true);
      busy.querySelector('span').title=error.message;
    }).finally(()=>{boot=null});
  }
  $('.em-retry').onclick=load;
  $('.em-hand').onclick=()=>{want='hand';busyState();pane(1)};
  // A flat row at coordinate zero would divide by zero in the slant estimate.
  const validInk=pixels=>!!pixels?.some((v,i)=>v&&Math.floor(i/28)!==14);
  const strokes=drawing($('.em-pad'),pixels=>{
    ink=pixels;take.disabled=!validInk(ink);
    $('.em-padbox span').hidden=!!ink;
  });
  take.disabled=true;
  $('.em-undo').onclick=()=>strokes.erase(true);
  $('.em-clear').onclick=()=>strokes.erase(false);
  function custom(pixels){
    if(!validInk(pixels))return;
    want='hand';upload++;selected=null;current={pixels};
    pane(0);api.start({pixels},true);
  }
  take.onclick=()=>custom(ink);
  const file=$('.em-file');
  $('.em-file-open').onclick=()=>file.click();
  file.onchange=async()=>{
    const blob=file.files[0];file.value='';if(!blob)return;
    const seq=++upload;
    try{
      const {pixels}=await openImage(blob);
      if(seq!==upload||signal.aborted)return;
      if(!validInk(pixels))throw Error('Empty');
      custom(pixels);
    }catch{
      if(seq===upload&&!signal.aborted)$('.em-draw small').textContent=t('Choose an image with visible ink.','请选择有笔迹的图片。');
    }
  };
  const describe=()=>{
    const f=frame?.features||frame?.grid;
    features(grids,frame,pick);
    $('.em-desc').textContent=frame?.features?t('64 features · four directions','64 个特征 · 四个方向'):
      frame?.grid?t('Pooled strokes · 4 × 4 × 4','汇总笔画 · 4 × 4 × 4'):t('16 cells × 4 directions','16 格 × 4 个方向');
    $('.em-fval').textContent=f&&pick>=0?'['+pick+'] '+num(f[pick]):frame?.features?'f[0] '+num(f[0]):'';
  };
  const mark=e=>{
    const box=grids.getBoundingClientRect(),x=(e.clientX-box.x)/box.width*17.05,y=(e.clientY-box.y)/box.height*4;
    const g=Math.floor(x/4.35);
    pick=Math.max(0,Math.min(63,16*g+Math.floor(y)*4+Math.min(3,Math.floor(x-4.35*g))));
    describe();
  };
  grids.onpointermove=mark;
  grids.onpointerleave=()=>{pick=-1;describe()};
  grids.onclick=e=>{if(!frame?.features)return;mark(e);col.value=pick;pane(2)};
  load();
  function paint(e,c){
    frame=e;
    if(!current||!c)return;
    bench.dataset.emPos=e?.pos??'';bench.dataset.emVisit=e?.visit??'';
    bench.dataset.emAnswer=e?.last?letters[e.answer]:'';
    bench.dataset.emMatch=e?.last&&current.reference?String(current.reference===letters[e.answer]):'';
    bench.dataset.emIndex=current.idx??'';
    notice.textContent=current.idx==null?t('Local input','本机输入'):(pattern()?t('Stored','原方向'):t('Transposed','转正'))+' · #'+index;
    reveal.textContent=e?.last?t('Result ','结果 ')+letters[e.answer]:'';
    $('.em-cap-name').textContent='X · 28 × 28';
    $('.em-ref').textContent=e?.last&&current.reference?t('Label ','标签 ')+current.reference:'';
    $('.em-k').textContent=e?.slant!=null?'k '+e.slant.toFixed(2):'';
    if(e?.scores){
      maps.hidden=true;ranks.hidden=false;heading.textContent=t('Top rows','得分最高的行');
      rank(ranks,e.scores,e.winner);
    }else{
      maps.hidden=false;ranks.hidden=true;
      heading.textContent=diagnostics(maps,e,current.pixels,t);
    }
    input(raster,current.pixels,e);describe();
    if(e?.last){
      info.textContent='('+e.winner+' × 16 + 3) % 73 % 26 = '+e.answer+' → '+letters[e.answer];
    }else if(e){
      info.textContent=names[e.pos]+(e.pos===3?' · '+e.visit+'/4':'')+'   '+value(e,t);
    }else info.textContent=t('Ready to read pixels','准备读取像素');
    if(part===2)updateWeights();
  }
  return {
    files(details){
      code=details;
      return {...(code.raw?{[post]:{text:code.raw,link,title:t('Post · 650 B','原帖 · 650 B')}}:{}),
        [listing]:{text:code.expanded,link:origin+listing,title:t('Expanded NumPy','展开的 NumPy')},
        'codes.json':{text:JSON.stringify(Array.from(code.key,ch=>ch.codePointAt(0))),link:origin+'codes.json',
          title:t('328 character codes','328 个码点')}};
    },
    ready(){
      ready=true;locks();busyState(testError);
      bench.dataset.emSource=code.raw?'post':'expanded';
      const msg=code.raw?t('The trace expands line 10 of Qsing0’s post. ','执行视图展开了浅伤原帖的第 10 行。'):
        t('The original post is unavailable. Running the verified NumPy expansion. ','原帖暂时无法载入，正在运行核对过的展开版 NumPy。');
      api.note(msg+t('The browser uses 64-bit integer powers. Try image 17 or switch the image orientation.',
        '浏览器使用 64 位整数幂。试试第 17 张，或切换图像方向。'));
      if(set)return activate(index,false);
      return null;
    },
    program(){
      return {size:code.raw?'650 B':t('Expanded','展开版'),file:code.raw?post:listing,
        lines:intro.map(line=>[...line,listing])};
    },
    value:e=>value(e,t),
    paint,
    resume(){if(part!==0)pane(0)}
  };
}

export function mount(api){
  view(api,{...layout(api.tr),bind});
}
