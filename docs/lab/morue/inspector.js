// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {decision} from './visits.js?v=mc1';
import {makeTables} from './weights.js?v=mc1';
import {text} from './layout.js?v=mc1';
import {versions,keyOf,number} from './trace.js?v=mc1';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function highlight(s){
  return escape(s).replace(/\b(?:if|for|let|const|return|match|true|false|Some|None|while|mut|else|int|auto|static|enum|fn|struct|self|impl|pub)\b|\b\d[\d_]*\b|\b\w+(?=\()/g,x=>/^\d/.test(x)?'<u>'+x+'</u>':/^(if|for|let|const|return|match|true|false|Some|None|while|mut|else|int|auto|static|enum|fn|struct|self|impl|pub)$/.test(x)?'<em>'+x+'</em>':'<i>'+x+'</i>');
}
function reveal(node,list,offset=0){
  const t=node.offsetTop,h=node.offsetHeight;
  if(t<list.scrollTop+offset||t+h>list.scrollTop+list.clientHeight-5)list.scrollTop=Math.max(0,t-list.clientHeight*.42-offset*.4);
}
export function inspector({el,t,source,sense,seek,pause,jump,fmt}){
  const tables=makeTables({el,t,source,sense});
  let model=0,page,at=0,tab='trace',pin=null,showing='',follow=true;
  const files=Object.fromEntries(Object.entries(sense?source:source.src).map(([k,v])=>[k,v.split('\n')]));
  const names=sense?Object.keys(files):['search','base','king','eval','board/mod.rs'];
  const name=k=>sense||k==='board/mod.rs'?k:k==='search'?'search.rs':'eval.rs · '+versions[names.indexOf(k)-1];
  for(const k of names)el('file').add(new Option(name(k),k));
  function upstream(k){
    if(k==='board/mod.rs')return 'https://github.com/thibthibaut/morue/blob/e02ab9e170bdb537de63a43836293e1926ab5b24/src/board/mod.rs';
    if(sense){
      if(['eval.cpp','model.h','pairs.h','bits.h','terms.h','hook.cpp','api.h'].includes(k))return 'https://github.com/muse0123/ChessSense/blob/eecf819d4433eabb52beb4c183c8f017dcf58e60/research/'+(['hook.cpp','api.h'].includes(k)?'engine/':'evaluation/')+k;
      return 'https://github.com/official-stockfish/Stockfish/blob/c306d838697011da0a960758dde3f7ede6849060/src/'+k;
    }
    return 'https://github.com/thibthibaut/morue/blob/'+source.revisions[k==='search'?'eval':k]+'/src/'+(k==='search'?'search':'eval')+'.rs';
  }
  const rowName=r=>name(r.file)+' · L'+r.line;
  function original(){
    const row=page.rows[at],k=follow?row.file:el('file').value;
    if(showing!==k){
      el('file').value=k;
      el('source').innerHTML=files[k].map((line,i)=>'<span data-ln="'+(i+1)+'">'+highlight(line)+'</span>').join('');
      el('srcBody').scrollTop=0;el('srcBody').scrollLeft=0;
      showing=k;pin=null;
    }
    pin?.classList.remove('focus');
    pin=k===row.file?el('source').children[row.line-1]:null;
    pin?.classList.add('focus');
    if(follow&&pin)reveal(pin,el('srcBody'),55);
    el('raw').href=upstream(k)+(pin?'#L'+row.line:'');
  }
  function calls(){
    const body=el('callsBody');
    body.replaceChildren();
    const desc=document.createElement('p');
    desc.textContent=t('This candidate’s first evaluated branch is expanded. Repeated piece lookups share a frame.','展开这手棋下第一次实际估值的调用路径。同层重复查表合并显示。');
    if(!page.end&&page.d)body.append(desc);
    const path=document.createElement('div');
    path.className='mc-path';
    path.textContent=page.rows[at].call.join(' › ');
    body.append(path);
    let last='';
    page.rows.forEach((r,i)=>{
      const key=r.call.join(' › ');
      if(i!==at&&key===last)return;
      last=key;
      const b=document.createElement('button');
      b.type='button';b.setAttribute('aria-current',i===at?'true':'false');
      b.style.paddingLeft=(9+Math.min(7,r.call.length-1)*11)+'px';
      b.innerHTML=escape(r.call.at(-1))+'<span>'+escape(rowName(r))+'</span>';
      b.title=key;b.onclick=()=>{set('trace');seek(i)};
      body.append(b);
    });
  }
  function guide(){
    const s=page.rows[at];
    const parts=sense?[
      [t('What enters the program?','程序看到了什么？'),t('Twelve bitboards mark the pieces. The evaluator sees the side to move, castling rights, the en passant square and the 50-move counter.','十二张位图标明两方各六种棋子，另有轮到谁走、易位权、吃过路兵的目标格和五十步计数。')],
      [t('Where the numbers come from','分值从哪来'),t('ChessSense supplies the static evaluation. Its table combines piece placement, material, pawns and piece activity. Stockfish 12 handles the search. Both run locally without a neural evaluation at play time.','ChessSense 提供静态估值，表格汇总棋子位置、子力、兵形和活动性等因素。Stockfish 12 负责搜索，两者均在浏览器内执行，对弈时不调用神经网络估值。')],
      [t('What is being reproduced?','复现范围'),t('The research engine is separate from the 40-rule coach. Each decision starts a fresh search. Search scores use the root player’s point of view. A mate count is in moves.','这里运行研究版引擎。另有一款用 40 条规则的教练。每步重新搜索，从根局面行棋方的角度计分。将死数字的单位为回合。')]
    ]:[
      [t('One position, three rules','同一局面，三版规则'),t('Every version starts with pieces and their squares. E0 always rewards a sheltered king. H1 gradually favors central squares as material comes off. E2a keeps H1 and adds 40 centipawns for two bishops.','三版都先看棋子和位置。E0 始终鼓励王躲在后方。H1 随着子力减少逐渐鼓励王靠近中心。E2a 沿用 H1，再给双象加 40 厘兵。')],
      [t('Why can equal scores lead to different moves?','为什么同分也会走出不同的棋？'),t('A rule that changes nothing on this board can change the value of a future board. The engine tries each legal move, searches replies, and keeps the strongest return it found. All three versions share the same search code.','一条规则对当前棋盘没有影响，却可能改变未来局面的分数。引擎尝试每一手合法走法，搜索对方的应对，比较回传值。三版共用同一套搜索代码。')],
      [t('Which positions change?','哪些局面会换招？'),t('At depth three, switching to H1 changed the move in 59 of 113 continuations of the king study. Adding the bishop rule changed 128 of 469 continuations of the pair study. On 2,000 ChessSense development openings the changes were 0 and 49. These differences measure how often a move changes.','搜索三层时，王残局再走两手的 113 个局面里，H1 换招 59 次。双象例子的 469 个后续局面里，新增双象奖励使 128 个局面换招。ChessSense 的 2,000 个开发集开局里，两次改动分别换招 0 和 49 次。换招率不能推导胜率。')],
      [t('What changed during learning?','学习时改了什么？'),t('Vercueil compared evaluations with deeper Lichess scores. Agents proposed alternative rules from the errors. The author reports a drop from 140.3 to 139.2 cp in average absolute error for H1 on 11,694 positions. Our checks compare executions on different data.','Vercueil 用更深的 Lichess 估值作参考，让智能体检查误差、提出新规则。作者报告 H1 在 11,694 个局面上把平均绝对误差从 140.3 降至 139.2 厘兵。本站使用另一组局面核对执行结果。')]
    ];
    parts.push([t('Read the trace','怎么看执行轨迹'),t('The worker records real search calls, then replays them at a readable speed. The slider picks a root candidate. Click a row to inspect its input or press Step line to advance. A candidate’s first evaluated position may belong to a branch the search rejects.','后台线程记下实际搜索调用，按便于阅读的速度展示。拖动滑条选择根局面候选，点选一行查看当时的输入，也可以逐行前进。首个估值点未必在最佳线路上。')]);
    el('guideBody').innerHTML='<h3>'+escape(s.what)+' · '+escape(s.out)+'</h3><p>'+escape(s.why)+'</p>'+parts.map(([h,p])=>'<h4>'+h+'</h4><p>'+p+'</p>').join('');
    el('guideBody').scrollTop=0;
  }
  function weights(){
    const op=page.rows[at],fen=op.fen||page.fen;
    tables.show(fen,model,op,op.probe||(page.leaf?.fen===fen?page.leaf:page.initial));
  }
  function set(k){
    if(k!=='trace')pause();
    if(tab==='weights')tables.leave();
    tab=k;
    for(const name of ['trace','guide','src','calls','weights']){
      el(name).setAttribute('aria-pressed',String(name===tab));
      el(name+'Body').hidden=name!==tab;
    }
    if(!page)return;
    if(k==='guide')guide();
    if(k==='src')original();
    if(k==='calls')calls();
    if(k==='weights')weights();
    if(k==='trace')reveal(el('traceBody').children[at],el('traceBody'));
  }
  for(const key of ['trace','guide','src','calls','weights'])el(key).onclick=()=>set(tab===key&&['calls','weights'].includes(key)?'trace':key);
  el('file').onchange=()=>{follow=false;original()};
  el('reveal').onclick=()=>{follow=true;original()};
  const rows=el('traceBody');
  rows.onclick=e=>{const b=e.target.closest('[data-row]');if(b)seek(Number(b.dataset.row))};
  function show(next,i,v){
    if(page!==next||model!==v){
      page=next;model=v;
      rows.innerHTML=page.rows.map((r,j)=>{
        const src=files[r.file][r.line-1].trim();
        return `<button type="button" class="mc-row" data-row="${j}" title="${escape(rowName(r))}"><span>${r.line}</span>
          <div>${escape(r.what)}<b>${escape(r.out)}</b></div><code>${highlight(src)}</code></button>`;
      }).join('');
      if(page.end)decision(rows,page,t,jump,fmt);
      rows.scrollTop=0;
      text(el('version'),versions[v]);
    }else rows.children[at]?.removeAttribute('aria-current');
    at=i;
    const row=page.rows[at],active=rows.children[at];
    active.setAttribute('aria-current','true');
    text(el('trail'),row.call.length>3?[row.call[0],'…',...row.call.slice(-2)].join(' › '):row.call.join(' › '));
    el('trail').title=row.call.join(' › ');
    text(el('scope'),page.d?'D'+page.d+(page.count?' · #'+page.count:''):t('Static','静态估值'));
    text(el('site'),rowName(row));text(el('result'),row.out);
    text(el('why'),row.why);
    if(tab==='trace')reveal(active,rows);
    else if(tab==='src')original();else if(tab==='guide')guide();else if(tab==='weights')weights();else calls();
  }
  set('trace');
  return {show,set};
}
