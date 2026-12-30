import {trials} from './scrambles.js';
import {setup,clean} from './input.js';

export function menu(head,query,t,svg){
  const {choice,word}=setup(query.get('scramble'));
  const plan=query.get('planner')==='lookahead'?'lookahead':'human';
  function opt(v,label,match=choice){
    return '<option value="'+v+'"'+(v===match?' selected':'')+'>'+label+'</option>';
  }
  const presets=opt('flick',"R U2 R′")+opt('ua','Ua')+opt('ub','Ub')+
    opt('full',t('Full solve','完整打乱'))+opt('custom',t('My scramble…','自己打乱…'));
  const tests=trials.map(([seed],i)=>opt(String(seed),'#'+(i+1)+' · '+seed)).join('');
  const scramble=t('Scramble','打乱'),strategy=t('Planner','求解器');
  const meters=['L','R'].map(letter=>'<span class="dex-meter">'+letter+'<span>'+
    Array.from({length:5},()=>'<i></i>').join('')+'</span></span>').join('');
  const overlay='<div class="dex-options">'+
    '<select class="dex-word" aria-label="'+scramble+'" title="'+word+'">'+presets+
    '<optgroup label="'+t('Published scrambles','原作者测试集')+'">'+tests+'</optgroup></select>'+
    '<select class="dex-plan" aria-label="'+strategy+'">'+opt('human',t('Staged CFOP','分步 CFOP'),plan)+opt('lookahead',t('Lookahead','前瞻规划'),plan)+'</select>'+
    '<button type="button" class="dex-close" aria-pressed="false">'+t('Close-up','特写')+'</button></div>'+
    '<form class="dex-form" hidden><label>'+t('Enter up to 40 moves','输入不超过 40 步')+
    '<input autocorrect="off" spellcheck="false" maxlength="200" value="'+word+'"></label>'+
    '<span><button type="button">'+t('Cancel','取消')+'</button><button type="submit">'+t('Solve','还原')+'</button></span></form>'+
    '<div class="dex-hud" aria-hidden="true">'+meters+'<output class="dex-stage"></output><b></b></div>'+
    '<button class="grasp-jump dex-check" type="button">'+t('First turn','首次转面')+'</button>';
  return {head,overlay,options:{scramble:word,plan},size:'52 × 1 kHz',
    note:t('The two Wuji hands solve a new plan from 54 stickers. Choose a scramble or enter your own. The bars show ten fingertip loads, from thumb to little finger.',
      '两只舞肌手从 54 张贴纸重新规划动作。可选择打乱局面，也可自己输入。两组短柱按拇指到小指显示十个指腹的受力。'),
    bind(root,change){
      const q=s=>root.querySelector(s),wordSel=q('.dex-word'),planSel=q('.dex-plan');
      const form=q('.dex-form'),input=q('.dex-form input');
      function cancel(){form.hidden=true;wordSel.value=choice;wordSel.focus()}
      function rerun(value){
        change('dexcuber',null,{scramble:value,planner:planSel.value});
      }
      wordSel.onchange=()=>{
        if(wordSel.value==='custom'){
          form.hidden=false;input.focus();input.select();
        }else rerun(wordSel.value);
      };
      // A previously entered scramble can be edited again from the same option.
      if(choice==='custom'){
        const edit=document.createElement('option');
        edit.text=t('My scramble','当前打乱');edit.value='current';wordSel.prepend(edit);
        wordSel.value='current';q('.dex-form button').onclick=()=>{cancel();wordSel.value='current'};
      }else q('.dex-form button').onclick=cancel;
      planSel.onchange=()=>rerun(choice==='custom'?word:choice);
      form.onsubmit=e=>{
        e.preventDefault();
        const v=clean(input.value);
        if(v){rerun(v);return}
        input.setCustomValidity(t("Use moves like R U2 R' separated by spaces.","请用空格隔开，如 R U2 R'。"));
        input.reportValidity();
      };
      input.oninput=()=>input.setCustomValidity('');
      input.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')q('.dex-form button').click()};
      const bars=[...root.querySelectorAll('.dex-meter i')],label=q('.dex-stage'),chip=q('.dex-hud b');
      return s=>{
        if(!s.turns)return;
        bars.forEach((bar,i)=>bar.style.transform='scaleY('+Math.max(.08,Math.min(1,(s.forces?.[i]??0)/10))+')');
        const hitting=s.phase==='check'||s.phase==='landing';
        label.textContent=s.report?(s.report.ok?'✓ 54/54':s.report.issues[0]?.replaceAll('_',' ')):
          hitting&&s.last?.landing&&s.last.i===s.cursor+1?s.last.matched+'/54':
          s.stage??t('Steady','保持');
        chip.textContent=s.report?(s.report.ok?'✓':'×'):(s.turns[s.cursor]||'·');
        chip.classList.toggle('bad',s.report?.ok===false||s.last?.ok===false);
      };
    }};
}
