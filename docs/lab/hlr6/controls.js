import {menus} from '../jepa2265/controls.js';
import {settings as readSettings,input,entries,first,development} from './trials.js';
import {tasks} from './starts.js';
import {objective,labels} from './guide.js';
import {monitor} from './sensor.js';
import {details} from './detail.js';
import {status} from './status.js';

// Optional deep links stop after a real sensor or physics operation. No
// state is serialized into the URL and the worker always starts at reset.
export function settings(params){
  const o=readSettings(params);
  const cue=params.get('cue');
  if(cue==='event'||(cue==='push'&&o.index===1))return {...o,trackFrame:0};
  if(cue==='repair'&&o.index<2)return {...o,trackFrame:1};
  if(/^repair-([1-9]|1\d|2[0-4])$/.test(cue)&&o.index<2)return {...o,trackFrame:-Number(cue.slice(7))};
  if(/^photo-[1-6]$/.test(cue))return {...o,trackFrame:1+Number(cue.at(-1))};
  if(cue==='regrasp'&&o.index<2)return {...o,trackFrame:10};
  const point=/^check-([2-6])-([JEPA])$/.exec(cue);
  if(point&&o.index<2)return {...o,trackFrame:100+4*Number(point[1])+'JEPA'.indexOf(point[2])};
  return o;
}
const put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
function make(tag,parent,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(tag==='button')el.type='button';
  if(text)el.textContent=text;
  parent.append(el);return el;
}
function style(){
  if(document.getElementById('r6-style'))return;
  const link=make('link',document.head);
  link.id='r6-style';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
}

// Highlight the actual statement in the untouched 269-line source. The
// six evaluator rows are deliberately outside the Python policy.
function highlight(panel,t){
  const raw=panel.querySelector('.compact'),area=panel.querySelector('.scrollcode');
  let text,offsets,active;
  return p=>{
    const marks=globalThis.CSS?.highlights;
    const line=p.line;
    if(raw.hidden||!line||line>269){
      active=0;marks?.delete('hlr6-line');
      if(!raw.hidden&&line>269)put(panel.querySelector('.watch output'),t('Evaluator','评测器'));
      return;
    }
    if(text!==raw.firstChild){
      text=raw.firstChild;active=0;
      let i=0;
      offsets=text.data.split('\n').map(s=>{const start=i;i+=s.length+1;return [start,i-1]});
    }
    put(panel.querySelector('.watch output'),'camera.py · L'+line);
    if(active===line)return;
    active=line;
    const range=document.createRange(),[a,b]=offsets[line-1];
    range.setStart(text,a);range.setEnd(text,b);
    if(marks)marks.set('hlr6-line',new Highlight(range));
    const r=range.getBoundingClientRect(),bounds=area.getBoundingClientRect();
    if(r.top<bounds.top||r.bottom>bounds.bottom)area.scrollTop+=r.top-bounds.top-area.clientHeight*.4;
  };
}

