import {controls as workcell} from '../myjepa/controls.js';
import {source as external} from '../myjepa/settings.js';
import {misses} from './starts.js';
import {source,example} from './settings.js';
export {settings} from './settings.js';

function sheet(){
  if(document.querySelector('#hl15-style'))return;
  const link=document.createElement('link');
  link.id='hl15-style';link.rel='stylesheet';
  link.href=new URL('./style.css',import.meta.url);
  document.head.append(link);
}
function element(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;if(text)el.textContent=text;
  return el;
}
export function controls(props){
  const controls=workcell(props);
  const {panel,t,options,reload}=props;
  const {task,actor,index}=options;
  const q=sel=>panel.querySelector(sel);
  sheet();
  q('.bench').classList.add('hl15');
  q('.mj-jump')?.remove();
  const named={
    jepa:t('Letters','字母'),push:t('Two pushes','双推'),buds:t('Earbuds','耳机')
  };
  const improve=actor!=='ref',which=index+1;
  function go(task,number,actor){
    const url=new URL(location.href);
    url.searchParams.set('task',task);url.searchParams.set('layout',number);
    if(actor==='ref')url.searchParams.set('actor','ref');else url.searchParams.delete('actor');
    url.searchParams.delete('line');
    history.replaceState(null,'',url);
    reload();
  }
  q('.table-task').onchange=e=>go(e.target.value,example(e.target.value),actor);
  const row=element('div','hl15-tools'),group=element('div','hl15-actors');
  group.setAttribute('role','group');group.setAttribute('aria-label',t('Policy on this start','同一起点的策略'));
  for(const [id,label] of [['hl',t('Refined','改进版')],['ref',t('Baseline','基线')]]){
    const btn=element('button','hl15-actor',label);
    btn.type='button';btn.dataset.actor=id;
    btn.setAttribute('aria-pressed',String(id===actor));
    btn.onclick=()=>{if(actor!==id)go(task,which,id)};
    group.append(btn);
  }
  const examples=element('select','hl15-pairs');
  examples.setAttribute('aria-label',t('Starts with different published verdicts','作者两版判分不同的起点'));
  const intro=t('15 paired cases','15 个差异案例');
  examples.add(new Option(intro,''));
  for(const key of ['push','jepa','buds']){
    const optgroup=element('optgroup','');
    optgroup.label=named[key];
    for(const n of misses[key])optgroup.append(new Option(named[key]+' #'+n,key+'/'+n));
    examples.append(optgroup);
  }
  examples.value=misses[task].includes(which)?task+'/'+which:'';
  examples.onchange=()=>{
    if(examples.value){
      const [key,n]=examples.value.split('/');
      go(key,n,actor);
    }else go(task,1,actor);
  };
  examples.options[0].disabled=true;
  const state=element('output','hl15-reading');
  row.append(group,state,examples);
  q('.stage-head').after(row);
  const note=q('.blurb');
  const introText=misses[task].includes(which)?
    t('The published baseline missed this start. Switch policies to rerun it. ',
      '此起点在作者报告中基线失手。切换策略可从同一布局重跑。'):
    t('Both runs use the same RGB start. ','切换策略会从同一 RGB 布局重新运行。');
  note.textContent=introText+note.textContent;
  function link(label,href){
    const el=element('a','upstream',label);
    el.href=href;el.target='_blank';el.rel='noopener noreferrer';
    q('.references').append(el);
  }
  link(t('Base policy','基础策略'),external+'policy.py');
  link(t('Paired study','配对实验'),source+'docs/ORIGINAL-QUALITY.md');
  const fallback=t('RGB only','仅 RGB');
  const angle=m=>Number.isFinite(m)?m.toFixed(3):'–';
  function paint(scene){
    controls.paint(scene);
    const s=scene.hl15;
    let value=fallback;
    if(!scene.reset&&improve&&s){
      if(s.speed>1)value=t('Retry','重试')+' ×1.18';
      else if(Number.isFinite(s.margin)){
        const before=s.margin!==s.before?angle(s.before)+' → ':'';
        value=t('Margin ','余量 ')+before+angle(s.margin)+' rad';
      }else if(s.assignment)value=s.assignment;
    }
    if(state.value!==value){state.value=value;state.title=value}
  }
  return {...controls,paint,original:async args=>(await import('./index.js')).original(args)};
}
