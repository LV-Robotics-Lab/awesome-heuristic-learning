import {parse,seeds,source} from './config.js';

const show=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const fmt=n=>n==null?'—':n.toFixed(3);

export function easonControls(search,t,svg){
  if(search.get('grip')!=='eason')return;
  const seed=parse(search.get('seed'));
  if(!document.querySelector('link[data-pen-eason]')){
    const css=document.createElement('link');
    css.dataset.penEason='';css.rel='stylesheet';css.href=new URL('./style.css',import.meta.url);
    document.head.append(css);
  }
  const head='<label class="seed eason-start"><span>'+t('Drop','开局')+'</span><select aria-label="'+t('Drop seed','落笔种子')+'">'+
    seeds.map((s,i)=>'<option value="'+s+'"'+(s===seed?' selected':'')+'>#'+(i+1)+' · '+s+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const jump='<button type="button" class="load-decision eason-jump">'+svg('step')+t('First choice','看首轮选择')+'</button>'+
    '<div class="eason-pool" hidden><span></span><div>'+seeds.slice(0,18).map(()=>'<i></i>').join('')+'</div></div>';
  function mount(q,change,checkpoint){
    const url=new URL(location.href);
    url.searchParams.set('seed',seed);
    for(const k of ['phase','jointDrag'])url.searchParams.delete(k);
    if(url.href!==location.href)history.replaceState(null,'',url);
    const select=q('.eason-start select'),picker=q('.pen-grip select');
    const badge=q('.eason-pool'),label=badge.querySelector('span'),boxes=[...badge.querySelectorAll('i')];
    show(q('.stage-head strong'),'Dex5s');
    show(q('.program-size'),t('18 waves','18 套波形'));
    show(q('.blurb'),t('Every 0.54 s a simulated hand tries 18 plans. Only seed 870035 passed our 100-start CPU comparison. The author reports 54 passes on Windows.',
      '每隔 0.54 秒，仿真手试跑 18 套方案。我们在 CPU 上复测 100 个开局，仅种子 870035 通过。作者在 Windows 报告通过 54 个。'));
    const evidence=q('.phase-link');
    evidence.href='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/eason';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    show(evidence,t('Planner tests ↗','规划测试 ↗'));
    q('.original-link').href=source;
    picker.value='eason';picker.onchange=()=>change(picker.value);
    select.onchange=()=>change('eason',null,select.value);
    q('.eason-jump').onclick=checkpoint;
    return ({eason:s})=>{
      if(!s)return;
      badge.hidden=!s.cycle;
      const testing=s.pick==null,n=s.scores.length;
      show(label,s.stats?t('Last 10 s · ','末 10 秒 · ')+fmt(s.stats.last10)+t(' turns',' 圈'):
        testing?t('Testing ','试算 ')+n+' / 18':t('Wave ','波形 ')+s.pick+' · '+t('Step ','节拍 ')+(s.row==null?0:s.row+1)+' / 27');
      for(const [i,box] of boxes.entries()){
        const state=i===s.best?'best':i<n?'tried':'';
        if(box.className!==state)box.className=state;
      }
    };
  }
  function inspect(task,intro,annotate){
    const area=document.createElement('div'),label=document.createElement('label'),title=document.createElement('div');
    const select=document.createElement('select'),output=document.createElement('output'),params=document.createElement('div');
    const scores=document.createElement('div');
    area.className='eason-joint';
    for(let j=0;j<22;j++)select.add(new Option('q['+j+']',String(j)));
    label.append(t('Joint ','关节 '),select,output);
    area.append(title,label,params,scores);intro.append(area);
    let state;
    function render(){
      const s=state?.eason;
      if(!s)return;
      show(title,t('Cycle ','周期 ')+s.cycle+' / 112 · '+t('Seed ','种子 ')+s.seed);
      const j=+select.value;
      show(output,t('Target ','目标 ')+fmt(s.target[j])+t(' · Actual ',' · 实测 ')+fmt(s.actual[j])+' rad');
      const triple=v=>[1,23,45].map(i=>v[j+i].toFixed(6)).join('  ');
      show(params,t('Center / sine / cosine','中心角 / 正弦 / 余弦')+' (rad)\n'+
        t('Base  ','基准  ')+triple(s.base)+'\n'+t('Used  ','执行  ')+triple(s.active));
      show(scores,s.stats?t('Hand contact steps ','接触步数 ')+s.stats.hand_contact_steps+
        t(' · Floor ',' · 触地 ')+s.stats.floor_contact_steps+t(' · Replay error ',' · 重放误差 ')+s.stats.max_qpos_error.toExponential(1):
        s.best==null?'':t('Best so far ','当前最高 ')+s.best+' · '+fmt(s.scores[s.best]));
    }
    select.onchange=render;
    return (s,all,...args)=>{annotate(s,all,...args);if(all){state=s;render()}};
  }
  return {grip:'eason',menu:'eason',id:'pen-eason',head,jump,mount,inspect,originals(){}};
}
