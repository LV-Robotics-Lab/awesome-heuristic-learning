import {view} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {guide} from './guide.js';

const id='push-alphabet';
const base='https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/';
const mm=n=>(1000*n).toFixed(1);
const xy=(pair,scale=1)=>pair.slice(0,2).map(x=>(x*scale).toFixed(1)).join(', ');
const arm=a=>a?'R':'L';
function show(e,t){
  const {marker:key,v}=e;
  switch(key){
    case 'layout':return v[0]+' · '+mm(v[1])+' mm';
    case 'assign':return v.map((x,a)=>arm(a)+' '+(x.join('')||'—')).join(' · ');
    case 'sense':return v.map((x,a)=>arm(a)+' '+xy(x)).join(' · ');
    case 'reuse':case 'coverage':case 'score':return v.join(' / ');
    case 'candidates':return v[0]+' → '+v[1]+' · '+v[2]+' mm';
    case 'rank':return v[0]+(v[1]!=null?' · '+v[1].toFixed(2):'');
    case 'plan':return 'c'+v[0]+' · '+v[1]+t(' steps',' 步')+' · '+v[2].toFixed(2);
    case 'retry':return v;
    case 'action':return arm(v[0])+' '+v[1]+' · '+xy(v[2]);
    case 'guard':return arm(v[0])+' '+(v[1]?t('shortened','缩短'):t('clear','可行'));
    case 'send':return v.map((x,a)=>arm(a)+' '+(x?x.map(mm).join(', '):'—')).join(' · ');
    case 'frame':case 'rest':return v.toFixed(3)+' s';
    case 'feedback':return v.map(x=>xy(x)).join(' · ');
    case 'observe':return arm(v[0])+' · '+v[1]+t(' placed',' 已放好');
    case 'check':return v[0]+' '+mm(v[1])+' / '+mm(v[2])+' mm · '+mm(v[3])+' mm/s '+(v[4]?'✓':'×');
  }
}

