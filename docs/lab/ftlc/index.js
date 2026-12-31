import {view} from '../program-view/view.js?v=step7';
import {dataset} from '../mnist/test-set.js?v=ftlc';
import {obtain,variants,tree} from './source.js';
import {rotate} from './pixels.js';
import {drawing,openImage} from './input.js';
import {heading,markup} from './template.js';
import {listing,summary} from './program.js';
import {drawFeatures,drawInput,heatIndex,scorePlot,fmt} from './plots.js';

function settings(){
  const p=new URL(location.href).searchParams;
  const n=Number(p.get('ftIndex')),a=Number(p.get('ftTurn'));
  return {
    id:p.get('ftlc')==='jointspin'?'jointspin':'stroke',
    index:Number.isInteger(n)&&n>=0&&n<10000?n:0,
    angle:[90,180,270].includes(a)?a:0,pivot:p.get('ftPivot')==='14'?14:13.5
  };
}
function parameters(id,text){
  const bytes=new TextEncoder().encode(text.split('"')[1]);
  const spin=id==='jointspin',groups=[];
  let pos=0;
  for(let k=127;k>=0;k--){
    const n=spin?2+Number(k%6===0):3;
    const chunk=bytes.subarray(pos,pos+n);
    let r=0;
    for(const v of chunk)r=(Math.imul(r,spin?97:256)+v)>>>0;
    const signed=Array.from({length:10},()=>r=Math.imul(r,1664525));
    groups[k]={pos,chunk,signed,gain:chunk.at(spin?-2:-3)-31};pos+=n;
  }
  return groups;
}
function snapshot(previous,e){
  const f=e.pos===1?{plane:e.plane,best:previous?.best}:Object.assign({},previous);
  f.e=e;
  if(e.pos===2)f.geom=e;
  if(e.pos===3)f.bins=e.bins;
  if(e.pos===4){f.score=e;f.start??=e.step}
  if(e.pos===5)f.best=e.best;
  return f;
}

