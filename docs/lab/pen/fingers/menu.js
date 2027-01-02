// One hand, pen, policy and release per URL. A policy switch only restarts
// the execution. Body geometry, the initial free joint and observation are
// independent of the policy.
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const fmt=(v,d=3)=>v==null?'—':v.toFixed(d);
const signed=v=>(v>0?'+':'')+v.toFixed(1)+'%';
const set=(n,v)=>{if(n.textContent!==v)n.textContent=v};
const first=845230,size=128,parts='TABCDE';
const finger=j=>j<4?0:j<9?1:j<13?2:j<17?3:4;
const rawAngle=c=>((c.charCodeAt(0)+26)%226-127)*.014;

// The repository omits Hand 3 adaptations and a few policy variants.
// Do not reroute those choices to a policy fitted to a different hand.
export function modes(pair){
  if(!/^[0-2][0-5]$/.test(pair))return '';
  if(/[03]$/.test(pair))return 's';
  if(pair==='01')return 'st';
  return 'st'+(['02','05','12','15','25'].includes(pair)?'a':'')+'g'+(['04','14','05'].includes(pair)?'m':'');
}
export function current(search){
  const grip=search.get('grip');
  if(!/^fingers(?:-[0-2][0-5][stagm])?$/.test(grip))return;
  const key=grip==='fingers'?'05t':grip.slice(8);
  const pair=key.slice(0,2),mode=key[2];
  if(!modes(pair).includes(mode))return;
  const requested=Number(search.get('seed'));
  const seed=Number.isInteger(requested)&&requested>=first&&requested<first+size*parts.length?requested:first;
  const split=parts[Math.floor((seed-first)/size)];
  return {key,pair,mode,seed,split,grip:'fingers-'+key};
}