export function mount(c){
  const t=c.tr;
  view(c,{
    id,style:new URL('./style.css',import.meta.url),link:base+'README.md#preview-a-word-on-cpu',
    top:`<span class="pa-picker"></span>
      <form class="pa-word">
        <input name="word" value="HI" placeholder="A–Z" maxlength="7" autocomplete="off" spellcheck="false"
          aria-label="${t('Word of 1 to 7 letters','输入一至七个英文字母')}" disabled>
        <button type="submit" disabled>${t('Spell','拼字')}</button>
      </form>
      <select class="pa-seed" aria-label="${t('Start seed','开局种子')}" disabled></select>`,
    html:`<div class="pa-table">
        <canvas aria-label="${t('Drag the table to orbit. The two pushers move the letter blocks onto the green outlines.','拖动桌面旋转视角。两个推头将字母推到绿色目标轮廓上。')}"></canvas>
        <div class="pa-hud">
          <output class="pa-clock"></output>
          <output class="pa-count"></output>
          <button class="pa-top" aria-pressed="false">${t('Top view','俯视')}</button>
          <button class="pa-home" aria-label="${t('Reset camera','重置视角')}">⌖</button>
        </div>
        <div class="pa-sides"><output></output><output></output></div>
        <output role="alert" class="pa-error" hidden></output>
      </div>
      <div class="pa-stats">
        <div class="pa-row"></div>
        <div class="pa-options">
          <button class="pa-plan">${t('First plan','首次规划')}</button>
          <label><input type="checkbox">${t('By line','逐条播放')}</label>
          <select class="pa-budget" aria-label="${t('Planner step limit','规划步数上限')}" disabled>
            <option value="8000">${t('8,000 steps','8,000 步')}</option><option value="1500">${t('1,500 steps','1,500 步')}</option>
          </select>
        </div>
      </div>`,
    loading:t('Loading the letter blocks, Python and MuJoCo…','加载字母块、Python 和 MuJoCo…'),
    traceNote:t('The worker runs the original Python planner. Calls include the simulated pushes it evaluates before moving the two tips. Step through the source to see the candidates and the measured outcome.',
      '浏览器运行原版 Python 规划器。调用记录包含正式行动前的物理试推。逐步查看候选位置、实际动作和反馈。'),
    note:t('Type a word to try a different goal.','输入单词更换目标。'),
    worker:new URL('./worker.js',import.meta.url),cycles:true,followFiles:true,showInitial:true,
    chunk:256,seekChunk:64,bind
  });
}
function bind({$,all,t,start,seekTo,signal,note,bench,tablePicker}){
  const q=new URLSearchParams(location.search),form=$('.pa-word'),word=form.querySelector('input'),
    button=form.querySelector('button'),seed=$('.pa-seed'),budget=$('.pa-budget'),row=$('.pa-row'),
    clock=$('.pa-clock'),count=$('.pa-count'),message=$('.pa-error'),plan=$('.pa-plan'),top=$('.pa-top'),
    sides=all('.pa-sides output'),slow=$('.pa-options input'),descriptions=guide(t);
  $('.pa-picker').replaceWith(tablePicker(id));
  for(let i=0;i<100;i++)seed.add(new Option(t('Seed ','种子 ')+i,i));
  seed.value=/^\d{1,2}$/.test(q.get('paSeed'))?String(+q.get('paSeed')):'0';
  budget.value=q.get('paBudget')==='1500'?'1500':'8000';
  let rows,files,geometry,scene,widths,frame,boxes=[],current=null,split,mode;
  const get=()=>({word:word.value.trim().toUpperCase(),seed:+seed.value,budget:+budget.value});
  function warn(text){
    message.hidden=!text;message.textContent=text;word.setAttribute('aria-invalid',String(!!text));
  }
  function validate(w){
    if(!/^[A-Z]{1,7}$/.test(w))return t('Enter 1–7 letters, A–Z.','输入一至七个英文字母。');
    const length=[...w].reduce((total,ch)=>total+widths[ch],(w.length-1)*.032);
    if(length>.660000001)return t('This row is too wide. Try a shorter word.','目标行超过 660 毫米，请缩短单词。');
  }
  function change(ev){
    ev.preventDefault();
    const conf=get(),why=validate(conf.word);
    warn(why);
    if(why){word.focus();return}
    word.value=conf.word;
    const url=new URL(location.href);
    for(const [suffix,v] of [['Word',conf.word],['Seed',conf.seed],['Budget',conf.budget]])url.searchParams.set('pa'+suffix,v);
    url.searchParams.delete('paCue');history.replaceState(history.state,'',url);start(conf);
  }
  form.onsubmit=seed.onchange=budget.onchange=change;
  word.oninput=()=>warn('');
  word.addEventListener('keydown',e=>e.stopPropagation());
  const first=e=>e.marker==='plan';
  plan.onclick=()=>seekTo(first);
  top.onclick=()=>{mode=mode==='top'?'tilt':'top';top.setAttribute('aria-pressed',String(mode==='top'));scene?.home(mode)};
  $('.pa-home').onclick=()=>{mode='tilt';top.setAttribute('aria-pressed','false');scene?.home(mode)};
  function positions(e){
    const {b,speeds}=e.frame;
    let placed=0;
    geometry.goals.forEach(([x,y],i)=>{
      const dx=b[i*7]-x,dy=b[i*7+1]-y,s=speeds[i];
      const ok=Math.abs(dx)<=.01&&Math.abs(dy)<=.01&&s<=.02;
      if(ok)placed++;
      const item=boxes[i];
      item.dataset.pass=String(ok);
      item.querySelector('output').textContent=mm(Math.hypot(dx,dy));
      item.title='ΔX '+mm(dx)+' mm · ΔY '+mm(dy)+' mm · '+mm(s)+' mm/s';
    });
    return placed;
  }
  function paint(e,c){
    if(!e){
      count.textContent=t('Preparing','准备中');
      clock.textContent='0.000 s';sides.forEach(o=>o.textContent='—');
      for(const k of ['paMarker','paStep','paHits','paCandidates','paSteps'])bench.dataset[k]='';
      plan.disabled=true;return;
    }
    const placed=positions(e);
    scene.render(e);
    clock.textContent=e.frame.t.toFixed(3)+' s';
    count.dataset.success=e.last?String(e.result.success):'';
    count.textContent=(e.last?e.result.success?t('Pass','通过'):t('Partial','未全部完成'):t('In place','已就位'))+' '+placed+'/'+geometry.word.length;
    const labels={PLAN:t('Planning','规划'),GOTO:t('Approach','接近'),PUSH:t('Push','推动'),RETREAT:t('Back off','退回')};
    const homes=[t('Left','左'),t('Right','右')];
    for(let a=0;a<2;a++){
      const owner=e.last?'':(e.active[a]||(!e.turn?e.split?.[a].join(''):''));
      const activity=e.last?'':labels[e.arms[a]]||'';
      sides[1-a].textContent=[homes[a],owner,activity].filter(Boolean).join(' · ');
    }
    plan.disabled=false;
    current=e;
    bench.dataset.paMarker=e.marker;bench.dataset.paStep=e.turn;
    bench.dataset.paHits=String(placed);
    bench.dataset.paCandidates=e.trials;
    bench.dataset.paSteps=e.steps||'';
  }
  return {
    files(info){
      files=info.files;rows=info.points;
      return Object.fromEntries(Object.entries(files).filter(([p])=>!p.endsWith('__init__.py')).map(([path,text])=>
        [path,{title:path.split('/').pop(),text,link:base+path}]));
    },
    ready(info){
      widths=info.widths;
      for(const el of [button,word,seed,budget])el.disabled=false;
      scene=studio($('.pa-table canvas'),signal);
      const requested=(q.get('paWord')||'HI').toUpperCase();
      word.value=validate(requested)?'HI':requested;
      if(validate(requested))warn(validate(requested));
      return get();
    },
    program(c){
      current=geometry=frame=split=null;
      $('.pa-table canvas').style.visibility='hidden';count.dataset.success='';
      row.replaceChildren();
      const unit=document.createElement('span');
      unit.textContent=t('Error · mm','偏差 · mm');row.append(unit);
      boxes=[...c.word].map(ch=>{
        const cell=document.createElement('div');
        cell.innerHTML='<b>'+ch+'</b><output>—</output>';row.append(cell);return cell;
      });
      note(t('CPU preview · Two closed grippers act as moving boxes. Enter 1–7 letters, then press Spell. Each centre must finish within 10 mm on both axes at 20 mm/s or slower. Long words can take several minutes.',
        'CPU 预览用两个长方体模拟闭合夹爪。输入一至七个英文字母并点击拼字。每个字块的中心横纵偏差都要在 10 毫米以内，速度不超过每秒 20 毫米。较长单词可能需要几分钟。'));
      return {size:'Python · MPC',file:rows[0].path,lines:rows.map(({key,path},i)=>[i+1,...descriptions[key],path])};
    },
    statement(i){const r=rows[i-1];return files[r.path].split('\n')[r.n-1].trim()},
    sourceLine(i){return rows[i-1].n},
    byLine(){return slow.checked},
    delay(){return slow.checked?235:current?.yieldFrame?170:31},
    landmark(){return q.get('paCue')==='end'?e=>e.last:q.get('paCue')==='first'?first:null},
    received(e){
      if(e.geometry){geometry=e.geometry;scene.prepare(geometry);$('.pa-table canvas').style.visibility='visible';delete e.geometry}
      if(e.marker==='assign')split=e.v;
      if(e.frame)frame=e.frame;
      e.frame=frame;e.split=split;
    },
    value:e=>show(e,t),
    paint
  };
}
