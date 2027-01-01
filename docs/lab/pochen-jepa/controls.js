import {menus} from '../jepa2265/controls.js';
import {cases,settings} from './trials.js';
import {tasks,summary} from './guide.js';
import {functions} from './probes.js';

export {settings};

function node(tag,cls,parent,text){
  const e=document.createElement(tag);
  e.className=cls;
  if(text!==undefined)e.textContent=text;
  if(tag==='button')e.type='button';
  parent.append(e);
  return e;
}
function change(e,text){if(e.textContent!==text)e.textContent=text}
function enableStyles(){
  if(document.getElementById('pochen-css'))return;
  const link=node('link','',document.head);
  link.id='pochen-css';link.rel='stylesheet';link.href=new URL('style.css',import.meta.url);
}
function highlight(panel,t){
  const raw=panel.querySelector('.compact'),area=panel.querySelector('.scrollcode');
  const output=panel.querySelector('.watch output');
  let text,offsets,active;
  return p=>{
    const marks=globalThis.CSS?.highlights;
    if(raw.hidden){
      if(text)marks?.delete('pochen-line');
      text=null;
      return;
    }
    if(text!==raw.firstChild){
      active=0;text=raw.firstChild;
      let at=0;
      offsets=text.data.split('\n').map(line=>{
        const pair=[at,at+line.length];at+=line.length+1;return pair;
      });
    }
    const n=p.line;
    if(!n){active=0;marks?.delete('pochen-line');return}
    change(output,'lib.rs · L'+n+' · '+(functions[p.stack.at(-1)]||'run')+'()');
    output.title=t('Rust suspended at ','Rust 暂停在 ')+'L'+n;
    if(active===n)return;
    active=n;
    const [a]=offsets[n-1],last={133:137,396:401,751:754}[n]||n;
    const [,b]=offsets[last-1],r=document.createRange();
    r.setStart(text,a);r.setEnd(text,b);
    if(marks&&globalThis.Highlight)marks.set('pochen-line',new Highlight(r));
    const frame=area.getBoundingClientRect(),line=r.getBoundingClientRect();
    if(line.top<frame.top||line.bottom>frame.bottom)area.scrollTop+=line.top-frame.top-frame.height*.36;
  };
}

