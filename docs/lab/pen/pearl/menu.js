import {parse,encode,release,defaultGrip,firstSeed,arms} from './options.js';

const url='https://github.com/chenyiyiagnes-bit/PEARL/tree/e1103cdbca2a054931ccd6a3604e9e424e7bfb2c/02-benchmarks/phi7-dexterous-hand/';
const set=(el,value)=>{if(el&&el.textContent!==value)el.textContent=value};
const select=(title,key,pairs,value)=>'<label class="ph-'+key+'"><select aria-label="'+title+'">'+pairs.map(
  ([code,label])=>'<option value="'+code+'"'+(code===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>';

function original(raw,scroller,task,t){
  const {sources,bytes}=task.guide;
  const holder=document.createElement('span');
  holder.className='ph-code';
  const strip=document.createElement('span'),file=document.createElement('select'),size=document.createElement('span');
  strip.className='ph-strip';
  file.ariaLabel=t('Player, parameters and evaluator','策略、参数及评测器');
  for(const [i,s] of sources.entries())file.add(new Option(s.name,i));
  const code=document.createElement('span'),link=document.createElement('a'),copy=document.createElement('button');
  code.className='ph-text';
  link.target='_blank';link.rel='noopener noreferrer';link.textContent=t('Source ↗','原文 ↗');
  function load(i){
    const entry=sources[i];
    file.value=i;
    code.textContent=entry.text;
    link.href=entry.source;
    size.textContent=entry.size.toLocaleString('en-US')+' B';
    copy.textContent=t('Copy','复制');
    scroller.scrollTop=0;
  }
  file.onchange=()=>load(+file.value);
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(code.textContent);copy.textContent=t('Copied','已复制')}
    catch{copy.textContent=t('Select text','请选中文字')}
  };
  strip.append(file,size,copy,link);
  const fine=document.createElement('span');
  fine.className='ph-bytes';
  fine.textContent=sources.slice(0,-1).map(s=>s.name+' ('+s.size.toLocaleString('en-US')+' B)').join(' + ')+
    ' = '+bytes.toLocaleString('en-US')+t(' B · evaluator excluded',' B · 不含评测器');
  holder.append(strip,fine,code);
  raw.replaceChildren(holder);
  load(Math.max(0,sources.findIndex(s=>s.name==='policy.py')));
}

function chart(node,t){
  const group=document.createElement('div');
  group.className='ph-joints';
  const caption=document.createElement('div');
  group.append(caption);
  const labels=Array.from({length:22},(_,j)=>{
    const b=document.createElement('span'),value=document.createElement('code');
    b.textContent='q'+j+' ';
    b.append(value);
    group.append(b);
    return value;
  });
  node.append(group);
  return r=>{
    if(!r?.target){group.hidden=true;return}
    group.hidden=false;
    set(caption,t('Target angles in radians','目标角度，单位为弧度')+' · '+(r.enter?'intro':'loop')+'['+r.row+']');
    r.target.forEach((v,i)=>set(labels[i],v.toFixed(4)));
  };
}

