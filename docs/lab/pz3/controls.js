import manifest from './manifest.js';
import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {stage} from './notes.js';
import {verdict} from '../copula/notes.js';

const names={pods:['Earbud','耳机'],marker:['Markers','插笔'],cube:['Cube','魔方'],
  jepa:['Letters','拼字'],disturb:['Push','推移']};
export const versions=t=>[
  ['aoi',t('v3 · Rescan','v3 · 重看')],['first',t('First only','只看首帧')],['state',t('v3 · State','v3 · 状态')],
  ['v2',t('Code v2','程序 v2')],['v1',t('Code v1','程序 v1')]
];
const archive=manifest.runs.map(([key])=>{
  const [revision,task,start,word,split]=key.split('-');
  return {revision,task,seed:Number(start),word,split,key};
});
const pair=new Map();
const eligible=(rev,task)=>rev!=='first'||['pods','marker','cube'].includes(task);
export function settings(params){
  const r=params.get('revision'),revision=['state','first'].includes(r)?r:'aoi';
  const task=params.get('task'),seed=Number(params.get('seed'));
  const rows=archive.filter(v=>v.revision===revision);
  const choices=rows.filter(v=>v.task===task);
  const draw=params.get('draw');
  const exact=choices.find(v=>v.seed===seed&&(!draw||v.split===draw||v.word===draw));
  const selection=exact||choices.find(v=>v.split===draw||v.word===draw)||choices[0]||
    rows.find(v=>revision==='state'?v.word==='BANANA':v.task==='pods');
  return {...selection};
}
export function change(params,rev,task){
  for(const k of ['line','draw','layout','seed'])params.delete(k);
  params.set('revision',rev);
  params.set('task',eligible(rev,task)?task:'pods');
}
const element=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const button=(cls,title)=>Object.assign(element('button',cls),{type:'button',textContent:title});
function installSensor(t,view,{task}){
  const photo=button('pz-photo',''),canvas=element('canvas','pz-frame');
  const timing=element('span','pz-caption'),label=element('span','pz-reading');
  const frame=element('canvas','');frame.width=400;frame.height=240;
  const src=frame.getContext('2d',{alpha:false});
  const paint=canvas.getContext('2d',{alpha:false}),rgba=src.createImageData(400,240);
  photo.append(canvas,timing,label);photo.hidden=true;
  photo.title=t('See the full image read by the controller','查看控制器读取的完整图像');
  photo.setAttribute('aria-pressed','false');
  view.append(photo);
  let last,n=-1,current;
  function display(){
    if(!current)return;
    const full=photo.classList.contains('enlarged');
    const spot=current.objects[0],crop=!full&&spot&&['pods','cube','marker'].includes(task);
    const w=crop?task==='marker'?115:85:400,h=w*.6;
    const origin=(v,max)=>Math.min(Math.max(0,Math.round(v)),max);
    const left=crop?origin(200+500*spot[0]-w/2,400-w):0;
    const top=crop?origin(120-500*spot[1]-h/2,240-h):0;
    canvas.width=w;canvas.height=h;
    paint.imageSmoothingEnabled=false;
    paint.drawImage(frame,left,top,w,h,0,0,w,h);
    // The crop is for inspection only. Highlight centers returned by the
    // observed measure() call. The controller reads the original full frame.
    const tags=[];
    for(const [x,y,theta] of current.objects){
      paint.save();paint.translate(200+500*x-left,120-500*y-top);paint.rotate(-theta);
      for(const [width,color] of [[crop?1.6:4,'#142529'],[crop?.75:2,'#fbff75']]){
        paint.lineWidth=width;paint.strokeStyle=color;paint.beginPath();
        const r=crop&&task!=='pods'?8:6;
        paint.arc(0,0,r,0,Math.PI*2);paint.moveTo(r,0);paint.lineTo(18,0);paint.stroke();
      }
      paint.restore();
      tags.push((x*1e3).toFixed(1)+', '+(y*1e3).toFixed(1));
    }
    timing.textContent=(crop?t('Crop','局部'):'RGB')+' '+current.scans+' · '+(current.scan*.002).toFixed(2)+' s';
    label.textContent=current.pixels+' px · '+(n?t('XY in mm','坐标及单位 mm')+' · '+tags.join('  /  '):t('Measuring','正在测量'));
    photo.setAttribute('aria-label',(full?t('Close image','关闭大图'):photo.title)+' · '+timing.textContent+' · '+label.textContent);
  }
  photo.onclick=()=>{
    photo.setAttribute('aria-pressed',String(photo.classList.toggle('enlarged')));
    display();
  };
  return a=>{
    photo.hidden=a.scan<0;
    if(a.scan<0){last=current=null;n=-1;return}
    if(a.image&&a.image!==last){
      for(let i=0,j=0;i<a.image.length;i+=3,j+=4){
        rgba.data[j]=a.image[i];rgba.data[j+1]=a.image[i+1];rgba.data[j+2]=a.image[i+2];rgba.data[j+3]=255;
      }
      src.putImageData(rgba,0,0);
      last=a.image;n=-1;
    }
    if(n===a.objects.length)return;
    n=a.objects.length;current=a;display();
  };
}
export function controls(ctx){
  const {t,panel,options,send,reload}=ctx,q=s=>panel.querySelector(s);
  const {revision,task,word,split,seed,key}=options;
  const rgb=revision!=='state',first=revision==='first',kick=split==='kick',cube=task==='cube';
  const push=task==='disturb',letters=push||task==='jepa';
  const mark=rgb?sourceTrace(panel,t,'v3/sim/policy_aoi.py','aoi/__init__.py','disturbance.py'):
    sourceTrace(panel,t,'policy.py');
  const pick=menus(ctx,(k,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    if(k==='layout'){
      const row=archive.find(v=>v.key===value);
      change(p,row.revision,row.task);
      p.set('seed',row.seed);p.set('draw',row.word==='JEPA'?row.split:row.word);
    }else{
      change(p,k==='revision'?value:revision,k==='task'?value:task);
      if(k==='revision'&&kick&&['first','aoi'].includes(value)){
        p.set('seed',seed);p.set('draw',split);
      }
    }
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('Task','任务'),Object.keys(names).filter(k=>eligible(revision,k)).map(k=>[k,t(...names[k])]),task);
  const rev=pick('revision',t('Program','程序'),versions(t),revision);
  const menu=pick('layout',t('Trial and seed','开局与种子'),[],'');
  const groups=new Map();
  for(const v of archive.filter(v=>v.revision===revision&&v.task===task)){
    const kind=v.split==='kick'?t('Shift','扰动'):v.split==='wide'?t('Wide','扩大范围'):
      v.word!=='JEPA'?v.word:push&&v.seed>=20000&&v.seed<21000?t('Dev','开发组'):t('Base','常规');
    if(!groups.has(kind)){
      const group=document.createElement('optgroup');group.label=kind;
      menu.append(group);groups.set(kind,group);
    }
    groups.get(kind).append(new Option(kind+' '+v.seed,v.key));
  }
  menu.value=key;menu.title=menu.selectedOptions[0].text;
  q('.bench').classList.add('jepa4plus1','pz3');
  q('.program-size').textContent=rgb?'4,391 B':'1,449 B';
  q('.original-link').href='https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/'+manifest.sha+
    (first?'/aoi/disturbance.py':rgb?'/aoi/__init__.py':'/v3/sim/policy.py');
  const move=task==='pods'?t('The earbud shifts 16 mm. Its case stays still.','耳机向右移动 16 毫米，盒子固定。'):
    cube?t('The cube is reset to 2° yaw.','魔方的偏航角被重设为 2°。'):
    t('The left marker shifts 16 mm as the arm reaches down.','手臂下探时，左边的笔被向右移了 16 毫米。');
  q('.blurb').textContent=kick?move+' '+(first?
    t('The controller keeps the first image. Compare the same scene with a fresh estimate every 650 ms.','策略只看首帧。切到重看版，在同一开局每 650 毫秒更新一次估计。'):
    t('The controller looks again every 650 ms. Tap the image to inspect its estimates.','策略每 650 毫秒重看一次。点小窗放大，查看程序识别的位置。')):
    rgb?t('The inset shows the latest image read by the program. The overhead camera hides both arms. Yellow marks show measured object poses.',
    '小窗显示程序最近一次读取的俯视图。这台相机隐藏两臂，黄色标记是从图像估计出的物体位姿。'):
    t('The program reads live object poses and joint positions. The seed menu includes the wider starts and alternate words.',
    '程序直接读取物体位姿与关节位置。开局菜单还提供更宽的出发范围，拼字任务可以换单词。');
  const view=q('.viewport'),badge=element('div','table-status pzm-status'),head=element('div','pzm-label');
  const sub=element('div','pz-meta'),compare=element('div','pzm-pair'),actions=element('div','table-actions');
  badge.append(head,sub,compare);
  const jump=button('pzm-jump',kick?t('Inspect shift','看扰动'):push?t('Find retry','看应对'):cube?t('Find turn','看转面'):t('Find carry','看转移'));
  jump.title=t('Run from reset to the next decision','从初态重新运行到决策点');
  jump.onclick=()=>{if(!q('.pool-finish').disabled){jump.disabled=true;send('checkpoint')}};
  const alt=button('pzm-other',first?t('Rescan','重看'):t('First only','只看首帧'));
  alt.onclick=()=>{rev.value=first?'aoi':'first';rev.dispatchEvent(new Event('change'))};
  const wide=button('pzm-wide',t('Wide','全景'));
  wide.onclick=()=>{
    const on=wide.getAttribute('aria-pressed')!=='true';
    wide.textContent=on?t('Detail','近景'):t('Wide','全景');wide.setAttribute('aria-pressed',String(on));
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:on?'overview':'detail'}));
  };
  let sensor;
  return {
    liveSource:true,
    mount(){
      actions.append(q('.pool-finish'),jump);
      if(kick)actions.append(alt);
      view.append(actions,badge);
      if(rgb)sensor=installSensor(t,view,options);else view.append(wide);
    },
    paint(s){
      const a=s.pz3;
      sensor?.(a);mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      head.textContent=s.score?verdict(s.score,t):s.push?t('Pushing ','正在推 ')+s.push:
        (letters&&s.item>=0?word[s.item]+' · ':'')+(s.phase==='recover'?t('Retry','重试'):stage(a.segment,t,cube));
      const r=s.score;
      if(r&&!r.passed){
        if(cube&&r.dual_steps<540)head.textContent=t('Grip below 540 steps','双爪受力不足 540 步');
        if(task==='marker'&&r.max_error_mm>5)head.textContent=t('Outside 5 mm limit','超出 5 毫米容差');
        if(r.reason==='not settled')head.textContent=t('Still moving','物体尚未静止');
      }
      const decision=a.decision;
      if(kick){
        const [mm,yaw]=decision?.correction||[];
        sub.textContent=decision?t('Target Δ ','抓点修正 ')+(cube?Math.abs(yaw).toFixed(2)+'°':mm.toFixed(1)+' mm'):
          a.shift?(cube?t('Yaw set to 2°','偏航变为 2°'):t('Shift +16 mm','右移 16 毫米')):
          first?t('Initial frame','只看首帧'):t('Rescan every 650 ms','每 650 毫秒重看');
      }else if(s.score){
        sub.textContent=cube?t('Dual grip ','双爪 ')+(s.score.dual_steps??0)+' / 540':
          s.score.max_error_mm==null?'':s.score.max_error_mm.toFixed(3)+' mm';
      }else if(a.target){
        const [,x,y]=a.target;
        sub.textContent=(x*1e3).toFixed(1)+', '+(y*1e3).toFixed(1)+' mm';
      }else sub.textContent='';
      compare.hidden=true;
      if(kick&&s.score){
        const seen=pair.get(task)||{};
        seen[revision]=s.score.passed;pair.set(task,seen);
        if('first' in seen&&'aoi' in seen){
          compare.replaceChildren();
          for(const [id,label] of [['first',t('First','首帧')],['aoi',t('Rescan','重看')]]){
            const item=element('span',seen[id]?'pzm-ok':'pzm-bad');
            item.textContent=label+(seen[id]?' ✓':' ×');compare.append(item);
          }
          compare.hidden=false;
        }
      }
      badge.classList.toggle('warning',!!s.push||s.score?.passed===false||!!a.shift&&!decision);
      badge.dataset.step=s.piperStep;badge.dataset.scan=a.scans;
      badge.dataset.source=a.at??'';badge.dataset.seed=seed;
    }
  };
}