function monitor(panel,t){
  const root=document.createElement('div');root.className='pc-monitor';
  const zoom=node('button','pc-zoom',root),canvas=node('canvas','pc-image',zoom);
  canvas.width=320;canvas.height=240;
  const head=node('span','pc-photo-id',zoom);
  const bar=node('div','pc-switch',root);
  const raw=node('button','',bar,'RGB'),mask=node('button','',bar,t('Mask','掩码'));
  const meta=node('div','pc-photo-note',root);
  raw.title=t('Exact bytes returned to Rust','控制器收到的原始 RGB');
  mask.title=t('Pixels kept by the last Rust scan','上一次 Rust 扫描留下的像素');
  const ctx=canvas.getContext('2d',{alpha:false}),out=ctx.createImageData(320,240);
  const colors=[[0,0,0],[98,178,255],[70,235,151],[255,103,100],[255,225,61],[255,228,76],[253,247,240],[255,104,68]];
  let pixels,selected,showMask=false,expanded=false;
  function size(on){
    expanded=on;
    root.classList.toggle('pc-big',on);
    const view=root.parentElement;
    root.style.width=on&&view?Math.min(440,view.clientWidth-22,(view.clientHeight-77)*4/3)+'px':'';
    zoom.setAttribute('aria-expanded',String(on));
    zoom.title=on?t('Shrink camera','收起相机'):t('Enlarge camera','放大相机');
  }
  size(false);
  zoom.onclick=()=>size(!expanded);
  root.onkeydown=e=>{if(e.key==='Escape'){size(false);e.stopPropagation()}};
  function paint(){
    mask.disabled=!selected;
    mask.textContent=selected?.delta?t('Δ RGB','帧差'):t('Mask','掩码');
    mask.title=selected?.delta?t('Red marks a sum of channel differences above 55.','红色标出三通道绝对差之和大于 55 的像素。'):
      t('Pixels kept by the last Rust scan','上一次 Rust 扫描留下的像素');
    const overlay=showMask&&!!selected;
    mask.setAttribute('aria-pressed',String(overlay));
    raw.setAttribute('aria-pressed',String(!overlay));
    if(!pixels)return;
    const a=out.data;
    for(let i=0,j=0,k=0;i<76800;i++){
      const tag=overlay&&selected.mask[i];
      const factor=overlay?(tag ? .24 : .36):1;
      for(let c=0;c<3;c++)a[k++]=pixels[j++]*factor+(tag?colors[tag][c]*.76:0);
      a[k++]=255;
    }
    ctx.putImageData(out,0,0);
    if(overlay){
      ctx.strokeStyle='rgba(255,255,255,.78)';ctx.lineWidth=1;
      const {x0,x1,y0,y1}=selected;
      ctx.strokeRect(x0+.5,y0+.5,x1-x0-1,y1-y0-1);
    }
    change(meta,overlay?selected.count+' px · '+(selected.delta?t('RGB change > 55','差值 > 55'):t('retained','保留')):t('Input · 320 × 240','原图 · 320 × 240'));
  }
  canvas.onpointermove=e=>{
    if(!pixels||!expanded)return;
    const r=canvas.getBoundingClientRect();
    const u=Math.max(0,Math.min(319,Math.floor((e.clientX-r.left)*320/r.width)));
    const v=Math.max(0,Math.min(239,Math.floor((e.clientY-r.top)*240/r.height)));
    const pos=(v*320+u)*3;
    change(meta,'('+u+', '+v+') · RGB '+pixels[pos]+' '+pixels[pos+1]+' '+pixels[pos+2]);
  };
  canvas.onpointerleave=()=>{if(expanded)paint()};
  raw.onclick=()=>{showMask=false;paint()};
  mask.onclick=()=>{showMask=true;paint()};
  return {
    mount(){panel.querySelector('.viewport').append(root);root.hidden=true},
    render(p,bookmark){
      if(!p.image){root.hidden=true;pixels=selected=null;size(false);return}
      if(p.pixels){
        pixels=p.pixels;selected=null;root.hidden=false;
        root.dataset.request=p.image;
        root.dataset.exposure=p.at;
        root.dataset.camera=p.which;
        const name=t(...[['Head','头部'],['Left wrist','左腕'],['Right wrist','右腕']][p.which]);
        const badge=p.origin==='stale'?t('Frozen','冻结'):p.origin==='gray'?t('Gray','纯灰'):name;
        const label=badge+' · '+(p.at*.002).toFixed(2)+' s';
        change(head,label);
        const short=p.origin==='live'?t(['Head','L','R'][p.which],name):badge;
        head.dataset.short=short+' · '+(p.at*.002).toFixed(2)+' s';
        zoom.setAttribute('aria-label',label+' · '+t('Camera image ','相机图像 ')+p.image);
      }
      if(p.mask)selected=p.mask;
      if(bookmark&&selected?.delta)showMask=true;
      if(p.pixels||p.mask)paint();
    }
  };
}

