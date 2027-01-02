import {manifest} from './inputs.js';
import {source} from './source.js';
const show=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const fmt=x=>x==null?'—':x.toFixed(3);
export function swivelControls(search,t,svg){
  const grip=search.get('grip');
  if(!/^swivel(-base)?$/.test(grip))return;
  const base=grip==='swivel-base',seeds=manifest.seeds;
  const seed=seeds.includes(Number(search.get('seed')))?Number(search.get('seed')):seeds[4];
  if(!document.querySelector('link[data-swivel]')){
    const link=document.createElement('link');
    link.dataset.swivel='';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  const head='<label class="seed swivel-pick"><span>'+t('Drop','开局')+'</span><select aria-label="'+t('Paired drop','配对开局')+'">'+
    seeds.map((v,i)=>'<option value="'+v+'" title="'+v+'"'+(v===seed?' selected':'')+'>#'+(i+1)+'</option>').join('')+'</select>'+svg('down')+'</label>'+
    '<div class="start-method swivel-compare" role="group" aria-label="'+t('Program','策略')+'">'+
    '<button type="button" data-swivel="swivel-base" aria-pressed="'+base+'">'+t('Base','基线')+'</button>'+
    '<button type="button" data-swivel="swivel" aria-pressed="'+!base+'">Swivel</button></div>';
  const jump='<button class="load-decision swivel-jump" type="button">'+svg('step')+'<span>'+t('First loop','开始循环')+'</span></button>'+
    '<div class="swivel-tick" hidden><span></span><progress></progress></div>';
  let active=null,parts=[];
  function originals(raw,scroller,task){
    const span=document.createElement('span');
    parts=task.raw.split('\n').map((line,i)=>{
      const piece=document.createElement('span');
      if(i)span.append('\n');
      piece.textContent=line;
      span.append(piece);
      return piece;
    });
    active=null;raw.firstChild.replaceWith(span);
  }
  function mount(q,change,checkpoint){
    const url=new URL(location.href);
    url.searchParams.set('seed',seed);
    for(const k of ['phase','jointDrag'])url.searchParams.delete(k);
    if(url.href!==location.href)history.replaceState(null,'',url);
    const select=q('.swivel-pick select'),picker=q('.pen-grip select'),button=q('.swivel-jump');
    const badge=q('.swivel-tick'),motion=badge.querySelector('span'),bar=badge.querySelector('progress');
    show(q('.stage-head strong'),'HL Lab');
    show(q('.program-size'),base?'1,694 B':'5,245 B');
    show(q('.blurb'),t('One reading sets the entire minute. Compare both programs on drop #5. Watch the pen ends trade places with each half turn.',
      '松笔时的一次观测决定整分钟的动作。在第 5 个开局切换两版程序，观察笔的两端如何每半圈调换位置。'));
    const evidence=q('.phase-link');
    evidence.href='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/swivel';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    show(evidence,t('Spin criteria ↗','转笔标准 ↗'));
    q('.original-link').href=source;
    for(const v of ['swivel','swivel-base'])q('[data-swivel="'+v+'"]').onclick=()=>{if(v!==grip)change(v,null,select.value)};
    picker.value='swivel';
    picker.onchange=()=>change(picker.value);
    select.onchange=()=>change(grip,null,select.value);
    select.title=t('Seed ','种子 ')+seed;
    button.onclick=checkpoint;
    return ({swivel:s})=>{
      if(!s)return;
      const part=parts[s.at-1];
      if(active!==part){
        active?.classList.remove('swivel-visited');
        part?.classList.add('swivel-visited');
        active=part;
      }
      button.classList.toggle('chosen',!!s.spin);
      badge.hidden=s.index==null;
      if(!badge.hidden){
        bar.max=s.spin?s.loop:s.intro;bar.value=s.index+1;
        show(motion,(s.spin?t('Loop','循环'):t('Intro','起手'))+' '+bar.value+' / '+bar.max);
      }
    };
  }
  function inspect(task,intro,annotate){
    const area=document.createElement('div');
    area.className='swivel-joint';
    const title=document.createElement('div'),label=document.createElement('label');
    const select=document.createElement('select'),output=document.createElement('output');
    for(let j=0;j<22;j++)select.add(new Option('q['+j+']',String(j)));
    label.append(t('Joint ','关节 '),select,output);
    area.append(title,label);intro.append(area);
    let state;
    function render(){
      const s=state?.swivel;
      if(!s)return;
      const j=Number(select.value);
      show(title,t('Seed ','种子 ')+seed+' · '+t('Opening ','起手编号 ')+(s.opening??'—')+(base?'':t(' · Pull ',' · 回拉编号 ')+(s.pull??'—')));
      show(output,t('Target ','目标 ')+fmt(s.target?.[j])+t(' · Actual ',' · 实测 ')+fmt(s.actual[j])+' rad');
    }
    select.onchange=render;
    return (s,all,...args)=>{annotate(s,all,...args);if(all){state=s;render()}};
  }
  return {grip,menu:'swivel',id:'hl-lab-dex5s',head,jump,mount,inspect,originals};
}
