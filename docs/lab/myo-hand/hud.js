import {inspector} from './tables.js';
import {colors} from './preset.js';

const value=(el,s)=>{if(el.textContent!==s)el.textContent=s};
export function hud(view,anatomy,repaint){
  const {zh,muscles}=anatomy,t=(en,cn)=>zh?cn:en;
  const field=(cls,html,type='div')=>{
    const el=document.createElement(type);el.className='myo-'+cls;el.innerHTML=html;
    view.append(el);return el;
  };
  const probe=field('probe','<b></b><span></span><em></em>');
  const [operation,shown,branch]=probe.children;
  const scores=document.createElement('canvas');
  scores.className='myo-scores';scores.width=320;scores.height=64;scores.hidden=true;
  scores.title=t('Candidate costs, min to max. The chosen row turns amber.',
    '候选代价从最低到最高按比例显示，选中的行会变为橙色。');
  probe.append(scores);
  const digits=t(['Thumb','Index','Middle','Ring','Little'],['拇指','食指','中指','无名指','小指']);
  const inspect=inspector(view,t,muscles,digits,anatomy.tables);
  let recent=null;
  inspect.trigger.onclick=()=>inspect.open(recent);
  const goals=field('goals','<small>'+t('Tip → ring · mm','指尖 → 圆环 · 毫米')+'</small>'+
    digits.map((name,i)=>'<button type="button" aria-pressed="false" style="--color:'+colors[i]+
      '"><i></i>'+name+'<b></b></button>').join(''));
  const isolate=field('view',t('Tendons','肌腱'),'button');
  isolate.title=t('Toggle the bones to inspect muscle paths','切换骨骼，查看肌肉路径');
  isolate.type='button';isolate.setAttribute('aria-pressed','false');
  const hold=field('window','<span></span><div>'+'<i></i>'.repeat(15)+'</div>');
  const bars=field('rack','<div class="myo-header"><select aria-label="'+t('Inspect muscle','查看肌肉')+'">'+
    muscles.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+
    '</select><span></span><b></b></div>'+
    '<div class="myo-bars">'+muscles.map((v,i)=>'<button type="button" data-j="'+i+'" aria-label="'+v+
    '" aria-pressed="false"><i></i></button>').join('')+'</div><div class="myo-footer"><span></span><span></span><span></span></div>');
  const select=bars.querySelector('select'),rack=bars.querySelector('.myo-bars');
  rack.title=t('Bar height shows √activation. White marks show √|candidate|, prior to stimulation.',
    '柱高为激活度的平方根。白线为本拍候选值绝对值的平方根。');
  const buttons=[...rack.children],name=bars.querySelector('.myo-header span'),val=bars.querySelector('.myo-header b');
  const [applied,pending,total]=bars.querySelector('.myo-footer').children;
  const labels=[...goals.querySelectorAll('button')],ticks=[...hold.querySelectorAll('i')];
  const focus={finger:-1,muscle:-1,only:false};
  let selected=0;
  function choose(j){
    selected=j;focus.muscle=j;select.value=String(j);
    repaint();
  }
  select.onchange=()=>choose(Number(select.value));
  isolate.onclick=()=>{
    focus.only=!focus.only;
    isolate.setAttribute('aria-pressed',String(focus.only));
    isolate.textContent=focus.only?t('Bones','骨骼'):t('Tendons','肌腱');
    repaint();
  };
  labels.forEach((b,i)=>b.onclick=()=>{
    focus.finger=focus.finger===i?-1:i;
    labels.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(j===focus.finger)));
    repaint();
  });
  buttons.forEach((b,j)=>b.onclick=()=>choose(j));
  function atPointer(e){
    const p=rack.getBoundingClientRect();
    const j=Math.min(38,Math.max(0,Math.floor((e.clientX-p.left)*39/p.width)));
    if(j!==selected)choose(j);
  }
  rack.addEventListener('pointerdown',e=>{rack.setPointerCapture(e.pointerId);atPointer(e)});
  rack.addEventListener('pointermove',e=>{if(rack.hasPointerCapture(e.pointerId))atPointer(e)});
  function refresh(s,palette){
    const {mark:m,active,levels,action,ctrl,history}=s;
    recent=s.pulse;
    const step=m?.src?'L'+m.src+' · '+m.fn:m?.fn||t('Five targets','五指目标');
    value(operation,step);
    value(shown,m?.value??t('Drag to orbit','拖动旋转视角'));
    const gate=m?.gate?.split(' ').filter(Boolean).map(x=>'L'+x.slice(0,-1)+(x.endsWith('✓')?t(' true',' 真'):t(' false',' 假'))).join(' · ');
    const signals=m?[gate,m.clips?'cap ×'+m.clips:''].filter(Boolean).join(' · '):'';
    const scoring=m?.kind==='index';
    const tableName=scoring?s.pulse.bank==='hold'?'COMMANDS':'NEXT_PULSES':null;
    const row=scoring?s.pulse.row:null;
    scores.hidden=!s.costs;
    if(s.costs){
      const c=scores.getContext('2d'),[lo,hi,cost]=s.costs,w=scores.width/cost.length;
      c.clearRect(0,0,scores.width,scores.height);
      c.fillStyle='#81cfc0';
      cost.forEach((x,k)=>{
        const h=4+58*(x-lo)/Math.max(hi-lo,1e-12);
        c.fillRect(k*w,64-h,w-.25,h);
      });
      if(scoring){c.fillStyle='#ff9f58';c.fillRect(w*row-2,0,5,64)}
    }
    value(branch,scoring?tableName+'['+row+']':signals);
    labels.forEach((el,i)=>value(el.lastChild,s.point[i].toFixed(s.point[i]>=100?0:1)));
    value(hold.firstChild,(s.n<86?t('Hold ','保持 '):'')+'86–100'+(s.n<86?'':' · '+history.filter(Boolean).length+'/15'));
    ticks.forEach((el,i)=>el.className=i>=history.length?'':history[i]?'pass':'miss');
    if(focus.muscle<0){
      selected=active.reduce((p,x,i)=>x>active[p]?i:p,0);
      select.value=String(selected);
    }
    const kind=m?.kind, isLevel=kind==='drive'||kind==='delta',isAction=kind==='action';
    const hasCmd=s.n>0||isAction||m?.src===434||m?.kind==='environment';
    const pick=scoring?anatomy.tables[tableName].subarray(row*39,row*39+39):
      isLevel?levels:isAction?action:ctrl;
    const label=kind==='delta'||scoring?'Δ':kind==='drive'?t('level','候选'):isAction?t('cmd','动作'):t('exc','兴奋');
    const i=selected;
    value(name,(focus.muscle<0?t('Peak · ','峰值 · '):'')+t('Act ','激活 ')+(100*active[i]).toFixed(1)+'%');
    value(val,label+' '+pick[i].toFixed(3));
    value(applied,t('Cmd ','动作 ')+(hasCmd?action[i].toFixed(3):'—'));
    value(pending,t('Exc ','兴奋 ')+ctrl[i].toFixed(3));
    value(total,t('Act ','激活 ')+active[i].toFixed(3));
    for(let j=0;j<39;j++){
      const b=buttons[j],bar=b.firstChild;
      b.setAttribute('aria-pressed',String(j===i));
      b.title=muscles[j]+' · '+(100*active[j]).toFixed(1)+'% · '+rack.title;
      bar.style.height=(100*Math.sqrt(Math.max(0,active[j])))+'%';
      bar.style.background=palette[j];
      b.style.setProperty('--pending',Math.min(96,Math.sqrt(Math.abs(pick[j]))*100)+'%');
      b.style.setProperty('--show',isLevel||isAction||scoring?'1':'0');
    }
  }
  function clear(){
    focus.finger=focus.muscle=-1;
    labels.forEach(b=>b.setAttribute('aria-pressed','false'));
    if(focus.only)isolate.click();
  }
  return {focus,refresh,clear,destroy(){inspect.destroy();[goals,probe,hold,bars,isolate].forEach(x=>x.remove())}};
}