export function mount(context){
  const {tr:t,signal}=context;
  const options=settings();
  const {index,angle,pivot}=options;
  view(context,{
    id:'ftlc',style:new URL('./style.css',import.meta.url),link:tree+options.id+'/classifier.c',
    top:heading(t),html:markup(t),chunk:52,loading:t('Starting the browser worker…','启动浏览器计算线程…'),note:'',
    bind(api){
      const {$,all,bench}=api;
      const source=listing(api,context.pretty),pick=$('.digit-picker'),variant=$('.ft-variant');
      const selector=$('.ft-index'),turn=$('.ft-turn'),axis=$('.ft-pivot'),slot=$('.ft-k'),grid=$('.ft-grid');
      const gate=$('.ft-loading'),retry=$('.ft-retry'),manual=$('.ft-manual'),file=$('.ft-file');
      const scores=scorePlot($('.ft-scores'),t),warning=$('.ft-error');
      const models=new Map();
      let set,chosen=null,model=null,config,pack,historyFrames=[],current,selected=null,focus=null,
        pane=0,pending=0,retryAction,clip=false,padInk=null,live=false,after=null,timer,showIndex=index;
      pick.replaceWith(api.digitPicker('ftlc'));
      variant.add(new Option(t('Single view · 992 B','单视角 · 992 B'),'stroke'));
      variant.add(new Option(t('Four views · 975 B','四视角 · 975 B'),'jointspin'));
      variant.value=options.id;variant.disabled=true;
      for(const a of [0,90,180,270])turn.add(new Option('↻ '+a+'°',a));
      for(const x of [13.5,14])axis.add(new Option('⊙ '+x,x));
      turn.value=angle;axis.value=pivot;selector.value=index;
      $('.ft-prev').ariaLabel=t('Previous test image','上一张测试图');
      $('.ft-next').ariaLabel=t('Next test image','下一张测试图');
      $('.ft-upload').title=t('Open PNG or JPEG locally','在本机打开 PNG 或 JPEG');
      const rows=Array.from({length:10},()=>{
        const row=$('.ft-params tbody').insertRow();
        return Array.from({length:4},()=>row.insertCell());
      });
      function warn(text=''){
        clearTimeout(timer);warning.textContent=text;warning.hidden=!text;
        if(text)timer=setTimeout(()=>warn(),4500);
      }
      signal.addEventListener('abort',()=>{++pending;clearTimeout(timer)},{once:true});
      function banner(message,action=null,canDraw=false){
        gate.hidden=!message;gate.querySelector('p').textContent=message;
        retry.hidden=!action;retryAction=action;manual.hidden=!canDraw;
        variant.disabled=!!message&&!action;
      }
      retry.onclick=()=>retryAction?.();
      manual.onclick=()=>{banner('');api.edit();tab(1)};
      function url(){
        const u=new URL(location.href);
        for(const [key,v]of [['ftlc',variant.value==='jointspin'?'jointspin':null],
          ['ftIndex',chosen?.idx||null],['ftTurn',Number(turn.value)||null],['ftPivot',axis.value==='14'?14:null]]){
          if(v==null)u.searchParams.delete(key);else u.searchParams.set(key,v);
        }
        history.replaceState(null,'',u);
      }
      function tab(n){
        pane=n;
        if(n===1||n===3)api.pause();
        for(const b of all('[data-pane]'))b.setAttribute('aria-pressed',String(+b.dataset.pane===n));
        for(const el of all('.ft-pane'))el.hidden=+el.dataset.tab!==n;
        draw();
      }
      for(const b of all('[data-pane]'))b.onclick=()=>tab(+b.dataset.pane);
      function resetSource(){
        if(!chosen||!model||model.id!==variant.value)return;
        const result=rotate(chosen.pixels,+turn.value,+axis.value);
        clip=result.clipped;
        selector.value=chosen.idx??'';selector.placeholder='—';
        selector.title=chosen.idx==null?t('Enter a test index, 0–9999','输入测试索引 0–9999'):'MNIST #'+chosen.idx;
        url();warn();banner('');
        if(pane!==2)tab(0);
        api.start({model,pixels:result.pixels},!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      async function start(n=null){
        const id=variant.value,request=++pending;
        api.edit();warn();focus=null;selected=null;
        try{
          if(!models.has(id)){
            banner(t('Verifying the author’s C and WebAssembly from GitHub…','从 GitHub 加载并校验作者 C 源码与 WebAssembly…'));
            const next=await obtain(id,signal);
            if(signal.aborted||request!==pending)return;
            models.set(id,next);
          }
          model=models.get(id);
          $('.original-link').href=tree+id+'/classifier.c';
          if(n!=null){
            if(!set){
              banner(t('Verifying 10,000 MNIST test images and labels…','校验 MNIST 的 10,000 张测试图与标签…'));
              set=await dataset(signal);
            }
            if(signal.aborted||request!==pending)return;
            showIndex=n;
            chosen={pixels:set.images.slice(n*784,n*784+784),idx:n,label:set.labels[n]};
          }
          if(chosen)resetSource();else{banner('');tab(1)}
        }catch(err){
          if(signal.aborted||request!==pending)return;
          const ready=models.has(id);
          banner((ready?t('Test set unavailable. Retry or draw a digit.','测试集加载失败。可重试或自行手写。'):
            t('Cannot verify the original program on GitHub. Please retry.','无法从 GitHub 验证原程序，请重试。'))+' '+err.message,
            ()=>start(n),ready);
        }
      }
      variant.onchange=()=>start(chosen?null:showIndex);
      function selectIndex(v){
        if(v!==''&&Number.isInteger(+v)&&+v>=0&&+v<10000)start(+v);
        else{selector.value=chosen?.idx??'';warn(t('Choose an index from 0 to 9999.','索引范围为 0 至 9999。'))}
      }
      selector.onchange=()=>selectIndex(selector.value);
      selector.onkeydown=e=>{if(e.key==='Enter')selector.blur()};
      $('.ft-prev').onclick=()=>start((showIndex+9999)%10000);
      $('.ft-next').onclick=()=>start((showIndex+1)%10000);
      for(const b of all('[data-index]'))b.onclick=()=>start(+b.dataset.index);
      turn.onchange=axis.onchange=resetSource;
      $('.ft-upload').onclick=()=>{api.pause();file.click()};
      file.onchange=async()=>{
        const blob=file.files[0];if(!blob)return;
        file.value='';const token=++pending;
        try{
          const img=await openImage(blob);
          if(!signal.aborted&&token===pending){
            chosen={...img,local:true};resetSource();
          }
        }catch{
          if(!signal.aborted&&token===pending)warn(t('Choose a PNG or JPEG with visible ink, up to 5 MB.',
            '请选取带有清晰笔迹、5 MB 以内的 PNG 或 JPEG。'));
        }
      };
      const pad=drawing($('.ft-write canvas'),ink=>{
        api.pause();padInk=ink;$('.ft-apply').disabled=!ink;
        if(chosen){chosen=null;api.edit();selector.value='';url()}
      });
      $('.ft-undo').onclick=()=>pad.erase(true);
      $('.ft-clear').onclick=()=>pad.erase(false);
      $('.ft-apply').disabled=true;
      $('.ft-apply').onclick=()=>{if(padInk){chosen={pixels:padInk,draw:true};resetSource()}};
      function pin(n){
        api.pause();focus=Math.max(0,Math.min(127,Math.trunc(n)||0));draw();
      }
      slot.oninput=()=>{if(slot.value!=='')pin(+slot.value)};
      slot.onchange=()=>pin(+slot.value);
      $('.ft-follow').onclick=()=>{focus=null;draw()};
      grid.onclick=e=>pin(heatIndex(e));
      grid.onkeydown=e=>{
        const d={ArrowRight:8,ArrowLeft:-8,ArrowDown:1,ArrowUp:-1}[e.key];
        if(d){e.preventDefault();pin((+slot.value||0)+d)}
      };
      all('.ft-scores button').forEach((button,i)=>button.onclick=()=>{
        api.pause();selected=selected===i?null:i;draw();
      });
      function localName(){
        if(chosen?.idx!=null)return t('Label ','原标签 ')+chosen.label+' · #'+chosen.idx;
        if(chosen?.draw)return t('Drawing','手写输入');
        if(!chosen)return '—';
        return (chosen.native?'28 × 28':t('Fit','缩放'))+' · '+(chosen.transparent?'α':
          chosen.dark?t('Dark ink','深色笔迹'):t('Light ink','浅色笔迹'));
      }
      const facing=$('.ft-facing');
      facing.onclick=()=>{if(current?.e?.last){after=((after??current.best.view)+1)%4;draw()}};
      function draw(){
        const e=current?.e,best=current?.best;
        const seen=e?.last&&model?.id==='jointspin'?(after??best.view):e?.view;
        const state=e?.last?historyFrames.find(f=>f.e.pos===5&&f.e.view===seen):current;
        const bins=state?.bins,score=state?.score;
        facing.disabled=!(e?.last&&model.id==='jointspin');
        facing.title=facing.disabled?'':t('Inspect another completed view','查看其他已完成视角');
        bench.dataset.ftPlane=seen??'';
        const digit=e?.label;
        const spin=model?.id==='jointspin';
        const k=focus??score?.ix??127;
        const label=chosen?.label;
        const result=$('.ft-result');
        result.textContent=e?.last?'f → '+digit:best?t('Best ','领先 ')+best.digit+' · '+best.view*90+'°':'f → —';
        result.classList.toggle('ft-miss',!!e?.last&&label!=null&&+turn.value===0&&digit!==label);
        result.title=e?.last?t('Selected view ','胜出视角 ')+best.view*90+'° · '+best.value:'';
        if(!current||!config){
          $('.ft-heading').textContent='';$('.ft-from').textContent='';$('.ft-xy').textContent='';
          $('.ft-skew').textContent='';$('.ft-bin').textContent='';$('.ft-facing').textContent='';
          $('.ft-foot').textContent=t('Select an input.','请选择输入。');$('.ft-selected').textContent='';
          scores(null,null);slot.value=127;drawInput($('.ft-ink canvas'),new Uint8Array(784));drawFeatures(grid);
          $('.ft-params').classList.add('ft-empty');return;
        }
        $('.ft-params').classList.remove('ft-empty');
        const geom=state.geom;
        $('.ft-from').textContent=localName()+(clip?t(' · clipped',' · 裁边'):'');
        $('.ft-facing').textContent=!e?t('Input 28 × 28','输入 28 × 28'):
          spin?t('View ','视角 ')+(seen+1)+'/4 · +'+seen*90+'°'+(facing.disabled?'':' ›'):t('Single · 28 × 28','单视角 · 28 × 28');
        const active=focus!==null||score?k:null;
        slot.value=k;
        if(pane===0){
          drawInput($('.ft-ink canvas'),state.plane,geom,e?.pos===3?e:null);
          $('.ft-xy').textContent=geom?'('+geom.cx.toFixed(2)+', '+geom.cy.toFixed(2)+')':t('Center —','重心 —');
          $('.ft-xy').title=geom?'X/m = '+geom.cx+' · Y/m = '+geom.cy:'';
          $('.ft-skew').textContent=geom?'a '+geom.skew.toFixed(3)+' · m '+Math.round(geom.mass):'a — · m —';
          $('.ft-skew').title=geom?'a = '+geom.skew+' · m = '+geom.mass:'';
          $('.ft-heading').textContent=score?(128-score.ix)+'/128':'—';
          scores(score?.scores,selected);
          const s=selected!=null?selected:score?score.scores.indexOf(Math.max(...score.scores)):null;
          const val=$('.ft-selected');
          val.textContent=s!=null&&score?s+' · Δ '+fmt(score.delta[s]):t('Select a score','可点选分数');
          val.title=s!=null&&score?'S = '+score.scores[s]+' · Δ = '+score.delta[s]:'';
          drawFeatures(grid,bins,active);
          grid.tabIndex=bins?0:-1;grid.setAttribute('aria-valuenow',k);
          const ben=$('.ft-bin');
          ben.textContent=active!=null?'b['+k+'] '+fmt(bins?.[k]):bins?'max '+fmt(Math.max(...bins)):'b[128]';
          ben.title=bins&&active!=null?'b['+k+'] = '+bins[k]:t('Click a cell to inspect it.','点击色块查看精确值。');
          grid.setAttribute('aria-valuetext',ben.textContent);
          const foot=$('.ft-foot');
          foot.textContent=e?.last?t('Chosen view ','胜出视角 ')+best.view*90+'° · '+fmt(best.value):
            score?'b['+score.ix+'] · '+Array.from(score.bytes).join(' ')+' · '+(score.offset+score.bytes.length)+' / '+variants[model.id].packed+' B':
            e?.pos===3?t('Pixels ','像素 ')+e.from+' → '+e.to:
            geom?t('Orange line · fitted tilt','橙线表示估计的倾斜'):t('Step into the classifier.','单步进入分类程序。');
        }else if(pane===2){
          const group=pack[k],at=state.start+127-k;
          const event=at<=e?.step?historyFrames[at]?.e:null;
          $('.ft-follow').setAttribute('aria-pressed',String(focus==null));
          $('.ft-pack').textContent=(score?score.offset+score.bytes.length:0)+' / '+variants[model.id].packed+' B';
          $('.ft-address').textContent='s['+group.pos+'…'+(group.pos+group.chunk.length-1)+']';
          const bytes=event?.bytes||group.chunk;
          $('.ft-byte').textContent=String.fromCharCode(...bytes)+' · '+Array.from(bytes).join(' ');
          $('.ft-weight').textContent='b['+k+'] '+fmt(bins?.[k])+' · '+t('gain ','系数 ')+group.gain+
            (event?' · pow '+fmt(event.power):t(' · unread',' · 未读'));
          rows.forEach((cells,i)=>{
            const values=[i,group.signed[i],event?.delta[i],event?.scores[i]];
            cells.forEach((cell,j)=>{
              cell.textContent=j<2?String(values[j]):fmt(values[j]);cell.title=values[j]==null?'':String(values[j]);
            });
          });
        }
      }
      tab(0);
      return {
        files:()=>source.files,
        ready(info){
          live=info.live;
          const state=$('.ft-status');
          state.textContent=live?'JSPI':t('Review','回看');
          const msg=live?t('The author’s WebAssembly pauses inside f. ','作者的 WebAssembly 在 f 内部逐步暂停。'):
            t('This browser runs f to completion, then reviews captured states. ','此浏览器先完整运行 f，再按顺序回看实测状态。');
          state.title=msg;
          const note=$('.exec-note');
          if(note)note.textContent=t('Each entry maps to a section of C line 3. Select a stop to revisit the actual view. × counts entries on a call path since the last stop.',
            '列表编号对应 C 第 3 行的分段。可点选回看当时视角。× 统计上次暂停以来同一路径的调用次数。');
          api.note(msg+t('Sections split C line 3. The original code loads from GitHub. The four-view test covers quarter turns only.',
            '分段对应 C 第 3 行。代码从 GitHub 原仓加载。四视角仅核验直角旋转。'));
          queueMicrotask(()=>start(index));return null;
        },
        program(c){
          config=c;historyFrames=[];focus=null;selected=null;
          pack=parameters(c.model.id,c.model.text);
          return source.build(c);
        },
        value:e=>summary(e,t),
        received(e){
          e.step=historyFrames.length;
          historyFrames.push(snapshot(historyFrames.at(-1),e));
        },
        paint(e,c){
          if(!e?.last)after=null;
          current=c?(e?historyFrames[e.step]:{plane:c.pixels}):null;
          if(!c){historyFrames=[];config=null}
          bench.dataset.ftModel=c?.model.id||'';
          bench.dataset.ftPos=e?.pos||0;bench.dataset.ftView=e?.view??'';
          bench.dataset.ftLabel=e?.label??'';bench.dataset.ftBin=current?.score?.ix??'';
          bench.dataset.ftLive=String(live);
          if(c)source.sync(e);
          draw();
        }
      };
    }
  });
}
