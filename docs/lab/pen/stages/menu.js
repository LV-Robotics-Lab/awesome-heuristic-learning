import {plan,batches,startIndex,readings} from './options.js?v=paired';

const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const write=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const mm=x=>x==null?'—':x.toFixed(3);
const ref='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/stages';

export function stageControls(search,t,svg){
  const grip=search.get('grip'),cfg=plan(grip);
  if(!cfg)return null;
  const {menu,wait,look,id,wide,spread,variant,key}=cfg;
  if(!document.querySelector('link[data-opening]')){
    const sheet=document.createElement('link');
    sheet.rel='stylesheet';sheet.dataset.opening='';sheet.href=new URL('./opening.css',import.meta.url);
    document.head.append(sheet);
  }
  const requested=Number(search.get('seed'));
  const seed=startIndex(cfg,requested)>=0?requested:cfg.sample;
  const group=(name,rows)=>'<optgroup label="'+name+'">'+rows+'</optgroup>';
  const option=i=>'<option'+(i===seed?' selected':'')+'>'+i+'</option>';
  const examples=look?[1845240,1845257,1845627,845239,845241]:spread?[2010001,2010023,2010044]:wide?[845241,845230,845346,2000005,2000160]:
    wait?[845241,845239,845230,845231,88000000]:[845239,845241,2000012,2000160];
  const labels={paired:t('Same 1,024 drops · 16 mm','配对 1,024 次 · 16 毫米'),public:t('Public','公开开局'),new:t('Josephi · New','Josephi · 新开局'),
    validation:t('Gallery validation','本站独立开局'),wider:t('1.5× spread','1.5 倍散布')};
  const variants=[['-base','365 B','Jiayi Weng · 365b.py']];
  if(wide)variants.push(['-thick',t('Thick','粗笔版'),'Jiayi Weng · 365b-thick.py']);
  if(wait)variants.push(['-skip',t('No wait','去等待'),t('355 B · remove the opening hold only','355 B · 只去除起手等待')]);
  variants.push(['',wait?'355 B':'995 B',wait?'Gerald · play.py':'Josephi · spin.py']);
  const compare=look?
    '<label class="seed opening-picker"><select aria-label="'+t('Input to play','策略输入')+'">'+
      Object.entries(readings).map(([tag,[en,cn]])=>'<option value="'+tag+'"'+(grip===tag?' selected':'')+'>'+t(en,cn)+'</option>').join('')+
    '</select>'+svg('down')+'</label>':
    '<div class="start-method opening-picker" role="group" aria-label="'+
    t('Compare programs on this drop','用当前开局对照不同程序')+'">'+variants.map(([suffix,short,title])=>
      '<button type="button" data-test-grip="'+menu+suffix+'" aria-pressed="'+(grip===menu+suffix)+'" title="'+title+'">'+short+'</button>').join('')+'</div>';
  const head='<label class="seed opening-seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+t('Paired release','配对释放')+'">'+
    group(t('Examples','示例'),examples.map(option).join(''))+cfg.ranges.map(name=>{
      const [start,n]=batches[name];
      return group(labels[name],many(n,i=>examples.includes(start+i)?'':option(start+i)));
    }).join('')+'</select>'+svg('down')+'</label>'+compare;
  const stages={hold:t('Hold','等待'),catch:t('Catch','接笔'),adjust:t('Adjust','调整'),spin:t('Spin','旋转')};
  const jump='<button class="load-decision opening-jump" type="button" title="'+t('Run from release through the first loop command','从松笔运行到循环的第一拍')+'">'+
    svg('step')+'<span>'+t('First spin tick','转到第一拍')+'</span></button>'+
    '<div class="opening-strip" hidden><b></b><div>'+many(8,i=>'<i>'+i+'</i>')+'</div><span></span></div>';

  let rawParts,active=[],rawText,prior='';
  function originals(raw,_scroller,task){
    rawText=document.createElement('span');
    rawText.className='opening-raw';
    const source=task.raw;
    const codes=task.guide.codes;
    const chars=String.fromCodePoint(...codes),at=source.indexOf(chars);
    if(at<0)throw Error('Packed literal missing in pen submission');
    rawText.append(source.slice(0,at));
    rawParts=Array.from(chars,(c,i)=>{
      const part=document.createElement('span');
      part.textContent=c;
      if(c.charCodeAt(0)<32){
        part.dataset.escape='\\x'+c.charCodeAt(0).toString(16).padStart(2,'0');
        part.className='opening-control';
      }
      part.title='packed['+i+'] = '+codes[i];
      rawText.append(part);
      return part;
    });
    rawText.append(source.slice(at+chars.length));
    raw.firstChild.replaceWith(rawText);
    active=[];prior='';
  }

  function mount(q,change,jumpToLoop){
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seed));
    for(const k of ['phase','jointDrag'])url.searchParams.delete(k);
    if(url.href!==location.href)history.replaceState(null,'',url);
    const select=q('.opening-seed select'),picker=q('.pen-grip select');
    const bar=q('.opening-strip'),title=bar.querySelector('b'),elapsed=bar.querySelector('span');
    const cells=[...bar.querySelectorAll('i')];
    const button=q('.opening-jump');
    write(q('.stage-head strong'),key==='spin'?'Josephi':key==='hold'?'Gerald':'Jiayi Weng');
    const size=q('.program-size');
    write(size,variant==='skip'?t('355 B · test','355 B · 实验'):cfg.size+' B');
    const article=q('.phase-link');
    article.href=look?ref.replace('/stages','/factors'):ref;
    article.target='_blank';article.rel='noopener noreferrer';
    write(article,t('Paired trials ↗','逐局对照 ↗'));
    const caption=look?
      t('Keep the same drop. Change the reading that sets the start tick. Direction only uses the nominal height. Both fixed starts at tick 33.',
        '同一开局只换传给程序的读数。只读方向时高度取标称值。两项固定时从第 33 拍开始。'):wait?
      (variant==='skip'?t('The same 355-byte program runs. The evaluator discards its opening hold. Compare the same seed with 355 B.',
      '运行同一份 355 字节程序，评测器只去掉起手等待。切回 355 B 查看同一开局。'):
      t('Gerald’s hand pauses for 620 ms at vulnerable headings. Compare No wait to isolate the pause and 365 B to try the earlier grip.',
      'Gerald 的程序在易掉笔的朝向先等 620 毫秒。切换「去等待」只移除这段等待，365 B 则是原始手势。')):
      (spread?t('The release spreads 1.5× farther sideways and in pitch. ','横向偏移和俯仰范围扩大到 1.5 倍。'):wide?
      t('The pen is 10% thicker. Thick uses Weng’s adjusted table. ','笔径增加 10%。「粗笔版」使用翁家翌调整后的动作表。'):'')+
      t('The 995-byte program catches for 0.48 s and adjusts for 0.48 s before spinning. Switch programs to repeat this drop.',
        '995 字节版用 0.48 秒接笔，再花 0.48 秒调整才开始旋转。切换程序可重试同一开局。');
    write(q('.blurb'),caption);
    if(look)q('.opening-picker select').onchange=event=>change(event.target.value,null,select.value);
    else for(const [suffix] of variants){
      const id=menu+suffix;
      q('[data-test-grip="'+id+'"]').onclick=()=>{if(id!==grip)change(id,null,select.value)};
    }
    select.onchange=()=>change(grip,null,select.value);
    picker.value=menu;
    picker.onchange=()=>{
      const next=plan(picker.value),carry=next&&startIndex(next,Number(select.value))>=0;
      change(picker.value+(carry&&!next.look&&!look&&key==='base'?'-base':''),null,carry?select.value:null);
    };
    button.onclick=jumpToLoop;
    return ({opening:r})=>{
      if(!r)return;
      const g=r.goal;
      bar.hidden=!g;
      button.classList.toggle('chosen',g?.stage==='spin');
      if(g){
        write(title,look?t('Tick ','起拍 ')+r.tick:stages[g.stage]);
        const count=g.stage==='spin'?r.loop:g.stage==='hold'?31:24;
        write(elapsed,(1+g.i%count)+' / '+count);
        cells.forEach((x,i)=>x.classList.toggle('lit',i===g.column));
      }
      if(!rawParts)return;
      const marked=g?g.stage+g.column:'';
      if(prior!==marked){
        for(const part of active)part.classList.remove('active-param','active-shift');
        active=[];
        if(g){
          for(let j=0;j<22;j++){
            const base=(key==='spin'?32:8)*j+g.column;
            function mark(p,cls){
              const part=rawParts[p];part.classList.add(cls);active.push(part);
            }
            if(key==='spin'&&g.stage!=='spin'){
              mark(32*j+g.reads.first,'active-param');
              mark(32*j+g.reads.shared,'active-shift');
            }else mark(base,'active-param');
          }
        }
        prior=marked;
      }
    };
  }
  function inspect(task,intro,annotate){
    const codes=task.guide.codes,table=document.createElement('div');
    table.className='opening-angles';
    const joint=t('Joint','关节'),goal=t('Target','目标'),actual=t('Measured','实测');
    table.innerHTML='<div class="opening-eye"></div><label>'+joint+
      ' <select>'+many(22,j=>'<option>'+j+'</option>')+'</select><output></output></label>'+
      '<div class="opening-cells">'+many(8,i=>'<span><i>'+i+'</i><b></b></span>')+'</div>'+
      '<div class="opening-equation"></div><details><summary>'+t('All 22 joints · radians','全部 22 个关节 · 弧度')+
      '</summary><table><thead><tr><th>'+joint+'</th><th>'+goal+'</th><th>'+actual+'</th></tr></thead><tbody>'+
      many(22,i=>'<tr><td>'+i+'</td><td></td><td></td></tr>')+'</tbody></table></details>';
    const select=table.querySelector('select'),out=table.querySelector('output');
    const equation=table.querySelector('.opening-equation'),eye=table.querySelector('.opening-eye');
    const cells=[...table.querySelectorAll('.opening-cells span')],rows=[...table.querySelectorAll('tbody tr')];
    intro.append(table);
    let frame;
    const refresh=()=>{
      const r=frame?.opening,g=r?.goal,j=Number(select.value);
      const stride=key==='spin'?32:8;
      const delta=g?.reads?g.reads.first-g.column:0;
      const base=stride*j+delta;
      write(eye,(look&&r?.measured?t('Camera','相机')+'  '+r.measured.map(mm).join(' ')+'\n':'')+
        (look?t('Policy','程序')+'  ':'e = ')+(r?.eye?r.eye.map(mm).join(' '):'—')+
        (r?.tick!=null?'\n'+t('Start tick ','起始拍 ')+r.tick+' / 48':'')+
        (r?.weak!=null?'\ns = '+String(r.weak):r?.bucket!=null?'\nz = '+r.bucket:''));
      write(out,goal+' '+mm(g?.row[j])+'  '+actual+' '+mm(r?.actual[j]));
      for(let p=0;p<8;p++){
        const cell=cells[p],index=base+p;
        cell.classList.toggle('lit',g?.column===p);
        cell.title='packed['+index+']';
        write(cell.lastChild,String(codes[index]));
      }
      if(g){
        const i=base+g.column,v=codes[i];
        const shared=g.reads?stride*j+g.reads.shared:null;
        const extra=g.reads?'\n'+mm(v/40%4-2.225)+' + ('+mm(g.reads.scale)+') × '+mm(codes[shared]/40%4-2.225)+' [packed['+shared+']]':'';
        const expr=key==='spin'?v+' / 40 % 4 − 2.225 = '+mm(v/40%4-2.225):key==='hold'?v+' / 36 − 2': '(('+v+' + 26) % 226 − 127) × 0.014';
        write(equation,stages[g.stage]+' · packed['+i+']\n'+expr+extra+'  →  '+mm(g.row[j])+' rad');
      }else write(equation,t('Waiting for the first target.','等待第一组目标角。'));
      if(table.querySelector('details').open)rows.forEach((row,l)=>{
        write(row.cells[1],mm(g?.row[l]));write(row.cells[2],mm(r?.actual[l]));
      });
    };
    select.onchange=refresh;
    table.querySelector('details').ontoggle=refresh;
    return (state,all,selected)=>{
      annotate(state,all,selected);
      frame=state;
      if(all)refresh();
    };
  }
  return {grip,menu,id,traceId:look?'pen-camera':id,head,jump,mount,inspect,originals};
}
