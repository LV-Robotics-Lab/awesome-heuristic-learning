import {locate,magnify} from './mask.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {names,rules} from './tasks.js';
export {settings} from './tasks.js';

function element(tag,cls,text){
  const e=document.createElement(tag);
  e.className=cls;
  if(text)e.textContent=text;
  return e;
}
function styles(){
  if(document.getElementById('hl15mw-sheet'))return;
  const s=element('link','');
  s.id='hl15mw-sheet';s.rel='stylesheet';s.href=new URL('./style.css',import.meta.url);
  document.head.append(s);
}
function photoBox(t){
  const pane=element('div','mw-sensor'),zoom=element('button','mw-zoom');
  const canvas=element('canvas','mw-pixels'),caption=element('span','mw-caption');
  const menu=element('select','mw-history');
  menu.setAttribute('aria-label',t('Inspect a captured image','查看实际读到的图像'));
  zoom.type='button';zoom.append(canvas,caption);
  const mode=element('button','mw-mask'),row=element('div','mw-photo-row');
  row.append(menu,mode);pane.append(zoom,row);
  mode.type='button';
  mode.title=t('Inspect the ball pixels in the latest top image. Orange marks the chosen region. Cyan marks other regions.',
    '检查最近一次俯拍的球面分色。橙色是策略选中的区域，蓝色标出其他区域。');
  let masked=false;
  canvas.width=canvas.height=384;
  const ctx=canvas.getContext('2d',{alpha:false}),data=ctx.createImageData(384,384);
  const frames=[];
  function expand(large){
    zoom.setAttribute('aria-expanded',String(large));
    pane.classList.toggle('large',large);
    zoom.title=large?t('Shrink observation','缩小观测图'):t('Enlarge and inspect observations','放大并检查历次观测');
  }
  function reset(){masked=false;frames.length=0;expand(false);pane.hidden=true;menu.replaceChildren()}
  function label(item){
    return (item.role==='policy'?'RGB '+item.camera:t('Eval','评测')+' 4')+' · '+item.k;
  }
  function paint(n){
    const item=frames[n];if(!item)return;
    const rgb=item.rgb;
    for(let i=0,j=0;i<rgb.length;){
      data.data[j++]=rgb[i++];data.data[j++]=rgb[i++];data.data[j++]=rgb[i++];data.data[j++]=255;
    }
    ctx.putImageData(data,0,0);
    menu.value=String(n);pane.hidden=false;
    if(masked&&item.detection)magnify(ctx,item,t);
    mode.hidden=!frames.some(f=>f.detection);
    mode.setAttribute('aria-pressed',String(masked));
    mode.textContent=masked?t('Raw RGB','原图'):t('Ball pixels','球心分色');
    caption.textContent=label(item)+(masked?' · 8×':'');
    zoom.setAttribute('aria-label',caption.textContent);
  }
  function hide(){masked=false;expand(false);paint(frames.length-1)}
  reset();
  zoom.onclick=()=>pane.classList.contains('large')?hide():expand(true);
  menu.onchange=()=>{masked=false;paint(+menu.value)};
  mode.onclick=()=>{
    const f=frames[+menu.value];
    masked=!masked;
    const n=f?.detection?+menu.value:frames.findLastIndex(x=>x.detection);
    if(n>=0)paint(n);
  };
  pane.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide();zoom.focus()}};
  return {pane,hide,reset,add(items,total){
    if(frames.length===total)return;
    for(const f of items){
      const name=f.role==='before'?t('Before opening','松爪前'):f.role==='end'?t('Final evaluation','末步判分'):
        f.camera===0?t('Top','俯视'):t('Corner ','斜视 ')+f.camera;
      const brief=f.role==='before'?t('Before','松爪前'):f.role==='end'?t('Final','末步'):
        f.camera===0?t('Top','俯视'):'RGB '+f.camera;
      const option=new Option('#'+(frames.length+1)+' '+brief+' · '+f.k,frames.length);
      option.title=name+' · '+t('step ','步 ')+f.k;
      menu.add(option);
      if(f.centre)f.detection=locate(f.rgb,f.centre);
      frames.push(f);
    }
    if(masked&&pane.classList.contains('large'))return;
    paint(frames.length-1);
  }};
}