export function fingerControls(search,t,svg){
  const cfg=current(search);
  if(!cfg)return null;
  const {pair,mode,seed,split,grip}=cfg;
  if(!document.querySelector('link[data-finger-lengths]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.dataset.fingerLengths='';link.href=new URL('./style.css?v=drops2',import.meta.url);
    document.head.append(link);
  }
  const option=(k,title,value)=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+title+'</option>';
  const select=(cl,name,opts)=>'<label class="'+cl+'"><select aria-label="'+name+'">'+opts+'</select>'+svg('down')+'</label>';
  const optgroup=(label,content)=>'<optgroup label="'+label+'">'+content+'</optgroup>';
  const hand=['H0','H1','H2','H3','H4','H5'];
  const shape=['16 mm','17.6 mm',t('17.6 mm +','17.6 mm +')];
  const tag={s:'365 B',t:t('Tuned','适配'),a:t('No fine','关细分'),g:t('Coarse','粗分组'),
    m:pair==='05'?t('Hold time','变时长'):t('Refined','再调优')};
  const choices=modes(pair);
  const programSelect=select('pf-rule',t('Motion program','动作程序'),[...choices].map(m=>option(m,tag[m],mode)).join(''));
  const head=select('pf-pair',t('Hand, diameter and grip','手型、笔径与抓握'),
    seq(6,h=>optgroup(h?hand[h]+' · '+t('Modified','改变指长'):t('H0 · Original hand','H0 · 原手型'),
    seq(3,p=>option(''+p+h,hand[h]+' · '+shape[p],pair)))))+
    (choices.length>1?programSelect:'<fieldset disabled class="pf-fixed">'+programSelect+'</fieldset>')+
    select('seed pf-seed',t('Release set and seed','开局分组和种子'),
      seq(parts.length,k=>optgroup(parts[k]+' · '+(k===0?t('Development','调优集'):k<4?t('Selection','方案筛选'):t('Held out','留出集')),
      seq(size,i=>{const n=first+k*size+i;return option(n,parts[k]+'·'+n,seed)}))));
  const jump='<button class="load-decision pf-touch" type="button" title="'+t('Run from release to first contact','从松笔运行至首次接触')+'">'+svg('step')+
    '<span>'+t('First touch','首次接触')+'</span></button>'+
    '<div class="pf-poses" hidden><div>'+seq(8,i=>'<i>'+i+'</i>')+'</div><output></output></div>';
  let rawParts,rawScroller,focused=null,program,original;
  function originals(raw,scroller,task){
    const text=document.createElement('span');
    rawParts=task.raw.split('\n').map((line,i)=>{
      if(i)text.append('\n');
      const part=document.createElement('span');
      part.textContent=line;
      part.dataset.ln=i+1;
      text.append(part);return part;
    });
    raw.firstChild.replaceWith(text);rawScroller=scroller;focused=null;
    original.href=task.source;
  }
  function mount(q,change,firstTouch){
    const url=new URL(location.href);
    url.searchParams.set('grip',grip);
    url.searchParams.set('seed',seed);
    url.searchParams.delete('phase');
    if(url.href!==location.href)history.replaceState(null,'',url);
    const selector=q('.pf-seed select'),pen=q('.pen-grip select'),rule=q('.pf-rule select');
    const shapeSelect=q('.pf-pair select');
    const touch=q('.pf-touch'),strip=q('.pf-poses'),poses=[...strip.querySelectorAll('i')];
    const label=touch.querySelector('span'),slot=strip.querySelector('output');
    const title=q('.stage-head strong');
    set(title,'Dex5-S');
    program=q('.program-size');
    set(program,'…');
    original=q('.original-link');
    const evidence=q('.phase-link');
    evidence.href='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/fingers';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    set(evidence,t('Same releases ↗','同种子对照 ↗'));
    const box=q('#run-checks');
    q('.check-toggle').addEventListener('click',async()=>{
      if(box.hidden||box.querySelector('.pf-records'))return;
      const {records}=await import('./records.js?v=drops2');
      if(!box.isConnected||box.querySelector('.pf-records'))return;
      const stage=q('.stage');
      records(box,cfg,tag,t,(...args)=>{
        stage.scrollIntoView({block:'start'});
        change(...args);
      });
    });
    const context=mode==='s'?(pair[1]==='3'?t('Hand 3 has only a 365 B baseline. Pick Hand 5 to try its fitted alternatives.',
       '手型 3 只提供 365 字节基线。切换到手型 5 可试多种适配程序。'):
       t('The same eight poses drive every hand. The + grip adjusts their angles for the thicker pen.',
       '基础程序在所有手型上复用同一套八个动作。+ 表示按粗笔调整过抓握角度。')):
       mode==='a'?t('Only the fine phase table is disabled. Switch to Tuned to restore it or Coarse to also change the hold time.',
         '只关掉细分偏移。切回「适配」可恢复，切到「粗分组」还会改变动作保持时间。'):
       mode==='g'?t('This version groups similar releases together. Try a D or E release that stayed outside policy selection.',
         '这版把相近的落笔分在同一组。试试没有参与方案筛选的 D 或 E 组。'):
       cfg.key==='05m'?t('This hand can hold a pose for a different number of ticks depending on the starting pose.',
         '这版根据起始姿势，改变每个手势保持的拍数。'):
       t('The hand reads the pen once at release. Compare the 365 B program on this same hand and drop.',
         '松笔时只读一次笔的位姿。保持手型和开局，切换到 365 字节程序对照。');
    set(q('.blurb'),context);
    rule.onchange=()=>change('fingers-'+pair+rule.value,null,seed);
    selector.onchange=()=>change(grip,null,selector.value);
    shapeSelect.onchange=()=>{
      const v=shapeSelect.value,available=modes(v);
      const next=available.includes(mode)?mode:available.includes('t')?'t':'s';
      change('fingers-'+v+next,null,seed);
    };
    pen.onchange=()=>change(pen.value);
    touch.onclick=firstTouch;
    let last;
    return ({finger:f})=>{
      if(!f)return;
      const at=f.touch!=null;
      touch.classList.toggle('chosen',at);
      set(label,at?t('Touch ','接触 ')+fmt(f.touch*.005)+' s':f.ground?t('No touch','未接触'):t('First touch','首次接触'));
      strip.hidden=f.written==null;
      if(f.written!==last){
        if(last!=null)poses[last].classList.remove('pf-active');
        last=f.written;
        if(last!=null)poses[last].classList.add('pf-active');
      }
      if(f.written!=null){
        set(slot,t('Start ','起姿 ')+f.initial+' · '+t('Now ','当前 ')+f.written);
      }
      if(rawParts&&!q('.compact').hidden){
        const next=f.line?rawParts[f.line-1]:null;
        if(next!==focused){
          focused?.classList.remove('pf-source');
          focused=next;
          if(next){
            next.classList.add('pf-source');
            const row=next.getBoundingClientRect(),box=rawScroller.getBoundingClientRect();
            if(row.top<box.top||row.bottom>box.bottom)rawScroller.scrollTop+=row.top-box.top-16;
          }
        }
        set(q('.watch output'),f.line?'Python · L'+f.line:t('Simulator','仿真器'));
      }
    };
  }
  function inspect(task,intro,annotate){
    const {guide:g}=task;
    set(program,g.bytes.toLocaleString('en-US')+' B');
    const box=document.createElement('section');
    box.className='pf-detail';
    const names=[t('Index','食指'),t('Little','小指'),t('Middle','中指'),t('Ring','无名指'),t('Thumb','拇指')];
    const title=j=>names[finger(j)]+' · '+g.names[j].split('_').at(-1)+' ['+j+']';
    box.innerHTML='<div class="pf-state"></div><div class="pf-offsets"></div>'+
      '<label>'+t('Joint','关节')+'<select aria-label="'+t('Inspect joint','查看关节')+'">'+
      seq(22,j=>option(j,title(j),0))+'</select></label>'+
      '<div class="pf-size"></div>'+
      '<div class="pf-live">'+seq(3,i=>'<div><span>'+[t('Before gain','原目标角'),t('Target','目标角'),t('Measured','实测角')][i]+'</span><b></b></div>')+'</div>'+
      '<div class="pf-sum"></div><details><summary>'+t('All 176 characters · 22 joints × 8 poses','全部 176 个字符 · 22 个关节 × 8 个姿势')+
      '</summary><code></code><p>'+t('Each row belongs to one joint. The highlighted character picks its unscaled target in the current pose. The table below uses radians.',
        '每行属于一个关节。高亮字符给出当前姿势未缩放的目标角。下表单位是弧度。')+'</p>'+
      '<table><thead><tr><th>'+t('Joint','关节')+'</th><th>'+t('Offset','间距')+'</th><th>'+t('Target','目标')+'</th><th>'+
        t('Actual','实测')+'</th></tr></thead><tbody>'+seq(22,j=>'<tr><td>'+title(j)+'</td><td>'+signed(100*(g.factors[j]-1))+'</td><td></td><td></td></tr>')+
      '</tbody></table></details>';
    intro.append(box);
    const pick=s=>box.querySelector(s);
    const select=pick('select'),state=pick('.pf-state'),sizeLine=pick('.pf-size'),math=pick('.pf-sum');
    const row=[...box.querySelectorAll('tr')].slice(1);
    const table=pick('code'),values=[...box.querySelectorAll('b')],details=pick('details');
    const parts=[...g.packed].map((c,i)=>{
      const cell=document.createElement('span');cell.textContent=c;
      table.append(cell);return cell;
    });
    const offsets=pick('.pf-offsets');
    offsets.textContent=split+' · '+seed+' · '+g.file+(mode==='a'?t(' · fine offsets off',' · 已关闭细分偏移'):'');
    let latest=null;
    function update(){
      const j=Number(select.value),f=latest,k=finger(j),p=f?.written;
      const current=g.factors[j]*g.lengths[j],field=f?.fields||{};
      set(sizeLine,t('Joint offset ','关节间距 ')+fmt(g.lengths[j],2)+' → '+fmt(current,2)+' mm ('+signed(100*(g.factors[j]-1))+')');
      set(state,t('Release group ','落笔组 ')+(mode==='s'?t('Shared','共用'):field.sub??'—')+
        ' · '+t('Start ','起姿 ')+(f?.initial??'—')+' · '+t('Pose ','当前 ')+(p??'—')+
        (field.off==null?'':' · '+t('Offset ','偏移 ')+field.off));
      const at=p==null?null:8*j+p;
      const c=at==null?'':g.packed[at],base=c?rawAngle(c):null;
      const target=c?f.targets[p][j]:null;
      set(values[0],fmt(base,4));set(values[1],fmt(target,4));set(values[2],fmt(f?.actual[j],4));
      if(c){
        const a=f.scales;
        const gains=a?[a[0][j],a[1][k],a[2],a[3][k],a[4]]:[];
        const explanation=gains.length?t('Joint × finger × pose × group finger × group scale','关节 × 手指 × 起姿 × 分组手指 × 组缩放')+'\n'+
          fmt(base,4)+' × '+gains.map(v=>String(+v.toFixed(6))).join(' × ')+' ≈ '+fmt(target,4)+' rad':'';
        set(math,'['+at+'] “'+c+'”  (('+c.charCodeAt(0)+' + 26) % 226 − 127) × 0.014 = '+fmt(base,4)+' rad\n'+explanation);
      }else set(math,t('Waiting for the first motor command.','等待第一次电机指令。'));
      if(details.open){
        for(let i=0;i<22;i++){
          const cells=row[i].cells;
          row[i].classList.toggle('pf-selected',i===j);
          set(cells[2],fmt(c?f.targets[p][i]:null));
          set(cells[3],fmt(f?.actual[i]));
          for(let x=0;x<8;x++){
            const v=parts[8*i+x];
            v.classList.toggle('pf-on',x===p);
            v.classList.toggle('pf-selected',i===j);
          }
        }
      }
    }
    select.onchange=update;details.ontoggle=update;
    update();
    return (scene,all,...args)=>{
      annotate(scene,all,...args);
      if(all&&scene.finger){latest=scene.finger;update()}
    };
  }
  return {id:'pen-fingers',grip,menu:'fingers',head,jump,mount,inspect,originals};
}
