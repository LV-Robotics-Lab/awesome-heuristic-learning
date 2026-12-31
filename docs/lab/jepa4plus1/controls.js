import * as v3 from '../pz3/controls.js';
import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {verdict} from '../copula/notes.js';
import {stage} from './notes.js';
import manifest from './manifest.js';

const tasks={cube:['Cube','魔方'],disturb:['Push','推移'],jepa:['Letters','拼字'],
  marker:['Markers','插笔'],pods:['Earbud','耳机']};
const versions=['v1','v2'];
// Display two actual, local verdicts only after the visitor has run both
// programs to completion on the same seed. This never enters the worker.
const measured=new Map();
const first=(task,draw)=>task==='cube'&&draw==='v1'?57:1;
const bytes={v1:'20,956 B',v2:'23,423 B'};

export function settings(params){
  const rev=params.get('revision');
  if(['first','aoi','state'].includes(rev)||(!rev&&!['task','draw','layout'].some(k=>params.has(k))))
    return v3.settings(params);
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'cube';
  const revision=params.get('revision')==='v1'?'v1':'v2';
  const draw=params.get('draw')==='v2'?'v2':'v1';
  const n=Number(params.get('layout'));
  const layout=Number.isInteger(n)&&n>0&&n<=100?n:first(task,draw);
  return {task,revision,draw,layout};
}