function setup(ctx){
  const {panel,options:o,t,reload}=ctx;
  const choose=menus(ctx,(key,value)=>{
    const url=new URL(location.href),q=url.searchParams;
    const task=key==='task'?value:o.task;
    const group=key==='block'?(development(value)?value:+value):o.group;
    const layout=key==='layout'?value:key==='task'||development(group)!==o.dev?first(group,tasks.indexOf(task)):
      group+'-'+o.row;
    q.set('task',task);
    q.set('layout',layout);
    q.delete('seed');q.delete('line');q.delete('cue');
    if(key==='shift')q.set('shift',value);
    if(['task','layout','block'].includes(key)||Number(q.get('shift'))===5*input(layout).extra)q.delete('shift');
    if(key==='sight')q.set('sight',value);
    if(['task','layout','block'].includes(key)||q.get('sight')==='live')q.delete('sight');
    history.replaceState(null,'',url);reload();
  });
  choose('task',t('Task','任务'),tasks.map(k=>[k,t(...labels[k])]),o.task);
  const block=choose('block',t('Start set','开局组'),Array.from({length:7},(_,i)=>[
    i+1,i===6?t('Fresh','独立组'):t('Set ','冻结 ')+(i+1)
  ]),o.group);
  const dev=make('optgroup',block);
  dev.label=t('Paired development cases','同一组开发案例');
  dev.append(new Option(t('Dev · R6','开发 · R6'),'p'),new Option(t('Dev · R6b','开发 · R6b'),'b'));
  block.value=String(o.group);
  const pick=choose('layout',t('Row in the published set, counting from 0','公开组内行号，从 0 开始'),[],o.layout);
  const special=o.task!=='disturb'?[]:o.dev?[41,205,0,1,2,3]:o.group===1?[672,2,3]:[];
  const rows=entries(o.group,o.index);
  for(const [label,slots] of [[t('Compare','重点对照'),special],
    [t('Original rows','原始行号'),rows.filter(k=>!special.includes(k))]]){
    if(!slots.length)continue;
    const group=make('optgroup',pick);group.label=label;
    for(const slot of slots){
      const id=o.group+'-'+slot;
      const choice=new Option('#'+slot+(input(id).extra?' +5':''),id);
      choice.title=t('Seed ','种子 ')+input(id).seed;group.append(choice);
    }
  }
  pick.value=o.layout;
  pick.title=t('Start ','开局 ')+o.layout+t(' · Seed ',' · 种子 ')+o.seed;
  const shift=choose('shift',t('Offset for each loose item · • marks the published condition','各活动物体的平移量 · 圆点为公开设置'),
    [['0','0 mm'+(!o.extra?' •':'')],['5','+5 mm'+(o.extra?' •':'')]],o.shifted?'5':'0');
  const sight=o.index<2?choose('sight',t('What the controller receives','控制器实际输入'),
    [['live',t('Live RGB','实时 RGB')],['stale',t('Hold first','冻结首帧')],
      ...[2,3,4,5].map(n=>['skip-'+n,t('Skip #','跳过 #')+n])],o.sight):null;
  panel.querySelector('.program-size').title=t('ZIP 4,586 B + loader 123 B + launcher 284 B. With unpacked Python, 9,658 B.',
    'ZIP 4,586 B + 加载器 123 B + 入口 284 B。展开 Python 后共 9,658 B。');
  if(o.revision==='r6b'){
    const bytes=panel.querySelector('.program-size');
    put(bytes,'4,986 B');
    bytes.title=t('4,579 B ZIP + 123 B loader + the same 284 B launcher. With unpacked Python, 9,635 B.',
      '4,579 B 的 ZIP、123 B 加载器和同一份 284 B 入口。解压后合计 9,635 B。');
  }
  const comparison=o.sight==='stale'?t('Control · the planner sees frame 1 for every request. ',
    '冻结对照 · 规划器每次只收到首帧。'):o.sight!=='live'?t(
    'Control · at exposure '+o.sight.slice(-1)+' the previous image is sent once more. ',
    '单帧对照 · 第 '+o.sight.slice(-1)+' 次请求返回前一张图。'):'';
  const override=o.shifted===o.extra?'':t('Alternate offset on the same seed. ','自选平移量，种子不变。');
  const developmentTip=o.dev?t('Switch Dev · R6 ↔ R6b on the same seed. Compare lines 111 and 266. ',
    '切换开发组 R6 与 R6b，保持种子不变。可比较第 111 和 266 行。'):'';
  put(panel.querySelector('.blurb'),developmentTip+comparison+override+objective(o.task,t)+t(
    ' Only requested images enter the planner. Tap the clocks for commands and corrections.',
    ' 规划器只读按需获取的图像。点双时钟可查看指令和校正记录。'));
  return {shift,sight};
}

function clocks(parent,t){
  const trigger=make('button',parent,'r6-clocks');
  trigger.title=t('Compare arena state, planned state, commands and corrections','查看评测、预演、指令和校正');
  trigger.setAttribute('aria-label',trigger.title);
  function track(name,cls){
    const line=make('span',trigger,cls);make('span',line,'',name);
    const bar=make('i',line),fill=make('i',bar);
    const out=make('b',line);
    return (tick,total)=>{
      fill.style.width=(100*tick/total)+'%';
      put(out,(tick*.002).toFixed(3));
    };
  }
  const model=track(t('Model','预演'),'r6-pred'),arena=track(t('Arena','执行'),'r6-real');
  return {trigger,render(p){
    model(p.model,p.maximum);arena(p.arena,p.maximum);
    trigger.dataset.active=p.mode;
  }};
}