const phaseLabels={
  363:['Find case','定位收纳盒'],379:['Find cube','定位方块'],384:['Read letters','识别字母'],387:['Find pens','定位笔'],
  403:['Find empty well','寻找空槽'],434:['Count dark pixels','统计暗像素'],441:['Locate bud','定位耳机'],
  451:['Pick up','拾取'],452:['Lift earbud','抬升耳机'],453:['Move right arm','右臂靠近'],
  454:['Align fingers','对齐两爪'],455:['Right closes','右爪闭合'],456:['Left opens','左爪松开'],457:['Withdraw','左臂撤离'],
  458:['Park left','左臂归位'],462:['Seat earbud','耳机入槽'],465:['Close lid','合盖'],
  486:['Reach right','右臂抓取'],487:['Reposition','调整位置'],493:['Lift cube','抬升方块'],
  494:['Present cube','递出方块'],499:['Align right','右臂对准'],500:['Approach','接近方块'],
  501:['Dual grip','双爪夹持'],504:['Twist face','转动顶层'],506:['Release','松爪'],509:['Return cube','放回方块'],
  515:['Pick up','拾取'],516:['Return cube','放回方块'],533:['Check drift','检查偏移'],536:['Regrasp','再抓'],537:['Correct drift','修正偏移'],
  559:['Change in RGB','图像变化'],561:['Wait','等待'],594:['Wait','等待'],599:['Settle','等待静止'],
  611:['Wrist close-up','手腕特写'],628:['Check motion','检查移动'],640:['Approach','接近字母'],
  641:['Descend','下探'],642:['Grip','夹紧'],643:['Lift','抬升'],644:['Transfer','移动'],645:['Lower','下降'],
  646:['Release','松爪'],647:['Raise','抬起'],649:['Retry','重试'],684:['Inspect pose','复核位姿'],
  705:['Correct pose','修正位姿'],706:['Descend','下探'],707:['Grip','夹紧'],708:['Lift','抬升'],
  709:['Transfer','移动'],710:['Lower','下降'],711:['Release','松爪'],712:['Raise','抬起'],
  740:['Check pen','定位笔'],757:['Lift pen','提笔'],762:['Raise','抬升'],763:['Stop swing','等待停摆'],773:['Insert pen','插笔']
};
function jointPanel(panel,button,t){
  let frame,latest,caption;
  const rows=[];
  button.setAttribute('aria-expanded','false');
  const hint=t('Inspect the fourteen control targets and the actual joints.',
    '查看 14 项控制目标和相应关节的实际位置。');
  button.title=hint;
  button.setAttribute('aria-label',hint);
  function draw(){
    if(!latest||!frame||frame.hidden)return;
    const {measured,targets,kind}=latest;
    change(caption,kind==='action'?t('Rust request · before write','Rust 请求 · 待写入'):
      t('Actuators · current command','执行器 · 当前指令'));
    for(let i=0;i<7;i++){
      for(let arm=0;arm<2;arm++){
        const n=arm*2,scale=i===6?1000:1,digits=i===6?2:3;
        change(rows[i][n],(measured[8*arm+i]*scale).toFixed(digits));
        change(rows[i][n+1],(targets[7*arm+i]*scale).toFixed(digits));
      }
    }
  }
  function visible(on){
    if(!frame)return;
    frame.hidden=!on;
    button.setAttribute('aria-expanded',String(on));
    draw();
  }
  button.onclick=()=>visible(frame?.hidden);
  button.onkeydown=e=>{if(e.key==='Escape')visible(false)};
  return {
    mount(){
      frame=node('div','pc-joints',panel.querySelector('.viewport'));
      frame.hidden=true;
      frame.id='pc-joints';button.setAttribute('aria-controls',frame.id);
      caption=node('b','pc-cap',frame,'');
      const close=node('button','pc-hide',frame,'×');
      close.setAttribute('aria-label',t('Close joint values','关闭关节读数'));
      close.onclick=()=>visible(false);
      frame.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();visible(false)}};
      const grid=node('table','',frame);
      const head=node('thead','',grid),top=node('tr','',head),sub=node('tr','',head);
      node('th','',top,'');
      node('th','pc-left',top,t('Left','左臂')).colSpan=2;
      node('th','pc-right',top,t('Right','右臂')).colSpan=2;
      node('th','',sub,'rad');
      for(let i=0;i<2;i++){
        node('th','',sub,t('Actual','实际'));
        node('th','',sub,t('Target','目标'));
      }
      const body=node('tbody','',grid);
      for(let i=0;i<7;i++){
        const tr=node('tr','',body);
        node('th','',tr,i===6?t('mm','毫米'):'q'+(i+1));
        rows.push(Array.from({length:4},(_,j)=>node('td',j%2?'pc-want':'',tr)));
      }
    },
    render(p){latest=p;draw()}
  };
}

