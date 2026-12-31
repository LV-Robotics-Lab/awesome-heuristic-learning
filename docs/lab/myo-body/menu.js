import {base,extra,preset,example} from './preset.js';

export function picker(task,t){
  return '<select class="myo-system" aria-label="'+t('Muscle group','肌肉组')+'">'+[
    ['hand',t('39 Hand','39 五指')],['body',t('354 Body','354 站立')],['arm',t('50 Arm','50 手臂')]
  ].map(([v,s])=>'<option value="'+v+'"'+(v===task?' selected':'')+'>'+s+'</option>').join('')+'</select>';
}

export function connect(bench,switchHand){
  const el=bench.querySelector('.myo-system');
  el.onchange=()=>switchHand('myo-reach',null,{myoTask:el.value});
}

export function bodyMenu(head,q,t,trackSource){
  const cfg=preset(q.get('myoGoal'),q.get('myoSeed'),q.get('myoPolicy'));
  const current=cfg.mode==='fixed'?'fixed':String(cfg.seed);
  const option=(v,label)=>'<option value="'+v+'"'+(current===String(v)?' selected':'')+'>'+label+'</option>';
  const examples=[example,15970139,15970145,15970017,15970205,base];
  const bank=Array.from({length:256},(_,i)=>base+i).filter(n=>!examples.includes(n));
  const opt=option('fixed',t('Fixed','固定'))+
    '<optgroup label="'+t('Paired trials','同目标对照')+'">'+
      examples.map(n=>option(n,n)).join('')+'</optgroup>'+
    '<optgroup label="'+t('Other published trials','作者其他开局')+'">'+bank.map(n=>option(n,n)).join('')+'</optgroup>'+
    '<optgroup label="'+t('Extra trials','额外开局')+'">'+Array.from({length:16},(_,i)=>option(extra+i,extra+i)).join('')+'</optgroup>'+
    (cfg.mode==='random'&&(cfg.seed<base||cfg.seed>=base+256)&&(cfg.seed<extra||cfg.seed>=extra+16)?option(cfg.seed,cfg.seed):'')+
    option('custom',t('Other seed…','自定种子…'));
  const overlay='<div class="myo-options body-controls">'+picker('body',t)+
    '<select class="body-goal" aria-label="'+t('Goal seed','目标种子')+'">'+opt+'</select>'+
    '<select class="body-policy" aria-label="'+t('Control mode','控制方式')+'">'+
      '<option value="feedback">'+t('Feedback','反馈')+'</option>'+
      '<option value="open"'+(cfg.policy==='open'?' selected':'')+'>'+t('Open loop','开环')+'</option></select>'+
    '<button type="button" class="dex-check">'+(cfg.policy==='open'?t('Plan','看计划'):t('Reflex','看反射'))+'</button>'+
    '<form hidden><input required inputmode="numeric" pattern="[0-9]{1,10}" maxlength="10" value="'+cfg.seed+
    '" aria-label="'+t('Goal seed','目标种子')+'"><button>'+t('Load','载入')+'</button>'+
    '<button type="button">'+t('Cancel','取消')+'</button></form></div>';
  function bind(bench,switchHand){
    connect(bench,switchHand);
    const goal=bench.querySelector('.body-goal'),policy=bench.querySelector('.body-policy');
    const form=bench.querySelector('.body-controls form'),input=form.querySelector('input');
    const change=settings=>switchHand('myo-reach',null,settings);
    policy.onchange=()=>change({...cfg,policy:policy.value});
    goal.onchange=()=>{
      if(goal.value==='custom'){goal.value=current;form.hidden=false;input.select();return}
      change(preset(goal.value,goal.value,policy.value));
    };
    form.onsubmit=e=>{e.preventDefault();change(preset('random',input.value,policy.value))};
    const cancel=()=>{form.hidden=true;goal.focus()};
    form.querySelector('button[type=button]').onclick=cancel;
    input.onkeydown=e=>{if(e.key==='Escape')cancel()};
    input.oninput=()=>input.setCustomValidity(Number(input.value)>4294967295?t('Try 0–4294967295','范围为 0–4294967295'):'');
    return trackSource(bench,t);
  }
  return {head,overlay,options:cfg,size:t('354 muscles','354 路肌肉'),liveSource:!!globalThis.CSS?.highlights,bind,
    note:t('Try both modes on one seed. The orange target and turquoise fingertip use world coordinates. Drag to orbit or inspect a muscle. The original MuscleMimic model loads from PyPI for research and personal use.',
      '同一种子可切换开环与反馈。橙色目标和青色食指均用世界坐标。拖动旋转，轻点肌肉条可查看数值。按需读取 PyPI 上的 MuscleMimic 模型，供研究与个人非商业使用。')};
}
