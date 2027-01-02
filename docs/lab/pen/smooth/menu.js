import {choice,parse,seeds,source,suites} from './config.js';

const show=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const fmt=n=>n==null?'—':n.toFixed(3);
const pct=f=>Math.round(100*f)+'%';
export function smoothControls(search,t,svg){
  const cfg=parse(search.get('grip'),search.get('seed'));
  if(!cfg)return;
  const {grip,mode,seed,suite}=cfg;
  if(!document.querySelector('link[data-pen-smooth]')){
    const css=document.createElement('link');
    css.dataset.penSmooth='';css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);
    document.head.append(css);
  }
  const labels=[t('Slippery','低摩擦'),t('Standard','标准'),t('Friction','变摩擦'),t('Pushes','推扰'),t('Mass','变质量'),t('Mixed','综合')];
  const programs=['base','smooth','hybrid'],sizes=['365 B','598 B','5,397 B'];
  const options=(list,chosen,label)=>list.map((key,i)=>'<option value="'+key+'"'+(key===chosen?' selected':'')+'>'+label(key,i)+'</option>').join('');
  const head='<label class="seed smooth-start"><span>'+t('Drop','开局')+'</span><select aria-label="'+t('Paired drop','同一开局')+'">'+
    options(seeds,seed,(_,i)=>'#'+(i+1))+'</select>'+svg('down')+'</label>'+
    '<label class="smooth-suite"><select aria-label="'+t('Test condition','测试条件')+'">'+options(suites,suite,(_,i)=>labels[i])+'</select>'+svg('down')+'</label>'+
    '<div class="start-method smooth-compare" role="group" aria-label="'+t('Program','程序')+'">'+programs.map((name,i)=>
      '<button type="button" data-pen-mode="'+name+'" aria-pressed="'+(name===mode)+'">'+
        (i===2?t('Hybrid','混合'):sizes[i])+'</button>').join('')+'</div>';
  const pushed=suite==='poke'||suite==='mixed';
  const jump='<button type="button" class="load-decision smooth-jump">'+svg('step')+
    (pushed?t('To push','到推扰'):mode==='hybrid'?t('To switch','到切换'):mode==='base'?t('First loop','首轮结束'):t('Start loop','开始循环'))+'</button>'+
    '<div class="smooth-live" hidden><span></span><progress max="1"></progress></div>';
  let active,parts=[];
  function originals(raw,scroller,task){
    if(!task.raw)return;
    active=null;
    const block=document.createElement('span');
    parts=task.raw.split('\n').map((line,i)=>{
      if(i)block.append('\n');
      const part=document.createElement('span');
      part.textContent=line;block.append(part);
      return part;
    });
    raw.firstChild.replaceWith(block);
  }
  function mount(q,change,checkpoint){
    const url=new URL(location.href);
    url.searchParams.set('seed',seed);
    for(const k of ['phase','jointDrag'])url.searchParams.delete(k);
    if(url.href!==location.href)history.replaceState(null,'',url);
    const select=q('.smooth-start select'),conditions=q('.smooth-suite select'),picker=q('.pen-grip select');
    const jump=q('.smooth-jump'),badge=q('.smooth-live'),label=badge.querySelector('span'),bar=badge.querySelector('progress');
    show(q('.stage-head strong'),'Dex5-S');
    show(q('.program-size'),sizes[programs.indexOf(mode)]);
    show(q('.blurb'),t('Try drop #1 on a slippery hand. Compare abrupt steps (365 B), smooth transitions (598 B) and a camera-triggered switch (Hybrid).',
      '试试低摩擦下的第 1 个开局，对照直接换手势（365 B）、平滑过渡（598 B）和观测后切换（混合版）。'));
    const evidence=q('.phase-link');
    evidence.href='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/smooth';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    show(evidence,t('Paired tests ↗','配对测试 ↗'));
    q('.original-link').href=source[mode];
    for(const name of programs)q('[data-pen-mode="'+name+'"]').onclick=()=>{
      if(name!==mode)change(choice(name,suite),null,seed);
    };
    picker.value='smooth';
    picker.onchange=()=>change(picker.value);
    select.title=t('Seed ','种子 ')+seed;
    select.onchange=()=>change(grip,null,select.value);
    conditions.onchange=()=>change(choice(mode,conditions.value),null,seed);
    jump.onclick=checkpoint;
    return ({smooth:s})=>{
      if(!s)return;
      const part=parts[s.at-1];
      if(active!==part){
        active?.classList.remove('smooth-visited');
        part?.classList.add('smooth-visited');active=part;
      }
      jump.classList.toggle('chosen',pushed?!!s.force:!!s.spin);
      badge.hidden=!(s.force||s.mix||s.height!=null);
      if(badge.hidden)return;
      const [a,b,weight,blend]=s.mix??[];
      const detail=s.force?t('Push ','推力 ')+fmt(s.force)+' N':s.mix==null?
        t('Height ','高度 ')+Math.round(1000*s.height)+' mm':mode==='base'?
        t('Pose ','姿态 ')+(a+1)+' / 8':blend===0?t('Catch','接笔'):
        t('Pose ','姿态 ')+(a+1)+' → '+(b+1)+' · '+pct(weight);
      show(label,detail);
      bar.hidden=!!s.force||s.mix==null||!blend;
      bar.value=weight??0;
    };
  }
  function inspect(task,intro,annotate){
    const area=document.createElement('div'),label=document.createElement('label'),title=document.createElement('div');
    const select=document.createElement('select'),output=document.createElement('output');
    area.className='smooth-joint';
    for(let j=0;j<22;j++)select.add(new Option('q['+j+']',String(j)));
    label.append(t('Joint ','关节 '),select,output);
    area.append(title,label);intro.append(area);
    let state;
    function render(){
      const s=state?.smooth;
      if(!s)return;
      show(title,t('Seed ','种子 ')+seed+' · '+(35*s.mass).toFixed(1)+' g · '+t('Joint friction ','关节摩擦 ')+fmt(s.joint)+'×');
      const j=Number(select.value);
      show(output,t('Target ','目标 ')+fmt(s.target?.[j])+t(' · Actual ',' · 实测 ')+fmt(s.actual[j])+' rad');
    }
    select.onchange=render;
    return (s,all,...args)=>{annotate(s,all,...args);if(all){state=s;render()}};
  }
  return {grip,menu:'smooth',id:'pen-smooth',head,jump,mount,inspect,originals};
}
