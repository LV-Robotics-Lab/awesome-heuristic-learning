import {phase} from './notes.js';
import {verdict} from '../notes.js?v=push1';

// Keep IDs as strings from URL to worker. Some differ beyond 53 bits.
const example='20007',counter='207118928615574724';
const focus=[example,counter,'20013','20004','20028','229256558673981022','349552428945442379',
  '614098493425898056','489991438566666858','651061212410394331','73346110176081129'];
export function richOptions(params){
  const requested=params.get('task');
  const task=['cube','jepa','disturb','marker','pods'].includes(requested)?requested:'disturb';
  const push=params.get('push')??(!requested?'2':'');
  const force=task==='disturb'&&/^2r?$/.test(push)?2:0,flip=!!force&&push==='2r';
  const seed=params.get('layout');
  return {richard:true,task,revision:params.get('revision'),force,flip,offset:null,
    shifted:!force&&params.get('shift')==='5',seed:seed??(force?(flip?counter:example):null)};
}
export function richControls({options,t,q,view,el,button,change,select,send}){
  if(!document.querySelector('link[data-richard]')){
    const link=el('link');link.rel='stylesheet';link.dataset.richard='1';
    link.href=new URL('style.css',import.meta.url);document.head.append(link);
  }
  const {task,revision,shifted,force,flip}=options;
  const released=revision==='richard',push=task==='disturb';
  let ids,seed=options.seed,title;
  const sizes={richard:'4,897 B','richard-base':'5,081 B'};
  const names={richard:'Richardafcs', 'richard-base':'Copula Lab'};
  q('.program-size').textContent=sizes[revision];
  q('.bench').classList.add('piper-pair');
  const tests={stock:t('Standard','常规'),shift5:t('Shift 5 mm','移 5 毫米')};
  if(push)Object.assign(tests,{'2':t('2× push','2 倍力'),'2r':t('2× flip Y','2 倍反 Y')});
  const mode=force?(flip?'2r':'2'):shifted?'shift5':'stock';
  const field=select(t('Perturbation','试验条件'),'force',{},mode,choice=>{
    const double=choice==='2'||choice==='2r';
    change({push:double?choice:null,shift:choice==='shift5'?5:null,offset:null,layout:double===!!force?seed:null});
  });
  for(const [key,name] of Object.entries(tests))field.add(new Option(name,key));
  field.value=mode;
  const layout=select(t('Start','起点'),'layout',{},seed,layout=>change({layout}));
  layout.disabled=true;
  layout.add(new Option(t('Start','起点'),''));
  const label=s=>{
    const i=ids.indexOf(s);
    return i>=1000?t('Dev ','开发 ')+s:t('Test ','测试 ')+(i+1);
  };
  function add(title,group){
    if(!group.length)return;
    const items=el('optgroup');items.label=title;
    for(const s of group){
      const row=new Option(label(s),s);
      row.title=t('Seed ','种子 ')+s;items.append(row);
    }
    layout.append(items);
  }
  const variants=select(t('Controller','控制器'),'revision',{
    richard:'Richardafcs · 4,897 B','richard-base':'Copula Lab · 5,081 B',
    classic:t('Original test sets','返回原测试集')
  },revision,revision=>change(revision==='classic'?{revision:null,push:null,layout:null,shift:null,offset:null}:{revision,layout:seed}));
  variants.classList.add('rich-policy');variants.remove();

  const hint=force?t('Both directions use the same start. Only the Y force changes sign. ',
    '两个方向共用同一开局，只改变推力 Y 分量的符号。'):t('Standard and 5 mm share the same starting draw. ',
    '常规和 5 毫米位移使用相同的初始抽样。');
  q('.blurb').textContent=hint;
  function starts(cell){
    seed=cell.seed;ids=cell.richLayouts;
    layout.replaceChildren();
    if(force)add(t('Case studies','对照案例'),focus);
    add(t('Held out','独立测试'),ids.slice(0,1000).filter(s=>!force||!focus.includes(s)));
    if(force)add(t('Development','开发集'),ids.slice(1000).filter(s=>!focus.includes(s)));
    layout.value=seed;layout.disabled=false;layout.title=t('Seed ','种子 ')+seed;
    title=tests[mode]+' · '+label(seed);
    const fallback=options.seed&&options.seed!==seed?t('Unknown seed. Showing ','种子不在清单中，已切换为 '):'';
    q('.blurb').textContent=fallback+title+' · '+hint+
      t('Switch policies or compare both. Each sees only joint state and object poses during motion.',
        '切换控制器或运行同局对照。运动中，程序只读取关节状态和物体位姿。');
  }
  const bar=el('div','table-actions'),info=el('span','table-status');
  function lock(on){for(const control of [finish,jump,compare])control.disabled=on}
  const finish=button('piper-finish',t('Finish','跑完'),()=>{lock(true);send('finish')});
  finish.title=t('Run to end','运行到结束');finish.setAttribute('aria-label',finish.title);
  const jump=button('piper-impulse',t('To push','跳至施力'),()=>{lock(true);send('checkpoint')});
  const sheet=el('section','table-sheet'),body=el('div');
  const close=button('sheet-close',t('Back','返回'),hide);
  sheet.hidden=true;sheet.append(close,body);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  let full=false,running=false;
  function hide(){
    if(sheet.hidden)return;
    sheet.hidden=true;compare.focus({preventScroll:true});
  }
  const compare=button('table-compare',t('Compare','对比'),()=>{
    sheet.hidden=false;sheet.scrollTop=0;close.focus({preventScroll:true});
    body.textContent=t('Running both Python policies from this start…','正在从同一开局分别运行两个 Python 程序…');
    if(!running){running=true;send('compare')}
  });
  const wide=button('piper-overview',t('Wide','全景'),()=>{
    full=!full;wide.textContent=full?t('Detail','近景'):t('Wide','全景');
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:full?'overview':'detail'}));
  });
  bar.append(finish);if(push)bar.append(jump);
  bar.append(compare,wide);

  function comparison(rows){
    running=false;
    body.replaceChildren(el('h3','',t('Two policies, same start','同一起点，两套程序')),
      el('div','piper-seed',title+(ids.indexOf(seed)>=1000?'':' · '+seed)));
    const table=el('table'),head=table.createTHead().insertRow();
    for(const text of [t('Policy','程序'),push?t('Travel','推移'):t('Error','偏差'),t('Time','用时'),t('Result','判定')])
      head.append(el('th','',text));
    const tb=table.createTBody();
    for(const r of rows){
      const tr=tb.insertRow();
      const run=button('',sizes[r.revision]+' ↗',()=>change({layout:seed,revision:r.revision}));
      run.title=names[r.revision];tr.insertCell().append(run);
      const v=push?r.push_mm:r.max_error_mm;
      tr.insertCell().textContent=v==null?'—':v.toFixed(push?2:3)+' mm';
      tr.insertCell().textContent=r.seconds.toFixed(3)+' s';
      const end=tr.insertCell();end.className=r.passed?'pass':'miss';end.textContent=verdict(r,t);
    }
    body.append(table);
    for(const r of rows)if(r.moves.length)
      body.append(el('p','',names[r.revision]+' · '+r.moves.map(k=>phase(k,t)).join(' → ')));
    body.append(el('p','',(push?t('Travel is measured 360 ms after the push starts. ','推移量在施力开始 360 毫秒后测得。'):'')+
      t('Each row runs a new simulation. Choose its byte count to run it on stage.',
        '每行都独立重跑仿真。点字节数可切换到对应程序。')));
    if(push){
      const jumps=el('div','piper-actions rich-examples');
      jumps.append(button('',t('Dev 20007 · 2×','开发 20007 · 2 倍'),()=>change({layout:example,push:2,shift:null})),
        button('',t('Y reversal · counterexample','反转 Y · 反例'),()=>change({layout:counter,push:'2r',shift:null})));
      body.append(jumps);
    }
  }
  let raw,scroller,source,lastLine;
  function originals(node,scroll,task){
    raw=node;scroller=scroll;lastLine=null;
    if(!task.raw)return;
    const container=el('span','rich-lines');
    const rows=task.raw.split('\n');if(!rows.at(-1))rows.pop();
    source=rows.map((code,i)=>{
      const row=el('span','rich-line',code+'\n');row.dataset.line=i+1;container.append(row);return row;
    });
    raw.firstChild.replaceWith(container);
  }
  function mark(n){
    if(!source||lastLine===n)return;
    source[lastLine-1]?.classList.remove('rich-current');
    const row=source[n-1];lastLine=n;
    if(!row)return;
    row.classList.add('rich-current');
    if(!raw.hidden&&raw.offsetWidth){
      const r=row.getBoundingClientRect(),v=scroller.getBoundingClientRect();
      if(r.top<v.top||r.bottom>v.bottom)scroller.scrollTop+=r.top-v.top-.4*scroller.clientHeight;
    }
  }
  function paint(s){
    if(s.copula)starts(s.copula);
    if(s.checkpoint||s.finished||s.reset)lock(false);
    if(s.reset)hide();
    mark(s.richardLine);
    finish.hidden=!!s.done;
    if(push){
      const after=s.pushStep!=null;
      jump.hidden=s.done||after&&(!released||s.queuedRecovery);
      jump.textContent=after?t('Rescue / end','补救或终点'):t('To push','跳至施力');
      jump.title=after?t('Stop when an extra move is queued, or finish if none','停在首次补救动作入队时，若没有则跑完'):jump.textContent;
    }
    const item=(push||task==='jepa')&&s.item>=0&&s.phase!=='done'?'JEPA'[s.item]+' · ':'';
    info.textContent=s.score?verdict(s.score,t)+' · '+s.score.seconds.toFixed(3)+' s':
      s.push?t('Push ','推 ')+s.push:item+phase(s.phase,t);
    info.classList.toggle('miss',s.score?.passed===false);
    info.classList.toggle('piper-moving',!s.score&&!s.push);
  }
  return {mount(){view.append(bar,info,variants,sheet)},paint,comparison,hide,originals,liveSource:true};
}