export function controls({panel,t,options,reload,send}){
  styles();
  const {task,index,kind,seed,lens='classic',stop='read'}=options;
  const q=selector=>panel.querySelector(selector);
  q('.bench').classList.add('tabletop','hl15mw','myjepa');
  const header=q('.stage-head');
  header.querySelector('strong')?.remove();
  function go(next=task,actor=kind,layout=index,draw=lens,point=stop){
    const url=new URL(location.href);
    url.searchParams.set('task',next);
    if(next==='StickPull'&&point!=='read')url.searchParams.set('revision',point);
    else url.searchParams.delete('revision');
    if(draw==='vertex')url.searchParams.set('draw',draw);
    else url.searchParams.delete('draw');
    if(next==='Basketball')url.searchParams.set('actor',actor);
    else url.searchParams.delete('actor');
    url.searchParams.set('layout',layout);url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  }
  const tasks=element('select','table-task');
  tasks.setAttribute('aria-label',t('Meta-World task','Meta-World 任务'));
  for(const [key,label] of Object.entries(names))tasks.add(new Option(t(...label),key));
  tasks.value=task;
  tasks.onchange=()=>go(tasks.value,tasks.value==='Basketball'?'timed':'quality',index);
  const field=element('div','mj-number'),input=element('input','table-layout');
  input.type='number';input.min='1';input.max='500';input.value=String(index);
  input.setAttribute('aria-label',t('Trial number, 1 to 500','案例编号，1 至 500'));
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
  input.onchange=()=>{
    const n=input.valueAsNumber;
    if(!Number.isInteger(n)||n<1||n>500||n===index)input.value=String(index);
    else go(task,kind,n);
  };
  function neighbor(d){
    const btn=element('button','mj-neighbor',d<0?'‹':'›');
    btn.type='button';btn.title=d<0?t('Previous start','上个起点'):t('Next start','下个起点');
    btn.setAttribute('aria-label',btn.title);
    btn.onclick=()=>go(task,kind,(index-1+d+500)%500+1);
    return btn;
  }
  field.append(neighbor(-1),input,element('span','mj-count','/ 500'),neighbor(1));
  header.insertBefore(tasks,q('.elapsed'));header.insertBefore(field,q('.elapsed'));
  const tools=element('div','mw-tools'),reading=element('output','mw-reading');
  let exceptions;
  if(task==='Basketball'){
    const actor=element('select','mw-variant');
    actor.setAttribute('aria-label',t('Program and start set','程序和起点集'));
    for(const [id,label] of [
      ['timed',t('Paired · timed','配对 · 定时松爪')],
      ['paired',t('Paired · regular','配对 · 常规')],
      ['quality',t('Suite · regular','十项集 · 常规')]])actor.add(new Option(label,id));
    actor.value=kind;actor.onchange=()=>go(task,actor.value);
    tools.append(actor);
  }else if(task==='StickPull'){
    const fail=element('select','mw-variant');
    fail.setAttribute('aria-label',t('Published misses','作者记录的未达标起点'));
    exceptions=fail;
    fail.add(new Option(t('Published misses','作者未达标起点'),''));
    fail.onchange=()=>{if(fail.value)go(task,kind,+fail.value)};
    tools.append(fail);
  }else tools.append(element('span','mw-group',t('Suite','十项集')));
  const start=element('span','mw-seed',t('Seed ','种子 ')+seed);
  tools.append(start,reading);
  header.after(tools);
  const intro=task==='Basketball'?(kind==='quality'?
      t('The suite uses a different set of 500 seeds. ','十项集另用 500 个种子。'):
      t('Compare paired releases on the same start. ','用相同起点对照两种松爪时机。')):'';
  q('.blurb').textContent=intro+t(...rules[task])+t(' Tap the inset for the captured views.','点小窗查看历次取景。');
  const compare=element('div','mw-optics');
  const family=element('label','mw-lens-label',t('RGB shading','相机着色'));
  const shading=element('select','mw-lens');
  shading.add(new Option(t('MuJoCo normals','MuJoCo 法线'),'classic'));
  shading.add(new Option(t('Vertex only','仅顶点法线'),'vertex'));
  shading.title=t('MuJoCo uses a face normal at a sharp, untextured corner. Switch to plain vertex normals to isolate its effect on RGB.',
    'MuJoCo 在没有纹理坐标的网格折角处可改用面法线。切换为仅顶点法线，观察它对图像的影响。');
  shading.value=lens;
  shading.onchange=()=>go(task,kind,index,shading.value);
  family.append(shading);compare.append(family);
  function example(n,label){
    const b=element('button','mw-example',label+' #'+n);
    b.type='button';b.onclick=()=>go(task,kind,n);
    b.setAttribute('aria-pressed',String(index===n));
    compare.append(b);
  }
  if(task==='Basketball'){
    example(kind==='quality'?118:254,t('Inspect ball','查看球心'));
    if(index!==1)example(1,t('Return to','起点'));
    else compare.append(element('span','mw-tip',t('Enlarge RGB to inspect the ball pixels.','放大相机，再点「球心分色」。')));
  }else if(task==='Assembly'){
    example(8,t('Timing','时机'));example(46,t('Timing','时机'));
  }else if(task==='BoxClose'){
    example(312,t('Handle','把手'));
  }else if(task==='StickPull'){
    const tag=element('label','mw-lens-label',t('Jump to','跳到'));
    const picker=element('select','mw-lens mw-stop');
    for(const [key,label] of [['read',t('First read','首次读图')],['hit',t('First pass','首次达标')],['loss',t('First loss','达标后首次失分')]])
      picker.add(new Option(label,key));
    picker.value=stop;
    picker.onchange=()=>go(task,kind,index,lens,picker.value);
    tag.append(picker);compare.append(tag);
    example(43,t('Slot','开口'));example(74,t('Tip','杆尖'));
    if(stop!=='read')compare.append(element('span','mw-tip',t('If the event never occurs, the run ends at 500.','若未触发，则计算至第 500 步。')));
  }
  // The reader's comparison loads after the worker options are selected.
  // No reference data is sent to the worker or used to compute the score.
  const paper=element('span','mw-paper');
  paper.hidden=true;
  compare.append(paper);
  q('.lab-caption').append(compare);
  let live,published;
  function compareEnd(result){
    live=result;
    if(published===undefined)return;
    const last=published>0,first=Math.abs(published);
    const verdict=result&&(result.any!==!!first||result.last!==last);
    const timing=result&&first!==(result.first||0);
    paper.classList.toggle('diff',!!(verdict||timing));
    const diff=verdict?t(' · Verdict differs',' · 判定有别'):timing?t(' · Timing differs',' · 首步有别'):'';
    paper.textContent=t('Published · ','作者记录 · ')+(first?t('First #','首次 #')+first:t('Any ×','曾达标 ×'))+
      t(' · Final ',' · 末步 ')+(last?'✓':'×')+diff;
    paper.hidden=false;
  }
  import('./published.js').then(ref=>{
    const series=ref.published[kind==='quality'?task:kind];
    published=series[index-1];
    compareEnd(live);
    if(exceptions){
      for(const miss of [true,false])series.forEach((value,i)=>{
        if(miss?value!==0:value>=0)return;
        const label=miss?t('Miss in study #','原作未达标 #'):t('Final miss #','原作末步失分 #');
        exceptions.add(new Option(label+(i+1),i+1));
      });
      exceptions.add(new Option(t('Tip check #74','杆尖检查 #74'),74));
      exceptions.add(new Option(t('Try #1','试第 1 组'),1));
      if(published<=0||index===74)exceptions.value=index;
    }
  }).catch(()=>{paper.textContent=t('Published result unavailable','作者记录暂不可用');paper.hidden=false});

  const camera=photoBox(t);
  const marker=element('div','mw-marker');
  const stamp=element('span','mw-hit'),detail=element('span','mw-command');
  marker.append(stamp,detail);
  const hint=element('span','mw-step');
  tools.append(hint);
  hint.setAttribute('aria-label',t('Live evaluator','当前判分'));
  const release=kind!=='quality';
  const jump=element('button','mw-jump',release?t('To release','松爪前'):
    stop==='hit'?t('First pass','首次达标'):stop==='loss'?t('First loss','首次失分'):t('First read','首次读图'));
  jump.type='button';
  jump.title=release?t('Reset and run to the side image just before the open command','从头计算到发出张开指令前的侧视图'):
    stop==='hit'?t('Reset and run to first success or the end','从头计算到首次达标或结束'):
    stop==='loss'?t('Reset and run to the first missed step after a success, or the end','从头计算到达标后首次失分，或结束'):
    t('Reset and run to the first requested observation','从头计算到程序首次读图');
  jump.onclick=()=>{camera.hide();jump.disabled=true;send('checkpoint')};
  let mark,main;
  function paint(state){
    const s=state.mw;
    if(!s)return;
    if(state.reset)camera.reset();
    if(state.reset||s.result!==live)compareEnd(s.result);
    if(state.reset||state.checkpoint||state.finished)jump.disabled=false;
    const reached=release?s.stage==='pre'||!!s.release:stop==='hit'?!!s.first:
      stop==='loss'?!!s.firstLoss:s.reads>0;
    jump.hidden=reached&&!s.result;
    if(s.photos?.length)camera.add(s.photos,s.reads+s.reports);
    if(s.origin&&!mark){
      const name=main=s.origin[0];
      mark=sourceTrace(panel,t,name,'dispatch.py',name==='policy.py'?'':'policy.py');
    }
    if(s.origin&&mark){
      const [file,line]=s.origin;
      const key=file===main?line:file==='dispatch.py'?-line:file==='policy.py'?-10000-line:undefined;
      mark([],key);
      if(!q('.compact').hidden&&!['action','image','tip','path','cap'].includes(s.stage)){
        const out=q('.watch output');
        out.title=t('Generator paused at ','生成器暂停在 ')+s.origin[0]+':'+s.origin[1];
      }
    }else mark?.([]);
    const passed=s.status?.ok;
    const status=s.error?t('Policy error','程序报错'):s.step===0?t('Ready','就绪'):
      s.rated!==s.step?t('Checking','判分中'):passed?t('In range','达标'):t('Outside','未达标');
    hint.textContent=status;
    hint.classList.toggle('yes',!!passed);
    hint.title=s.error||s.status?.check||'';
    let info=t('RGB reads ','策略读图 ')+s.reads;
    if(s.status)info+=' · '+(1000*s.status.gap).toFixed(1)+' mm';
    reading.value=info;reading.title=info;
    marker.hidden=!s.step&&!s.command;
    stamp.textContent=s.stage==='pre'?t('Before opening','张开前'):s.release?t('Open cmd #','松爪指令 #')+s.release:
      s.first?t('First #','首次 #')+s.first:t('Command','动作');
    if(s.status?.tipOffset&&(s.result||state.checkpoint||(s.stage==='success'&&!q('.bench.playing')))){
      stamp.textContent=s.status.inserted?t('Tip in · xyz mm','杆尖已插入 · xyz 毫米'):t('Tip out · xyz mm','杆尖在外 · xyz 毫米');
      detail.textContent=s.status.tipOffset.map(d=>{
        const mm=d*1000;
        return mm&&Math.abs(mm)<.001?mm.toPrecision(2):mm.toFixed(3);
      }).join(' ');
      marker.title=t('Tip relative to slot, mm. x ≥ 0, |y| ≤ 40 and |z| ≤ 60.','杆尖相对开口的位置，单位毫米。x ≥ 0、|y| ≤ 40、|z| ≤ 60。');
    }else if(s.result&&kind!=='quality'){
      stamp.textContent=t('Open + pass ×','张开达标 ×')+s.openStreak;
      detail.textContent=s.delta==null?t('No gap','无距离值'):'Δ '+s.delta.toFixed(1)+' px';
      marker.title=t('Final success streak with an open command and change in projected separation. This image test cannot measure contact.',
        '末步向前连续达标且指令张开的步数，以及投影距离变化。图像判据不能测量接触。');
    }else{
      const a=s.command;
      detail.textContent=a?a.map(v=>v.toFixed(2)).join(' '):'';
      marker.title=t('Action x y z grip. Negative opens.','动作 x y z 夹爪。负值张开。');
    }
  }
  return {liveSource:true,paint,hide:camera.hide,mount(){q('.viewport').append(camera.pane,marker,jump)}};
}
