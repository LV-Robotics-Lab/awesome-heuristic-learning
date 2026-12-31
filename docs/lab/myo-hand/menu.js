import {menu as armMenu} from '../myo-arm/menu.js';
import {picker as systemPicker,connect,bodyMenu} from '../myo-body/menu.js?v=armm2';
import {route,base,extra,preset} from './preset.js';

export function menu(head,q,t){
  if(q.get('myoTask')==='arm')return armMenu(head,q,t,trackSource,systemPicker,connect);
  if(q.get('myoTask')==='body')return bodyMenu(head,q,t,trackSource);
  const cfg=preset(q.get('myoGoal'),q.get('myoSeed'));
  const selected=cfg.mode==='fixed'?'fixed':String(cfg.seed);
  const option=(v,label)=>'<option value="'+v+'"'+(String(v)===selected?' selected':'')+'>'+label+'</option>';
  const short=[base,15970044,15970037,15970157,15970176,15970183];
  const opt=option('fixed',t('Fixed goals','固定目标'))+
    '<optgroup label="'+t('Examples','示例')+'">'+short.map(s=>option(s,'#'+s)).join('')+'</optgroup>'+
    '<optgroup label="'+t('Other published starts','作者其他开局')+'">'+
    Array.from({length:256},(_,i)=>base+i).filter(n=>!short.includes(n)).map(s=>option(s,s)).join('')+'</optgroup>'+
    '<optgroup label="'+t('Extra starts','额外开局')+'">'+
    Array.from({length:16},(_,i)=>option(extra+i,extra+i)).join('')+'</optgroup>'+
    (cfg.mode==='random'&&(cfg.seed<base||cfg.seed>=base+256)&&(cfg.seed<extra||cfg.seed>=extra+16)?option(cfg.seed,cfg.seed):'')+
    option('custom',t('Other seed…','自定种子…'));
  const overlay='<div class="myo-options"><select aria-label="'+t('Five fingertip targets','五个指尖目标')+'">'+opt+'</select>'+systemPicker('hand',t)+
    '<button type="button" class="dex-check">'+(cfg.mode==='fixed'?t('Late bias','末段修正'):t('Pulses','脉冲评分'))+'</button>'+
    '<button type="button" class="myo-tables">'+t('Tables','校准表')+'</button>'+
    '<form hidden><input required inputmode="numeric" pattern="[0-9]{1,10}" maxlength="10" value="'+cfg.seed+
    '" aria-label="'+t('Goal seed, 0 to 4294967295','目标种子，0 到 4294967295')+'"><button>'+t('Load','载入')+'</button>'+
    '<button type="button">'+t('Cancel','取消')+'</button></form></div>';
  function bind(bench,switchHand){
    connect(bench,switchHand);
    const picker=bench.querySelector('.myo-options select'),form=bench.querySelector('.myo-options form'),input=form.querySelector('input');
    picker.onchange=()=>{
      if(picker.value==='custom'){
        picker.value=selected;form.hidden=false;input.select();return;
      }
      switchHand(route,null,preset(picker.value,picker.value));
    };
    form.onsubmit=e=>{
      e.preventDefault();
      switchHand(route,null,preset('random',input.value));
    };
    const cancel=()=>{form.hidden=true;picker.focus()};
    form.querySelector('button[type=button]').onclick=cancel;
    input.onkeydown=e=>{if(e.key==='Escape')cancel()};
    input.oninput=()=>input.setCustomValidity(Number(input.value)>4294967295?t('Try 0–4294967295','范围为 0–4294967295'):'');
    return trackSource(bench,t);
  }
  return {head,overlay,options:cfg,size:'39 '+t('muscles','路肌肉'),liveSource:!!globalThis.CSS?.highlights,bind,
    note:t('Drag to turn the hand. Match each fingertip to its ring. Tap a muscle bar to follow its excitation and activation, or jump to a decision and step through the running Python.',
      '拖动旋转手部，观察实点怎样接近同色圆环。轻点肌肉条查看兴奋度和实际激活，或跳到关键决策，单步执行 Python。')};
}

function trackSource(bench,t){
  const raw=bench.querySelector('.compact'),scroller=bench.querySelector('.scrollcode');
  const output=bench.querySelector('.watch output'),marks=globalThis.CSS?.highlights,key='myo-line';
  let prev=null,offsets,node;
  marks?.delete(key);
  return state=>{
    const el=raw.firstChild;
    if(!marks||raw.hidden||el?.nodeType!==Node.TEXT_NODE){prev=null;return}
    if(el!==node){
      node=el;offsets=[0,0];
      for(let i=0;i<node.length;i++)if(node.data[i]==='\n')offsets.push(i+1);
      prev=null;
    }
    const m=state.reach.mark;
    if(!m?.src){
      marks.delete(key);prev=null;
      if(m)output.textContent=t('Environment · ','环境 · ')+m.fn;
      return;
    }
    output.textContent=(m.file||'hand.py')+'  L'+(m.line||m.src)+' · '+m.fn;
    if(prev===m.src)return;
    prev=m.src;
    const range=document.createRange(),start=offsets[m.src];
    range.setStart(node,start);range.setEnd(node,(offsets[m.end+1]??node.length)-1);
    marks.set(key,new Highlight(range));
    const b=range.getBoundingClientRect(),r=scroller.getBoundingClientRect();
    if(b.top<r.top+6||b.bottom>r.bottom-8)scroller.scrollTop+=b.top-r.top-r.height*.2;
  };
}