export function controls(ctx){
  if(ctx.options.key)return v3.controls(ctx);
  const {panel,options,t,send,reload}=ctx,{task,revision,draw,layout}=options;
  const seed=manifest.seeds[task][draw][layout-1],q=s=>panel.querySelector(s);
  const push=task==='disturb',cube=task==='cube',buds=task==='pods',marker=task==='marker';
  const mark=sourceTrace(panel,t,'policy.py');
  const pick=menus(ctx,(key,value)=>{
    const u=new URL(location.href),p=u.searchParams;
    for(const [k,v] of Object.entries({task,revision,layout,draw}))p.set(k,v);
    p.delete('line');
    if(key==='revision'&&!versions.includes(value))v3.change(p,value,task);
    else if(key==='layout'){
      const [set,n]=value.split('-');p.set('draw',set);p.set('layout',n);
    }else{
      p.set(key,value);
      if(key==='task')p.set('layout',first(value,draw));
    }
    history.replaceState(null,'',u);reload();
  });
  pick('task',t('Task','任务'),Object.entries(tasks).map(([key,label])=>[key,t(...label)]),task);
  const version=pick('revision',t('Program','程序版本'),v3.versions(t),revision);
  version.title=t('Switch programs on the same object layout','固定物体开局，切换控制程序');
  const groupLabel=v=>t('Set ','组 ')+v.slice(1);
  const pool=pick('layout',t('Held-out set and start','留出组及开局'),[],'');
  for(const v of versions){
    const group=document.createElement('optgroup');
    group.label=t('Published '+v+' starts',v+' 的原始留出开局');
    manifest.seeds[task][v].forEach((value,k)=>{
      const o=new Option(groupLabel(v)+' · '+(k+1),v+'-'+(k+1));
      o.title=t('Seed ','种子 ')+value;group.append(o);
    });
    pool.append(group);
  }
  pool.value=draw+'-'+layout;
  const provenance=revision===draw?t('Published pair','原版配对'):t('Cross-check','跨版对照');
  pool.title=provenance+' · '+t('Seed ','种子 ')+seed;
  q('.bench').classList.add('jepa4plus1');
  q('.program-size').textContent=bytes[revision];
  q('.original-link').href='https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/'+manifest.pins[revision]+'/sim/policy.py';
  q('.blurb').textContent=provenance+' · '+t('Seed ','种子 ')+seed+' · '+(
    cube?t('Switch v1 and v2 on set 1, start 57. Both hands need a loaded grip for 540 steps during the turn.',
      '在第 1 组第 57 局切换程序。转动时双手同时夹紧的步数至少要有 540。'):
    push?t('Set 1, start 1 pushes the moving hand’s target. Start 5 moves a letter already placed. The policy gets no push flag.',
      '第 1 组第 1 局推走当前目标，第 5 局推走已放好的字母。策略收不到推移提示。'):
    marker?t('The left hand must insert marker one before the right hand inserts marker two.',
      '左手须先插入第一支笔，随后右手插入第二支。'):
    buds?t('The wrist measures the remaining earbud offset above the well, then replans the descent.',
      '到达耳机槽上方后，手腕按耳机的实测位置重新规划下降。'):
    t('The second program checks finger clearance before closing and measures the lift before transfer.',
      '第二版检查指尖与笔画的间隙，再用抬起高度决定能否横移。'));
  const el=(name,cls)=>{const node=document.createElement(name);node.className=cls;return node};
  const view=q('.viewport'),badge=el('div','table-status pzm-status');
  const actions=el('div','table-actions'),jump=el('button','pzm-jump'),wide=el('button','pzm-wide');
  const label=el('div','pzm-label'),strip=el('div','pzm-pads'),pads=[];
  const comparison=el('div','pzm-pair'),rowKey=task+'/'+seed;
  comparison.hidden=true;
  badge.append(label);
  if(cube||marker){
    strip.setAttribute('aria-label',t('Fingertips bearing load','受力指尖'));
    for(const side of ['L','R']){
      strip.append(document.createTextNode(side));
      for(const i of [7,8]){
        const pad=el('span','pzm-pad');
        pad.title=side+i;strip.append(pad);pads.push(pad);
      }
    }
    badge.append(strip);
  }
  badge.append(comparison);
  const other=el('button','pzm-other');
  other.type='button';other.hidden=true;
  const opposite=revision==='v1'?'v2':'v1';
  other.textContent=t('Try '+opposite,'试 '+opposite);
  other.title=t('Keep the object layout and switch versions','保留物体开局，切换到另一程序');
  other.onclick=()=>{version.value=opposite;version.dispatchEvent(new Event('change'))};
  jump.type=wide.type='button';
  jump.textContent=cube?t('Find turn','定位转动'):push?t('Find response','查看应对'):
    buds?t('Find correction','查看修正'):marker?t('Find transfer','定位转移'):t('Find lift','定位抬升');
  jump.title=t('Recompute from reset and pause at this operation','从初态重新运行并暂停在此操作');
  jump.onclick=()=>{
    if(q('.pool-finish').disabled)return;
    jump.disabled=true;send('checkpoint');
  };
  let overview=false;
  wide.textContent=t('Wide','全景');wide.setAttribute('aria-pressed','false');
  wide.onclick=()=>{
    overview=!overview;
    wide.textContent=overview?t('Detail','近景'):t('Wide','全景');
    wide.setAttribute('aria-pressed',String(overview));
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:overview?'overview':'detail'}));
  };
  return {
    liveSource:true,
    mount(){actions.append(q('.pool-finish'),jump,other);view.append(actions,badge,wide)},
    paint(s){
      const a=s.pzm;
      mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const prefix=push||task==='jepa'?'JEPA'[a.focus]+' · ':marker&&a.arm>=0?'LR'[a.arm]+' · ':'';
      let text=s.push?t('Pushing ','正在推 ')+s.push:prefix+stage(s.phase,t);
      if(s.checkpoint&&a.decision)text=a.decision.value;
      if(s.score){
        text=verdict(s.score,t);
        if(cube&&s.score.dual_steps!=null)text=(s.score.passed?t('Pass','通过'):t('Fail','失败'))+
          ' · '+t('Dual grip ','双爪 ')+s.score.dual_steps+' / 540 · '+s.score.degrees.toFixed(3)+'°';
        else if(s.score.max_error_mm!=null)text+=' · '+s.score.max_error_mm.toFixed(3)+' mm';
      }
      comparison.hidden=true;
      other.hidden=!s.score;
      if(s.score){
        const seen=measured.get(rowKey)||{};
        seen[revision]={passed:s.score.passed,seconds:s.score.seconds,dual:s.score.dual_steps};
        measured.set(rowKey,seen);
        if(seen.v1&&seen.v2){
          comparison.replaceChildren();
          for(const v of versions){
            const r=seen[v],pill=el('span',r.passed?'pzm-ok':'pzm-bad');
            const metric=cube&&r.dual!=null?r.dual+t(' steps',' 步'):r.seconds.toFixed(3)+' s';
            pill.textContent=v+' '+(r.passed?'✓':'×')+' '+metric;
            comparison.append(pill);
          }
          comparison.hidden=false;
        }
      }
      label.textContent=text;
      badge.classList.toggle('warning',!!s.push||s.score?.passed===false);
      const bits=s.mask.reduce((acc,m)=>acc|m,0);
      pads.forEach((pad,i)=>pad.classList.toggle('loaded',!!(bits&(1<<i))));
      strip.hidden=!!s.score;
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
      badge.dataset.phase=s.phase;
      badge.dataset.seed=seed;
    }
  };
}
