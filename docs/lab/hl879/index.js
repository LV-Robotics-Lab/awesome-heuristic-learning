import {view} from '../program-view/view.js?v=line2';
import {notes} from './guide.js';
import {stage,samples} from './stage.js';

const url='https://github.com/anu-teams/HL879/tree/d742a987f79183792566332c5af82c930cd83063';
const tasks=t=>({
  letters:t('Spell JEPA','排列 JEPA'),cube:t('Turn the cube','魔方转面'),
  marker:t('Put away the pen','插笔入筒'),airpod:t('Close the case','耳机入盒'),
  sequence:t('Three in a row','三项连做')
});
const variants={hl879:'HL879',hl899x:'HL899x',hl885:'HL885',hl899r:'HL899r',n5:'N5 · 927 B'};
function conditions(t){
  return {normal:t('Standard','常规'),shifted:t('Shifted','位置扰动'),stress:t('Stress','复合扰动'),
    ...Object.fromEntries([0,.05,.1,.2,.4].map(n=>['noise'+n,'Z ±'+n+' mm'])),
    paired:t('Paired ±0.4','配对 ±0.4')};
}
const fields={task:'task',policy:'revision',layout:'layout',trial:'seed',roster:'roster'};
const options=obj=>Object.entries(obj).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
const select=(name,label,list)=>'<select class="an-'+name+'" aria-label="'+label+'" disabled>'+options(list)+'</select>';
const fmt=x=>Number(x).toFixed(1);
const glyph=j=>'JEPA'[Math.floor(j/4)];
const upset=e=>e.changes?.some(([kind])=>['push','late_push','reverse','slip','nudge'].includes(kind));
function html(t){
  return `<div class="an-tools">
    ${select('policy',t('Policy','版本'),variants)}
    ${select('layout',t('Test condition','开局条件'),conditions(t))}
    <label>${t('Trial','编号')} <input class="an-trial" type="number" min="0" inputmode="numeric" value="0" disabled></label>
    <button class="an-next" disabled title="${t('Next trial','下一局')}" aria-label="${t('Next trial','下一局')}">›</button>
  </div>
  <div class="an-scene">
    <canvas class="an-lab" aria-label="${t('Orbit the gripper scene. Scroll to zoom.','拖动旋转视角，滚动缩放。')}"></canvas>
    <div class="an-nav">${[['scene',t('Table','桌面')],['focus',t('Closer','近看')],['points',t('Sensor','点云')]].map(([k,v])=>'<button data-shot="'+k+'" aria-pressed="'+(k==='scene')+'">'+v+'</button>').join('')}</div>
    <button class="an-arm" aria-pressed="true" title="${t('Show or hide the arms','显示或隐藏手臂')}">${t('Arms','手臂')}</button>
    <button class="an-recenter" title="${t('Restore camera','视角复位')}" aria-label="${t('Restore camera','视角复位')}">◎</button>
    <div class="an-empty" hidden>${t('Waiting for the first read','等待第一次观测')}</div>
    <div class="an-scan" hidden><canvas width="168" height="168"></canvas><output></output></div>
    <output class="an-badge"></output>
  </div>
  <div class="an-caption"><div><strong class="an-action"></strong><output class="an-detail"></output></div>
    <div class="an-stats"><span>${t('Reads','观测')} <b class="an-reads">0</b></span><span>${t('Moves','动作')} <b class="an-moves">0</b></span></div>
  </div>
  <div class="an-controls">
    <button class="an-nextmove" disabled>${t('Next move','下个动作')}</button>
    <button class="an-skip" disabled>${t('Next knock','下次干扰')}</button>
    <button class="an-contrast" disabled>${t('Compare trial 9','对比第 9 局')}</button>
  </div>`;
}