function controlSlide(root,t,name){
  const row=node('span','pc-arm',root);
  node('b','',row,name);
  const axis=node('span','pc-axis',row);
  const measured=node('i','',axis),goal=node('em','',axis),n=node('span','',row);
  row.title=t('Finger slide in mm. Bar shows the simulated position, tick shows its command.','单侧手指滑动量，单位毫米。色条为实际位置，白线为指令位置。');
  const pct=v=>Math.max(0,Math.min(100,v/.4))+'%';
  return (a,b)=>{
    measured.style.width=pct(a);
    goal.style.left=pct(b);
    change(n,a.toFixed(1)+' / '+b.toFixed(1));
  };
}

// The native gallery camera is separate from Scene.see(). The close-up uses
// the object's actual position as a stationary orbit centre. Ordinary mouse
// and touch rotation keep working with both presets.
function framing(panel,task,t){
  const view=panel.querySelector('.viewport'),home=panel.querySelector('.home');
  let button,camera,wide,focus,setting=false,detail=false;
  function label(on){
    detail=on;
    button.textContent=on?t('Wide','全景'):t('Close-up','近看');
    button.title=on?t('Return to both arms','返回双臂全景'):t('Focus here. The RGB input stays fixed.','以当前物体为中心放大。不会改变控制器收到的图像。');
    button.setAttribute('aria-pressed',String(on));
  }
  function choose(on){
    if(!camera||!focus||home.disabled)return;
    if(on){
      // An elevated oblique view shows the bud between the two tips.
      // At table height, look across the center to avoid the nearer base.
      const ear=focus[2]>.075?[-.117,-.205,.455]:
        focus[0]>0?[-.266,-.362,.237]:[.249,-.342,.315];
      const offset=task==='airpods_insertion'?ear:
        task==='cube_turn'?[.19,-.40,.26]:
        task==='marker_insertion'?[.13,-.48,.26]:[.04,-.43,.48];
      camera.target=focus.slice();
      camera.eye=focus.map((v,i)=>v+offset[i]);
    }else Object.assign(camera,wide);
    label(on);
    setting=true;
    try{home.click()}finally{setting=false}
  }
  home.addEventListener('click',()=>{
    if(!setting&&camera){
      Object.assign(camera,wide);label(false);
    }
  },true);
  return {
    mount(){
      button=node('button','pc-focus',view);
      label(false);
      button.onclick=()=>choose(!detail);
    },
    render(s){
      if(!camera&&s.camera){
        camera=s.camera;
        wide={eye:camera.eye,target:camera.target};
      }
      focus=s.pochen.focus;
      if(s.reset&&s.checkpoint)choose(true);
      else if(s.reset&&detail)choose(false);
      else if(s.finished&&detail)choose(true);
    }
  };
}
export function controls(ctx){
  enableStyles();
  const {panel,t,options,reload,send}=ctx,{task,split,layout}=options;
  const stage=panel.querySelector('.stage'),bench=panel.querySelector('.bench');
  bench.classList.add('pc');
  const select=menus(ctx,(key,value)=>{
    const u=new URL(location.href),p=u.searchParams;
    const current=key==='task'?value:task;
    const set=key==='revision'?value:split;
    p.delete('revision');p.delete('line');p.delete('split');
    const input=key==='sight'?value:options.sight;
    if(input==='live'||(input==='stale'&&current!=='jepa_perturbation'))p.delete('sight');
    else p.set('sight',input);
    p.set('task',current);
    p.set('layout',key==='layout'?value:key==='sight'?layout:cases(current,set)[0]);
    history.replaceState(null,'',u);reload();
  });
  select('task',t('Task','任务'),Object.entries(tasks(t)),task);
  const splits={standard:t('Standard','标准'),perturbed:t('Wider','加大扰动'),dev:t('Dev','开发集')};
  select('revision',t('Input distribution','开局分布'),Object.entries(splits),split);
  const ids=cases(task,split);
  const pick=select('layout',t('Published row, numbered from zero','公开记录，从零编号'),[],layout);
  const chosen={jepa:['perturbed-15'],jepa_perturbation:['standard-10','perturbed-13'],cube_turn:['perturbed-495'],marker_insertion:['perturbed-94','perturbed-350'],
    airpods_insertion:['perturbed-684','perturbed-856']}[task]?.filter(k=>ids.includes(k))||[];
  const option=k=>new Option('#'+k.split('-')[1],k);
  if(chosen.length){
    const highlight=document.createElement('optgroup');
    highlight.label=t('Compare','对照');
    highlight.append(...chosen.map(option));pick.add(highlight);
  }
  const list=document.createElement('optgroup');
  list.label=t('Published rows','公开开局');
  list.append(...ids.filter(k=>!chosen.includes(k)).map(option));pick.add(list);
  pick.value=layout;
  const test=select('sight',t('Camera input · original and negative controls','相机输入 · 原版和消融对照'),
    [['live',t('Live RGB','实时 RGB')],['gray',t('Gray 128','纯灰 128')],
    ...(task==='jepa_perturbation'?[['stale',t('Freeze head','冻结头图')]]:[])],options.sight);
  test.classList.add('pc-sight');
  const size=panel.querySelector('.program-size');
  size.title=t('Bytes in src/lib.rs including the native API.','src/lib.rs 的完整字节数，含原生接口。');
  const blurb=panel.querySelector('.blurb');
  const negative=options.sight==='gray'?t('Gray control. Every requested frame has value 128 on all channels. ',
      '纯灰对照。所有请求都返回三通道为 128 的图像。'):
    options.sight==='stale'?t('Frozen head control. Later head requests reuse the first head image. Wrist views remain live. ',
      '冻结头图对照。头部始终返回首次拍摄的图像，腕部仍实时拍摄。'):'';
  change(blurb,negative+summary(task,t)+t(' Only requested RGB reaches Rust. Mask shows accepted pixels. Select the finger bars to compare all 14 targets with the joints.',
    'Rust 只接收按需索取的 RGB。“掩码”显示程序留下的像素。指爪色条和白线显示实际与指令位移，单位毫米。点开可核对全部 14 项指令。'));
  const deck=node('div','pc-deck',stage);
  const data=node('div','pc-data',deck),info=node('div','pc-event',data);
  const label=node('strong','',info),value=node('span','',info);
  const hand=node('button','pc-slides',data),left=controlSlide(hand,t,t('L','左')),right=controlSlide(hand,t,t('R','右'));
  const joints=jointPanel(panel,hand,t);
  const actions=node('div','pc-actions',deck);
  actions.append(test);
  const next=node('button','pc-next',actions,t('Next image','下一帧图像'));
  const jump=node('button','pc-jump',actions,t(...{
    cube_turn:['Dual grip','双爪夹持'],marker_insertion:['First release','首支松爪'],airpods_insertion:['Handoff','双臂交接'],
    jepa:['Frame Δ','帧间变化'],jepa_perturbation:['Move 2','二次移位']
  }[task]));
  next.title=t('Run until the next camera reply or the end.','从当前位置运行到下一次返回图像或评测完成。');
  jump.title=t('Reset, then run to this event or the end.','从头计算至指定事件或结束。');
  next.disabled=jump.disabled=test.disabled=true;
  next.onclick=()=>send('sample');
  if(task==='jepa')jump.title=t('Pause at the first wait or the second head-image comparison, whichever comes first.',
    '遇到首次帧差等待或第二次头部比较时停下，取先到的事件。');
  jump.onclick=()=>send('checkpoint');
  actions.append(stage.querySelector('.pool-finish'),stage.querySelector('.home'));
  stage.insertBefore(deck,stage.querySelector('.measure'));
  const mark=highlight(panel,t),sensor=monitor(panel,t),framer=framing(panel,task,t);
  let previous,settled=false;
  // Retrospective context is loaded by the view only after Scene.score.
  // It cannot affect the Rust runtime, RGB, movement or scoring.
  const proof=node('div','pc-proof',data);
  proof.hidden=true;
  async function compare(after){
    if(settled===after)return;
    settled=after;
    proof.hidden=true;hand.hidden=false;
    if(!after||options.sight!=='live')return;
    try{
      const {misses}=await import('./reference.js');
      if(!settled)return;
      const sources={author:t('Author','作者'),native:t('Native','原生'),chrome:'Chrome'};
      proof.replaceChildren();
      for(const [source,title] of Object.entries(sources)){
        const passed=!misses[source].includes(layout);
        const pair=node('span','',proof,title+' ');
        node('b',passed?'pc-ok':'pc-err',pair,passed?'✓':'×');
        pair.setAttribute('aria-label',title+' · '+(passed?t('passed','通过'):t('failed','未通过')));
      }
      proof.title=t('Archived verdicts for this row. The current result comes from the live simulation.',
        '同一开局的历史结果。本次通过与否来自当前仿真。');
      hand.hidden=true;proof.hidden=false;
    }catch{ /* A missing comparison must never block a trial. */ }
  }
  return {
    liveSource:true,
    mount(){sensor.mount();framer.mount();joints.mount()},
    paint(s){
      const p=s.pochen;
      if(!p)return;
      const listing=panel.querySelector('.listing');
      if(listing.firstChild!==previous){
        previous=listing.firstChild;
        // Keep first-column and history line numbers equal to lib.rs. The
        // Original tab includes the skipped comments and uninstrumented rows.
        for(const row of listing.children){
          row.hidden=!row.querySelector('.statement code')?.textContent.trim();
        }
        // The active row stays equal to the source line. Show the arguments
        // of f(...) below the first line so the mask stop is intelligible.
        const source=panel.querySelector('.compact').firstChild?.data?.split('\n');
        const scan=listing.children[132]?.querySelector('code');
        if(scan&&source?.[132]?.trim()==='f('){
          node('span','pc-arguments',scan,' '+source.slice(133,137).map(s=>s.trim()).join(' '));
        }
        const evaluator=listing.children[source?.length];
        if(evaluator){
          evaluator.dataset.section=t('Evaluator · scene.py','评测环境 · scene.py');
          evaluator.classList.add('pc-evaluator');
        }
      }
      joints.render(p);
      framer.render(s);
      sensor.render(p,s.reset&&s.checkpoint);
      mark(p);
      if(s.reset||!pick.dataset.seed){
        pick.title=layout+' · '+t('Seed ','种子 ')+p.seed;
        pick.dataset.seed=p.seed;
      }
      const [a,b,c,d]=p.fingers;
      left(a,b);right(c,d);
      const [name,detail]=p.status;
      const n=p.phase;
      const ongoing=['action','ctrl','step','sample','shift'].includes(p.kind);
      const entering=p.kind==='probe'&&p.line===n&&n>=403&&!!phaseLabels[n]&&![434,533,559].includes(n);
      const phase=(ongoing||entering)&&phaseLabels[n]&&(!p.shifts||!name.includes(t('Moving block','移动字母')))?t(...phaseLabels[n]):null;
      if(settled!==Boolean(p.verdict))compare(Boolean(p.verdict));
      change(label,p.verdict?t('This run · ','本次 · ')+name:phase?phase+'  ·  L'+n:name);
      change(value,entering?'RGB '+p.frames.join(' / '):phase?name+' · '+detail:detail);
      value.title=value.textContent;
      info.dataset.result=!p.verdict?'':p.verdict.success?'pass':'miss';
      info.title=t('Head / left / right exposures ','头部、左腕、右腕曝光次数 ')+p.frames.join(' / ')+
        t(' · Image-change waits ',' · 画面变化等待 ')+p.changed+
        t(' · External moves ',' · 外部移位 ')+p.shifts+
        t(' · Back-projections ',' · 反投影 ')+p.calls[99]+t(' · Color tests ',' · 颜色判定 ')+p.calls[143];
      jump.disabled=test.disabled=false;
      next.disabled=Boolean(p.verdict);
    }
  };
}