export function pearlControls(search,t,svg){
  const cfg=parse(search.get('grip'));
  if(!cfg)return null;
  const seed=release(search.get('seed'));
  if(!document.querySelector('link[data-pearl]')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.dataset.pearl='';css.href=new URL('./styles.css',import.meta.url);
    document.head.append(css);
  }
  const names=[t('Φ7 fit','Φ7 重建'),t('Original','源策略'),t('Inverse','普通逆解'),t('Independent','分量独立'),t('Withheld','撤回反馈')];
  const head='<div class="ph-controls">'+select(t('Motion source','示范来源'),'src',
    [['demo',t('365 B demo','365 B 示范')],['self',t('Scratch','自搜示范')]],cfg.src)+
    select(t('Player','策略'),'arm',arms.map((key,i)=>[key,names[i]]),cfg.arm)+
    select(t('Pen diameter','笔直径'),'size',[['thin','16 mm'],['wide','17.6 mm']],cfg.wide?'wide':'thin')+
    '<label class="seed ph-drop"><select aria-label="'+t('Release seed','释放种子')+'">'+
    Array.from({length:16},(_,j)=>'<option'+(firstSeed+j===seed?' selected':'')+'>'+(firstSeed+j)+'</option>').join('')+
    '</select></label></div>';
  const jump='<aside class="ph-bar" hidden><output></output><div>'+
    '<i></i>'.repeat(22)+'</div></aside>';
  function mount(q,change){
    const page=new URL(location.href);
    page.searchParams.set('seed',seed);
    for(const key of ['phase','jointDrag'])page.searchParams.delete(key);
    if(page.href!==location.href)history.replaceState(null,'',page);
    const grip=q('.pen-grip select'),speed=q('.speed select'),stage=q('.stage');
    for(const n of [8,32])speed.add(new Option(n+'×',String(n)),speed.options.length-1);
    const move=()=>change(encode({src:q('.ph-src select').value,wide:q('.ph-size select').value==='wide',arm:q('.ph-arm select').value}),null,q('.ph-drop select').value);
    for(const key of ['src','arm','size','drop'])q('.ph-'+key+' select').onchange=move;
    grip.value=defaultGrip;
    grip.onchange=()=>{if(!parse(grip.value)&&Number(speed.value)>2)speed.value='1';change(grip.value)};
    set(q('.stage-head strong'),'Dex5-S');
    set(q('.program-size'),cfg.arm==='base'&&cfg.src==='demo'?'365 B':'Φ7');
    q('.original-link').href=url;
    const evidence=q('.phase-link');
    evidence.href=url+'records/formal.jsonl';
    set(evidence,t('All releases ↗','全部开局 ↗'));
    const note=cfg.src==='self'?
      t('A motion found from scratch can catch the pen briefly. None of the five versions completed a full minute in the 32 reference trials.',
        '自搜动作能短暂接住笔。五版程序在原文各自的 32 次测试中，都未通过一分钟的考验。'):
      cfg.wide&&(seed===73103011||seed===73103012)?
        t('Switch between Φ7 fit and Original on this same release. Try seeds 73103011 and 73103012 to see the trade-off.',
          '在同一开局下切换「Φ7 重建」和「源策略」。试试 73103011 和 73103012，两个开局中胜出的一方正好相反。'):
        t('One noisy reading sets the starting pose. Compare the original against a table recovered from one successful demonstration.',
          '一次带噪观测决定起点。对照原策略和从一次成功示范中还原的动作表。');
    set(q('.blurb'),note);
    const bar=q('.ph-bar'),caption=bar.firstChild,bars=[...bar.querySelectorAll('i')];
    let prev='';
    return state=>{
      const r=state.pearl;
      if(!r)return;
      stage.dataset.phSeed=r.seed;
      stage.dataset.phTick=r.count;
      stage.dataset.phPhase=r.enter?'intro':'loop';
      bar.hidden=!r.target;
      if(!r.target){prev='';return}
      const tag=(r.enter?t('Catch','入手'):t('Loop','循环'))+' ['+r.row+']';
      if(prev!==tag){
        set(caption,tag+t(' · 22 targets',' · 22 关节目标'));
        bars.forEach((b,j)=>{
          const a=r.target[j];
          b.classList.toggle('ph-neg',a<0);
          b.style.height=Math.max(1,Math.min(12,Math.abs(a)*6))+'px';
          b.style.top=a<0?'12px':'auto';
          b.style.bottom=a<0?'auto':'12px';
        });
        prev=tag;
      }
    };
  }
  return {id:'pearl-pen',grip:cfg.grip,menu:defaultGrip,head,jump,mount,
    originals(raw,scroll,task){original(raw,scroll,task,t)},
    inspect(task,intro,annotate){
      const display=chart(intro,t);
      const label=intro.closest('.bench')?.querySelector('.program-size');
      set(label,task.guide.bytes.toLocaleString('en-US')+' B');
      return (state,all,...args)=>{annotate(state,all,...args);if(all)display(state.pearl)};
    }
  };
}