function bind(api){
  const {$,all,t,bench,signal}=api,task=$('.an-task'),policy=$('.an-policy'),layout=$('.an-layout'),trial=$('.an-trial');
  const badge=$('.an-badge'),action=$('.an-action'),detail=$('.an-detail'),preview=$('.an-scan'),pixels=preview.querySelector('canvas');
  const canvas=$('.an-lab'),modes=all('[data-shot]'),next=$('.an-next'),contrast=$('.an-contrast'),skip=$('.an-skip'),move=$('.an-nextmove');
  const arm=$('.an-arm');
  const dpr=matchMedia('(prefers-reduced-motion: reduce)');
  let data,rig,rows,base,frame,prev,shot='scene',armChoice=null;
  arm.onclick=()=>{armChoice=arm.getAttribute('aria-pressed')!=='true';if(prev)render(prev,false)};
  const edits=[task,policy,layout,trial];
  const contact={
    push:t('Block pushed','字块被推开'),late_push:t('Late push','字块再次被推开'),
    slip:t('The cube slipped','魔方打滑'),reverse:t('Reverse turn','转面反向'),turn:t('Top layer turned','顶层已转动'),
    block:t('Block placed','积木已放下'),insert:t('Marker inserted','笔已插入'),bud:t('Earbud seated','耳机已放入'),
    lid:t('Case closed','盒盖已合上'),nudge:t('Object knocked aside','物体被碰开')
  };
  const held={base:t('Base','底层'),top:t('Top','顶层'),cup:t('Cup','笔筒'),pen:t('Marker','笔'),bud:t('Earbud','耳机'),block:t('Block','积木')};
  const failures={
    'letter position':'字母位置错误','letter orientation':'字母朝向错误','block grip':'未夹稳积木',
    'cube angle':'魔方夹角错误','face not turned':'转面未完成','bud socket':'耳机未对准空槽','marker missing':'笔未插入'
  };
  const verdict=e=>e.status==='pass'?t('Passed','通过'):t('Failed','未通过')+' · '+t(e.status,failures[e.status]||e.status);
  function choose(el,value,fallback){el.value=value;if(!el.value)el.value=fallback}
  function current(){
    const noise=layout.value.startsWith('noise'),mode=noise?'noise':layout.value;
    const report=mode==='paired'?'paired':noise?'hlnoise':'evaluate';
    const roster=mode==='paired'?'hl879':base;
    const set=data.fixtures[roster][report];
    trial.max=set.n-1;
    trial.value=Math.max(0,Math.min(set.n-1,Math.floor(Number(trial.value)||0)));
    trial.title=t('Trial index','开局编号')+' 0–'+trial.max+' · '+t('Master seed','主种子')+' '+set.seed;
    return {task:task.value,policy:policy.value,layout:mode,trial:+trial.value,
      extra:noise?Number(layout.value.slice(5)):mode==='paired'?.4:0,roster};
  }
  function update(){
    const c=current(),u=new URL(location.href);
    for(const [k,v] of Object.entries(fields))u.searchParams.set(v,k==='layout'?layout.value:c[k]);
    history.replaceState(history.state,'',u);
    api.start(c);
  }
  for(const el of edits)el.onchange=update;
  trial.onkeydown=e=>{if(e.key==='Enter')trial.blur()};
  next.onclick=()=>{trial.value=(+trial.value+1)%(+trial.max+1);update()};
  function isContrast(c){return c.layout==='paired'&&c.trial===9&&c.task==='sequence'}
  contrast.onclick=()=>{
    policy.value=isContrast(current())&&policy.value!=='n5'?'n5':'hl879';
    layout.value='paired';trial.value=9;task.value='sequence';update();
  };
  skip.onclick=()=>api.forwardTo(upset);move.onclick=()=>api.forwardTo(e=>!!e.target);
  for(const el of modes)el.onclick=()=>{
    shot=el.dataset.shot;
    for(const b of modes)b.setAttribute('aria-pressed',String(b===el));
    rig?.mode(shot);if(prev)render(prev,false);
  };
  $('.an-recenter').onclick=()=>rig?.reset();

  function ready(info){
    data=info;
    rig=stage(canvas,signal);rig.prepare(data.paths);
    const q=new URLSearchParams(location.search);
    choose(policy,q.get('revision'),'hl879');
    choose(task,q.get('task'),'letters');
    choose(layout,q.get('layout'),'stress');
    trial.value=q.get('seed')||'0';
    base=['n5','hl879'].includes(q.get('roster'))?q.get('roster'):
      ['hl879','hl899x'].includes(policy.value)?'hl879':'n5';
    for(const el of [...edits,next,contrast])el.disabled=false;
    if(['cube','airpod','marker'].includes(task.value))modes[1].click();
    return current();
  }
  function program(c){
    frame=prev=armChoice=null;
    rows=data.programs[c.policy];
    const file=c.policy+'.py',guide=notesCache;
    Object.assign(bench.dataset,{policy:c.policy,task:c.task,layout:c.layout,rollout:c.trial});
    contrast.textContent=isContrast(c)?(c.policy==='n5'?t('Try HL879','切换到 HL879'):t('Try N5','切换到 N5')):t('Compare trial 9','对比第 9 局');
    const size=new TextEncoder().encode(data.files[file].text).length+' B';
    return {file,size,lines:rows.map((o,i)=>[i+1,...guide[i],o.file||file])};
  }
  function value(e){
    const f=frame||{arms:[false,false],reads:0,start:e,seq:0};
    frame={...f,seq:f.seq+1};
    if(e.state)frame.s=e.state;
    if(e.cloud){
      frame.reading=e;frame.reads++;frame.selection=frame.match=null;
    }
    if(e.selection)frame.selection=e.selection;
    if(e.scores)frame.match=e;
    if(e.target){
      frame.arms=[...f.arms];frame.arms[e.target[1]]=true;
      frame.wrist=e.target;
    }
    e.frame=frame;
    e.raw=rows[e.pos-1].line;
    if(e.last)return verdict(e);
    if(e.cloud)return samples(e).length/4+' '+t('points','点');
    if(e.scores)return 'j = '+e.chosen+' · '+glyph(e.chosen)+' · '+fmt(e.scores[e.chosen]);
    if(e.target){
      const [,i,x,y,z,a,w,b]=e.target;
      const xy=fmt(x)+(y<0?'−':'+')+fmt(Math.abs(y))+'j';
      return 'm('+[i,xy,fmt(z),a.toFixed(2),fmt(w),b.toFixed(2)].join(', ')+')';
    }
    if(e.selection)return e.selection.length+' '+t('points','点');
    return e.output||rows[e.pos-1].name;
  }
  function crop(f){
    const pts=samples(f.reading),idx=f.selection;
    preview.hidden=!(pts&&idx?.length&&shot!=='points'&&idx.length>2);
    if(preview.hidden)return;
    // Display only the selected samples, coloured by measured height. No object IDs.
    const ctx=pixels.getContext('2d');
    let x=0,y=0,z=0;
    for(const i of idx){x+=pts[4*i];y+=pts[4*i+1];z+=pts[4*i+2]}
    x/=idx.length;y/=idx.length;z/=idx.length;
    ctx.fillStyle='#16231f';ctx.fillRect(0,0,168,168);
    for(const i of idx){
      ctx.fillStyle=pts[4*i+2]>z+.10?'#ffba76':'#55716c';
      ctx.fillRect(82+3.2*(pts[4*i]-x),82-3.2*(pts[4*i+1]-y),3.6,3.6);
    }
    preview.querySelector('output').textContent=f.match?'j = '+f.match.chosen+' · '+glyph(f.match.chosen):idx.length+' '+t('pts','点');
  }
  function render(e,motion){
    const f=e.frame,{s}=f;
    const speed=Number($('.speed select').value);
    const ms=motion&&!dpr.matches?Math.min(450,e.delay*.86/speed):0;
    const visible=armChoice??!e.last;
    arm.hidden=shot==='points';
    arm.setAttribute('aria-pressed',String(visible));
    const active=f.wrist?.[1];
    const arms=f.arms.map((used,i)=>visible&&used&&(active===i||!!s.hold[i]));
    rig.place({...f,arms},ms);
    prev=e;
    if(e.last)preview.hidden=true;else crop(f);
    $('.an-empty').hidden=shot!=='points'||!!f.reading;
    $('.an-reads').textContent=f.reads;
    $('.an-moves').textContent=s.metrics.moves;
    const [kind,who]=e.changes?.[0]||[];
    const event=upset(e)?e.changes.find(([k])=>['push','late_push','reverse','slip','nudge'].includes(k))[0]:kind;
    badge.hidden=false;badge.dataset.kind=e.last?(e.status==='pass'?'pass':'fail'):upset(e)?'fail':'';
    badge.textContent=e.last?verdict(e):shot==='points'&&f.reading?t('Read ','观测 ')+f.reads+' · '+samples(f.reading).length/4+' '+t('pts','点'):
      event?contact[event]:e.cloud?t('Camera','点云观测'):e.scores?glyph(e.chosen)+' · '+fmt(e.scores[e.chosen]):
      e.target?'m'+e.target[1]+' · z '+fmt(e.target[4])+' mm':'';
    badge.hidden=!badge.textContent;
    const row=rows[e.pos-1],name=notesCache[e.pos-1][0];
    action.textContent=e.last?verdict(e):event?contact[event]:name;
    detail.textContent=e.value;
    if(e.last){
      detail.textContent=t('Trial ','编号 ')+trial.value+' · '+variants[policy.value]+' · '+t('Scene judge','环境判定');
    }else if(e.target){
      const [,i,x,y,z]=e.target,g=s.hold[i];
      const part=g?.[0]==='block'?'JEPA'[g[4]]:held[g?.[0]];
      if(!event)action.textContent=(part?part+' · ':'')+name;
      else if(event==='block')action.textContent+=' · '+'JEPA'[who];
      detail.textContent=t('Grip ','夹爪 ')+i+'   ('+[x,y,z].map(fmt).join(', ')+') mm';
    }else if(e.scores){
      const best=e.scores.slice().sort((a,b)=>b-a);
      action.textContent=t('Best match','最优匹配')+' · '+glyph(e.chosen)+' / '+(e.chosen%4)*90+'°';
      detail.textContent=t('Top two scores','前两名得分')+'  '+best.slice(0,2).map(fmt).join(' · ');
    }else if(e.selection)detail.textContent=e.selection.length+' / '+(samples(f.reading).length/4)+' '+t('points','点');
    else if(e.cloud)detail.textContent=e.value+' · x, y, z, R';
    else if(row.kind==='start')detail.textContent=tasks(t)[task.value]+' · #'+trial.value;
    action.title=action.textContent;detail.title=detail.textContent;
    move.disabled=!!e.last;
    skip.disabled=!!e.last||layout.value==='normal'&&task.value!=='sequence'||
      layout.value==='shifted'&&['airpod','marker'].includes(task.value);
  }
  let notesCache;
  return {
    ready,files:info=>info.files,program(c){notesCache=notes(t,c.policy);return program(c)},
    sourceLine:pos=>rows[pos-1].line,statement:pos=>rows[pos-1].code,
    value,
    paint(e,c){
      if(!e){
        badge.hidden=preview.hidden=true;action.textContent=tasks(t)[c.task];
        detail.textContent='';$('.an-reads').textContent=$('.an-moves').textContent='0';
        return;
      }
      render(e,prev&&e.frame.start===prev.frame.start&&e.frame.seq>prev.frame.seq&&e.cycle===prev.cycle+1&&
        api.playing());
    },
    pause:()=>rig?.stop()
  };
}

export function mount(context){
  const {tr:t}=context;
  view(context,{
    id:'hl879',style:new URL('./style.css',import.meta.url),
    top:'<strong class="anu-title">HL879</strong>'+select('task',t('Task','任务'),tasks(t)),
    html:html(t),cycles:true,showInitial:true,followFiles:true,chunk:72,seekChunk:24,
    link:url,bind,
    loading:t('Preparing the point sensor and five Python policies…','正在加载点云传感器和五个 Python 策略…'),
    note:t('Can the grippers recover when a block moves? Switch to Sensor to see the last point cloud. Each program gets positions and red values, with no task name. The arms illustrate a geometric simulator.',
      '积木被推开后，夹爪能找回来吗？切到点云查看刚才的输入。五个程序只读空间坐标和红色通道，不读取任务名。机械臂按几何仿真的夹爪位姿绘制。'),
    traceNote:t('Each move or camera read ends a group of Python operations. Step through individual statements, including multiple calls on one original line. All lengths are in millimetres.',
      '每次夹爪动作或点云观测结束一组 Python 运算。单步可查看同一源码行内的多次调用，长度单位是毫米。')
  });
}