export function controls(ctx){
  style();
  const {panel,t,send,options:o}=ctx,q=s=>panel.querySelector(s);
  const stage=q('.stage'),view=q('.viewport');
  q('.bench').classList.add('hlr6');
  const {shift,sight}=setup(ctx);
  const deck=make('div',stage,'r6-deck');
  const upper=make('div',deck,'r6-upper'),signal=make('div',upper,'r6-status');
  const headline=make('strong',signal),sub=make('span',signal);
  const bars=clocks(upper,t),showDetail=details(t,panel,bars.trigger,send,o);
  const actions=make('div',deck,'r6-actions');
  actions.append(shift);if(sight)actions.append(sight);
  const next=make('button',actions,'r6-next',t('Next RGB','下一张图'));
  const jump=make('button',actions,'r6-jump',t(...{
    jepa:['To lift','抬升'],disturb:['To push','到推移'],marker:['Release','首笔松爪'],
    pods:['To slot','到槽位'],cube:['To turn','到转动']
  }[o.task]));
  jump.title=t('Reset and compute to this event or the end.','从头实算到该事件或结束。');
  next.title=t('Run to the next image request or the end.','实算到下一张图或结束。');
  next.onclick=()=>send('sample');jump.onclick=()=>send('checkpoint');
  next.disabled=jump.disabled=shift.disabled=bars.trigger.disabled=true;
  if(sight)sight.disabled=true;
  actions.append(q('.pool-finish'),q('.home'));
  stage.insertBefore(deck,q('.measure'));
  const sensor=monitor(panel,t),mark=highlight(panel,t);
  const orbit=document.createElement('select');
  orbit.className='r6-camera';
  for(const [id,title] of [['auto',t('Auto','自动')],['detail',t('Detail','特写')],['overview',t('Both arms','双臂全景')]]){
    orbit.add(new Option(title,id));
  }
  orbit.setAttribute('aria-label',t('Spectator view · policy unaffected','观察视图 · 不影响控制器'));
  orbit.onchange=()=>view.dispatchEvent(new CustomEvent('piper-camera',{detail:orbit.value}));
  const stamp=document.createElement('div');stamp.className='r6-stamp';
  stamp.title=t('Original row. A dot after the offset marks its published setting.',
                '公开原始行号。平移量后的圆点标识该行的原始设置。');
  const origin=o.dev?t('Dev','开发')+' · '+(o.group==='b'?'R6b':'R6'):o.group===7?t('Fresh','独立组'):t('Fixed set','冻结组');
  stamp.textContent=(o.shifted===o.extra&&o.sight==='live'?origin:
                     t('Control','自选对照'))+' · '+o.layout+'  /  '+o.seed;
  let prior;
  return {
    liveSource:true,
    mount(){
      sensor.mount();view.append(orbit,stamp);
      if(Number.isInteger(o.trackFrame))queueMicrotask(()=>{if(stage.isConnected)send('pause')});
      next.disabled=jump.disabled=shift.disabled=bars.trigger.disabled=false;
      if(sight)sight.disabled=false;
    },
    paint(s){
      const p=s.hlr6;
      if(!p)return;
      if(s.reset){
        delete view.dataset.r6Left;
        orbit.value=s.checkpoint||p.arena>0?'detail':'auto';orbit.onchange();
      }
      if(s.impulse&&s.impulse.origin[0]<0||p.correction?.pose[0]<0)view.dataset.r6Left='1';
      const listing=q('.listing');
      if(listing.firstChild!==prior){
        prior=listing.firstChild;
        for(const row of listing.children)row.hidden=!row.querySelector('.statement code')?.textContent.trim();
        const edge=listing.children[269];
        if(edge){edge.dataset.title=t('Arena · evaluator','评测场景 · 判分');edge.classList.add('r6-edge')}
      }
      const [head,detail]=status(p,s,t);
      put(headline,head);put(sub,detail);signal.title=head+' · '+detail;
      signal.dataset.mode=s.score?s.score.passed?'pass':'fail':p.mode;
      deck.dataset.arena=p.arena;deck.dataset.model=p.model;
      deck.dataset.line=p.line;deck.dataset.images=p.views.length;
      deck.dataset.queue=p.queued;deck.dataset.done=!!s.done;
      deck.dataset.fix=p.corrections;
      bars.render(p);showDetail(p);sensor.update(p,s.reset);mark(p);
      next.disabled=s.done;
    }
  };
}
