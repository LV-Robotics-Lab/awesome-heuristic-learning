import {showCrops} from './patches.js';
import {fixtureAt,groups,title,origin,seed} from './cases.js';
import {reason} from './guide.js';
export {stackOptions} from './cases.js';

function update(el,value){if(el.textContent!==value)el.textContent=value}
function cameraImage(canvas,frame){
  if(!frame)return false;
  const [w,h]=[1440,800];
  if(frame.byteLength!==w*h*4)throw Error('Unexpected RGB resolution');
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const pixels=new Uint8ClampedArray(frame.buffer,frame.byteOffset,frame.byteLength);
  canvas.getContext('2d').putImageData(new ImageData(pixels,w,h),0,0);
  return true;
}

export function stackControls({options,t,q,view,el,button,change,select,send}){
  if(!document.querySelector('link[data-stack-style]')){
    const link=el('link');link.rel='stylesheet';link.dataset.stackStyle='1';
    link.href=new URL('./style.css',import.meta.url);document.head.append(link);
  }
  const {index,single}=options,fixture=fixtureAt(index);
  const shell=q('.bench');shell.classList.add('stack-bench');
  const revision=select(t('Camera controller','相机控制器'),'revision',
    {recovery:t('3 views','三视图'),single:t('1 view','单视图')},options.revision,
    revision=>change({revision,layout:index}));
  revision.title=single?t('Original single-view agent','原始单视图程序'):t('Recovery with two oblique cameras','增加两路斜视的恢复控制器');
  const picker=select(t('Letters and conditions','字母与起始条件'),'layout',{},index,layout=>change({layout}));
  for(const [label,items] of groups(t)){
    const group=el('optgroup');group.label=label;
    for(const id of items){
      const option=new Option(title(id,t),id);
      option.title='#'+id+' · '+seed;group.append(option);
    }
    picker.append(group);
  }
  picker.value=String(index);
  picker.title=title(index,t)+' · '+t('Seed ','种子 ')+options.seed;
  q('.program-size').textContent=single?t('Top RGB','顶视 RGB'):t('3 × RGB','三路 RGB');
  const legend=single?
    t('One RGB camera keeps the previous location when markers disappear.','单相机在标记消失时保留旧位置。'):
    t('The oblique cameras estimate which letter is higher.','两路斜视估计哪个字母在上层。');
  const notes={
    49:t('A on P reconstructs the reported overlap. The original seed and pointer path were unavailable.','A 叠在 P 上是作者根据反馈重建的开局，原帖没有提供种子或拖动轨迹。'),
    28:t('The test slides E₂ underneath E₁. Switch cameras to compare the same disturbance.','试验将 E₂ 移到 E₁ 下方，切换相机比较同一次扰动。'),
    46:single?t('One camera has no oblique view. The same EE stack is used.','单相机本来就没有斜视，保留相同的 EE 堆叠。'):
      t('Both oblique views are blank for the first 1.8 seconds.','前 1.8 秒将两路斜视置黑。'),
    58:t('Shift drags P under A and moves E aside. Check the table at 19.010 and 32.798 seconds.',
      '按作者的 Shift 拖动把 P 移到 A 下方，再挪开 E。可在 19.010 秒和 32.798 秒查看进展。'),
    59:t('A diagonal slide can push E into J while A lands on P.',
      '斜向推移可能让 E 撞上 J，同时 A 落到 P 上。'),
    47:t('All first exposures are blank.','本例将首批相机画面全部置黑。')
  };
  const extra=fixture.test==='hand'?
    t('Finish the word, then use Stack or drag the second letter onto the first.',
      '先跑完拼字，再点「叠放」或把第二块字母拖到第一块上。'):
    notes[index]||(fixture.test==='drag'?
    t('A horizontal force moves the second piece underneath the first.','水平力把第二个字母移到第一个下面。'):
    t('Choose EE · Slide under to compare a matched disturbance.','选「EE · 移入下层」可比较相同扰动。'));
  q('.blurb').textContent=legend+' '+extra+' '+
    t('Drag loose letters to restack them. This Playground test is separate from the scored policy.',
      '拖动松散字母可重做堆叠。此交互试验单独评估，不计入原基准。');
  const info=el('div','table-status stack-info');
  const drop=el('span','stack-drop');drop.hidden=true;
  const controls=el('div','table-actions');
  const finish=button('piper-finish',t('Finish','跑完'),()=>send('finish'));
  const scripted=index===58||index===59;
  const next=button('stack-next',scripted?t('Next','下一步'):t('Next decision','下一决策'),()=>send('checkpoint'));
  const orbit=el('select','stack-view');
  orbit.title=t('Spectator camera','观察视角');
  orbit.setAttribute('aria-label',orbit.title);
  for(const [id,label] of [['close',t('Close-up','近景')],['front',t('Both arms','双臂全景')],
    ['top',t('Top','俯视')],['orbit',t('Orbit','自由视角')]]){
    const choice=new Option(label,id);choice.disabled=id==='orbit';
    orbit.add(choice);
  }
  orbit.onchange=()=>stage?.frame(orbit.value);
  next.title=t('Run to the next decision or contact check','执行到下一个决策或接触核验');
  finish.title=t('Run the current scene to the end','将当前场景运行到终点');
  const restack=button('stack-restack',t('Stack ','叠放 ')+fixture.word.at(-1)+' → '+fixture.word.at(-2),()=>send('restack'));
  restack.title=t('Release one letter above another with the author’s quick drag, then run again.',
    '按作者短拖拽试验把最后一个字母放到前一个上面，再运行。');
  restack.hidden=true;
  const canRestack=fixture.word==='JEPA'||['EE','AA','II','PP'].includes(fixture.word);
  const through=()=>stage.task.sim.count<9505?9505:16399;
  const jump=button('stack-jump','',()=>{
    if(stage.busy)return;
    stage.through(through());
    send('checkpoint');
  });
  jump.title=t('Run to the next published comparison time','执行到下一个公开对照时点');
  jump.hidden=true;
  controls.append(next,jump,finish,restack,orbit);
  const inspect=button('stack-camera','',open);
  const thumb=el('canvas','stack-thumb');
  inspect.setAttribute('aria-label',t('Inspect the actual RGB frames and grasp contacts','检查实际 RGB 画面与抓取接触'));
  const foot=el('span','',t('Camera','相机'));
  const eye=el('span','stack-eye','RGB');
  inspect.append(thumb,foot,eye);
  const sheet=el('section','table-sheet stack-sheet');
  sheet.hidden=true;sheet.setAttribute('aria-label',inspect.ariaLabel);
  const close=button('sheet-close',t('Back','返回'),hide);
  const box=el('div','stack-inspect');
  const head=el('div','stack-heading');
  head.append(el('h3','',t('Camera and contact','相机与接触')),close);
  sheet.append(head,box);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  let stage,shown=0,active=null,pane='top',expiry=0,notice='';
  function cameraButton(){
    if(orbit.value!==view.dataset.camera)orbit.value=view.dataset.camera;
  }
  function hide(){
    if(sheet.hidden)return;
    sheet.hidden=true;active=null;inspect.focus({preventScroll:true});
  }
  function open(){
    if(!stage||stage.busy)return;
    send('pause');sheet.hidden=false;box.scrollTop=0;close.focus({preventScroll:true});buildSheet();
  }
  function buildSheet(){
    const {task}=stage,{record:r,sim:s}=task;
    box.replaceChildren();
    const tabs=el('div','stack-tabs'),sensor=el('div','stack-sensor');
    const canvas=el('canvas','stack-raw-image');
    const caption=el('p','stack-caption');
    const empty=el('span','',t('No exposure yet','尚未拍摄'));
    sensor.append(canvas,empty);
    function show(value){
      pane=value;
      const frames=pane==='top'?task.latest:task.sides;
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.frame===pane));
      const ok=cameraImage(canvas,frames?.[pane]);
      canvas.hidden=!ok;empty.hidden=ok;
      caption.textContent=ok?t('Last capture','上次拍摄')+' · '+(frames.count*.002).toFixed(3)+' s · 1440 × 800 RGB':
        t('Step to the next camera call.','请单步执行到下一次相机调用。');
      if(ok&&pane!=='top')caption.textContent+=' · '+t('arms clear','双臂让开时');
    }
    for(const [key,label] of [['top',t('Overhead','顶视')],['left',t('Left','左视')],['right',t('Right','右视')]]){
      if(single&&key!=='top')continue;
      const btn=button('',label,()=>show(key));btn.dataset.frame=key;tabs.append(btn);
    }
    const zoom=button('stack-zoom',t('Zoom','放大'),()=>{
      const big=sensor.classList.toggle('stack-crop');
      update(zoom,big?t('Fit','全图'):t('Zoom','放大'));
      if(big){sensor.scrollLeft=(sensor.scrollWidth-sensor.clientWidth)/2;sensor.scrollTop=(sensor.scrollHeight-sensor.clientHeight)/2}
    });
    const controls=el('div','stack-row');controls.append(tabs,zoom);
    box.append(controls,sensor,caption);
    show(pane);
    const measure=el('div','stack-contact');
    measure.append(el('b','',t('Grasp check','抓取核验')));
    const labels=el('div','stack-grip-read');
    for(let arm=0;arm<2;arm++){
      const value=s.data.qpos[arm*8+6]*1000;
      const label=arm?t('Right','右爪'):t('Left','左爪');
      const mask=arm?12:3;
      const touch=task.grip.mask.map((m,i)=>m&mask?task.name(i)+' '+(m&mask):'').filter(Boolean);
      labels.append(el('span','',label+' · '+value.toFixed(2)+' mm · '+(touch.join(', ')||t('free','未接触'))));
    }
    measure.append(labels);
    const lifted=[...r.seen].map(task.name);
    measure.append(el('p','',t('Lifted above 65 mm with both fingers loaded','两指受力且高于 65 毫米')+' · '+
      (lifted.join(' / ')||t('None yet','尚未检测到'))));
    measure.append(el('p','',t('Empty grasp recoveries','闭空后重试')+' · '+r.misses+'   '+t('Time','时间')+' · '+task.time()));
    if(r.support){
      const {i,j,z,normal,time}=r.support;
      const label=task.name(i)+(j<0?t(' on table',' 在桌面'):t(' on ',' 叠在 ')+task.name(j));
      measure.append(el('p','',label+' · '+(z*1000).toFixed(2)+' mm · '+time.toFixed(3)+' s'));
      measure.append(el('p','',t('Support load at release check','放置后检测到的支撑力')+' · '+normal.toFixed(3)+' N'));
    }
    if(!single&&r.estimate){
      const h=r.estimate;
      measure.append(el('p','',t('Last estimated rise','最近一次高度差估计')+' · '+task.name(h.i)+' +'+h.mm.toFixed(2)+' mm · '+h.time.toFixed(3)+' s'));
      showCrops(measure,h,el,t);
      for(const [sg,list] of h.shifts){
        const point=list.find(p=>p.i===h.i);
        if(point)measure.append(el('p','',(sg<0?t('Left','左视'):t('Right','右视'))+' · Δx '+point.dx.toFixed(2)+' mm → Δz '+point.dz.toFixed(2)+' mm'));
      }
    }
    box.append(measure);
    if(r.history.length){
      const log=el('ol','stack-events');
      for(const event of r.history.slice(0,9)){
        const item=el('li');
        item.append(el('time','',event.time),el('span','',event.text));log.append(item);
      }
      box.append(log);
    }
    const data=el('p','',t('Force masks 3 and 12 mean both fingers of the same hand. Ground-truth contacts are checked after the step and stay outside the controller.',
      '接触掩码 3 和 12 分别表示左手或右手两指同时受力。验收在物理步之后检查接触，控制器无法读取这些真值。'));
    const link=el('a','',t('Original experiment ↗','原实验 ↗'));
    link.href=origin;link.rel='noopener noreferrer';link.target='_blank';data.append(' ',link);
    box.append(data);active=r;
  }
  function bind(s){stage=s}
  function mount(){view.append(controls,info,drop,inspect,sheet)}
  function notify(text){notice=text;expiry=performance.now()+1600}
  function paint(state){
    const {task}=stage,{sim:s,record:r}=task;
    if(state.reset){hide();shown=0;expiry=0}
    if(!sheet.hidden&&active!==r)buildSheet();
    cameraButton();
    if(task.latest?.id&&task.latest.id!==shown){
      shown=task.latest.id;
      cameraImage(thumb,task.latest.top);
      update(foot,(task.latest.count*.002).toFixed(3)+' s');
    }else if(!task.latest){update(foot,t('Waiting','待拍摄'))}
    thumb.hidden=!task.latest;
    finish.hidden=next.hidden=!!state.done;
    finish.disabled=next.disabled=jump.disabled=!!stage.busy;
    jump.hidden=!scripted||state.done||r.custom||s.count>=16399;
    if(!jump.hidden)update(jump,'→ '+(through()*.002).toFixed(3)+' s');
    restack.hidden=!(canRestack&&state.done&&r.result?.aligned);
    restack.disabled=!!stage.busy;
    inspect.disabled=stage.busy;
    const prefix=r.custom?t('Manual · ','手动 · '):'';
    info.dataset.mode=r.custom?'manual':'fixture';
    info.dataset.phase=s.phase;
    info.dataset.tick=String(s.count);
    const grip=task.grip;
    const m=grip.mask.findIndex(x=>x===3||x===12);
    const current=s.policy.i;
    const c=m>=0?task.name(m)+' · '+grip.force[m].toFixed(2)+' N':'';
    const chosen=s.eye.pick&&s.eye.pick.dz>0?s.eye.pick:null;
    const pitch=r.estimate&&s.time-r.estimate.time<1.9?r.estimate:null;
    let msg=stage.busy?t('Computing…','计算中…'):performance.now()<expiry?notice:
      s.hand?task.name(s.hand.i)+(s.hand.open?t(' · dropping',' · 放下'):t(' · moving',' · 拖动')):
      r.result?r.result.aligned?t('Settled','全部归位')+' · '+r.seen.size+t(' lifted',' 块抬起'):
        (r.result.reason?reason(r.result.reason,t):t('Incomplete','未归位'))+' · '+r.misses+t(' retries',' 次重试'):
      r.custom&&s.lastDrop&&state.line===task.dropLine?state.values[state.line]:
      s.eye.waiting?reason(s.eye.waiting,t):
      s.drag?t('Push','推移')+' '+task.name(s.drag.i):
      c?c+t(' · two fingers',' · 两指受力'):
      chosen||pitch?task.name(chosen?.i??pitch.i)+' ↑ '+(chosen?chosen.dz*1000:pitch.mm).toFixed(1)+' mm · '+
        ((chosen||pitch).park?t('park','暂放'):t('to slot','入位')):
      r.misses?r.misses+t(' empty grasps',' 次空抓'):
      current>=0&&s.phase!=='done'?task.arm(single?s.eye.d.h:s.eye.policy.arm)+' · '+task.name(current):
      t('Drag a letter','可拖动字母');
    update(info,prefix+msg);
    info.classList.toggle('miss',!!s.eye.waiting||r.result?.aligned===false);
    info.classList.toggle('pass',r.result?.aligned===true||!!c);
  }
  let filePicker,previous;
  function originals(raw,scroller,task,repaint,signal){
    if(!filePicker){
      filePicker=el('select','stack-file');
      filePicker.setAttribute('aria-label',t('Published source file','作者源文件'));
      const files=single?['agent.min.js','telemetry.js']:['letter-recovery.js','vision.js','policy-v2.js','letter-camera.js'];
      for(const f of [...files,'camera.js','physics.js','letter-hand.js','letter-start.js','optics.js']){
        filePicker.add(new Option(f,f));
      }
      filePicker.onchange=async()=>{
        const filename=filePicker.value;
        filePicker.disabled=true;
        try{
          const original=await stage.sourceFor(filename,signal);
          if(signal.aborted)return;
          Object.assign(task,original);repaint();scroller.scrollTop=0;
        }catch(e){
          if(!signal.aborted){filePicker.value=previous;raw.textContent=t('Could not verify this file.','文件校验失败。')}
        }finally{filePicker.disabled=false}
      };
      scroller.insertBefore(filePicker,raw);
    }
    previous=task.filename;filePicker.value=previous;
  }
  return {local:()=>import('./runtime.js'),mount,bind,paint,hide,originals,cameraButton,notice:notify};
}
