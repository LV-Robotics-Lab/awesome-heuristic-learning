import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {verdict} from '../copula/notes.js';
import {stage,faultName} from './notes.js';
import {file} from '../copula/starts.js';
import manifest from './manifest.js';

const tasks={
  fault:['Fault test','故障测试'],jepa:['Letters','拼字'],disturb:['Push','推移'],
  marker:['Markers','插笔'],pods:['Earbud','耳机入盒'],cube:['Cube','转魔方']
};
const first=task=>task==='fault'?21:task==='disturb'?10:1;
export function settings(params){
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'fault';
  const revision=task==='fault'&&params.get('revision')!=='base'?'patch':'base';
  const i=Number(params.get('layout'));
  const layout=Number.isInteger(i)&&i>=1&&i<=(task==='fault'?1000:100)?i:first(task);
  return {task,layout,revision};
}

export function controls(ctx){
  const {panel,options,t,send,reload}=ctx,{task,layout,revision}=options;
  const fault=task==='fault',buds=fault||task==='pods',push=task==='disturb',letters=push||task==='jepa';
  const mark=sourceTrace(panel,t,revision==='patch'?'S'+String(Math.floor((layout-1)/10)).padStart(2,'0')+'.py':'V3.py');
  const q=s=>panel.querySelector(s);
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('revision',revision);p.set('layout',layout);
    p.delete('line');p.delete('seed');p.set(key,value);
    if(key==='task'){
      p.set('layout',first(value));
      if(value==='fault')p.set('revision','patch');
      else p.delete('revision');
    }
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('TinyHL task','TinyHL 任务'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  if(fault)pick('revision',t('Controller','控制器'),[
    ['base',t('V3 · Base','V3 原版')],['patch',t('Frozen','冻结版')]
  ],revision);
  const select=pick('layout',t('Test start','测试开局'),
    Array.from({length:fault?1000:100},(_,i)=>[i+1,'#'+(i+1)+(fault?'':' · '+(451000+i))]),layout);
  if(fault){
    // The menu exposes test conditions without sharing them with the policy.
    file('../tiny-hl/conditions.bin',manifest.files['conditions.bin'],undefined,true).then(bytes=>{
      const cases=JSON.parse(new TextDecoder().decode(bytes));
      for(const [i,[,session,kind,severity]] of cases.entries())
        select.options[i].text='#'+(i+1)+' · '+session+' · '+faultName({kind,severity},t);
    }).catch(()=>{}); // The worker reports a failed asset load.
  }
  q('.bench').classList.add('five4564');
  const view=q('.viewport'),badge=document.createElement('div'),actions=document.createElement('div');
  const jump=document.createElement('button'),wide=document.createElement('button');
  badge.className='table-status f46-phase';actions.className='table-actions';
  jump.className='f46-jump';wide.className='f46-wide';jump.type=wide.type='button';
  jump.textContent=push?t('Find retry','定位重试'):task==='cube'?t('Find turn','定位旋转'):
    buds?t('Find correction','定位修正'):t('Find transfer','定位转移');
  jump.title=t('Run from the start and pause at this decision if reached.','从头运行。如果到达此决策就暂停。');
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
  let seeded=false;
  return {
    liveSource:true,
    mount(){actions.append(q('.pool-finish'),jump);view.append(actions,badge,wide)},
    paint(s){
      const a=s.tiny;
      if(!seeded){
        q('.program-size').textContent=a.size.toLocaleString('en-US')+' B';
        select.title=t('Seed ','种子 ')+a.seed;
        q('.blurb').textContent=select.title+' · '+(fault?faultName(a.fault,t)+' · '+
          t('Compare V3 and the frozen patch on the same push. Try #14 for friction, #21 for delay, #52 for bias or #62 for mass.',
            '在同一推力下对比 V3 与冻结补丁。试试 #14 摩擦、#21 延迟、#52 传感偏差或 #62 质量。'):
          push?t('Try #10 for a push before pickup and #2 for a push after placement.',
            '试试 #10 在夹取前受推，或 #2 在放好后受推。'):
          t('V3 reads joint angles and object poses in the 500 Hz PiPER simulation.',
            'V3 在 500 赫兹的 PiPER 仿真中读取关节角和物体位姿。'));
        seeded=true;
      }
      mark(a.at||s.trace.complete?a.path:[],a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const prefix=letters&&a.focus<4&&s.phase!=='done'?'JEPA'[a.focus]+' · ':
        task==='marker'&&s.item>=0&&s.item<2?'LR'[s.item]+' · ':'';
      const notice=s.push?t('Pushing ','正在推 ')+s.push:a.impulse?t('Push ','推力 ')+a.impulse+' N':
        s.checkpoint&&a.decision?a.decision.value:null;
      const error=s.score?.max_error_mm;
      const final=error==null?'':' · '+t('Error ','偏差 ')+error.toFixed(3)+' mm';
      badge.textContent=s.score?verdict(s.score,t)+final:notice||prefix+stage(a.segment,t,s.phase,task);
      badge.classList.toggle('warning',!!notice||s.score?.passed===false);
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
    }
  };
}
