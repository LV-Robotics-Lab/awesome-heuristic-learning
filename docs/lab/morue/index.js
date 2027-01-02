// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {shortcuts,visits} from './visits.js?v=mc1';
import {layout,text} from './layout.js?v=wide6';
import {chessboard,grid,square,squareOf,notation,label} from './board.js?v=mc1';
import {inspector} from './inspector.js?v=mc1';
import {versions,number,score,morueTrace} from './trace.js?v=mc1';

const get=async name=>{
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(r.status+' · '+name);
  return r.json();
};
const bound=(n,a,b,fallback)=>Number.isInteger(+n)&&+n>=a&&+n<=b?+n:fallback;
const maxLine=400;
export function mount(ctx){
  const {panel,signal,svg,tr:t,zh,id}=ctx,sense=id==='chess-sense';
  const q=new URL(location.href).searchParams;
  panel.innerHTML=layout(ctx,sense);
  const root=panel.querySelector('.mc'),board=panel.querySelector('.mc-board');
  const nodes=Object.fromEntries([...panel.querySelectorAll('[data-mc]')].map(n=>[n.dataset.mc,n]));
  const el=k=>nodes[k],say=(k,s)=>text(el(k),s);
  const draw=chessboard(board,t,tap,signal);
  const pressed=(k,v)=>el(k).setAttribute('aria-pressed',String(!!v));
  const sideName=s=>s==='w'?t('White','白方'):t('Black','黑方');
  const resultName={fifty:t('50-move draw','五十回合和棋'),mate:t('Checkmate','将死'),stalemate:t('Stalemate','逼和'),
      insufficient:t('Insufficient material','子力不足和棋'),repeat:t('Threefold draw','三次重复和棋'),limit:t('Board limit','到达棋谱上限')};
  const policyText=[
    t('E0 uses one king table from opening to endgame.','E0 从开局到残局都用同一张王的位置表。'),
    t('H1 favors an active king as heavy pieces disappear.','H1 在子力减少时，鼓励王主动靠近中心。'),
    t('E2a adds 40 cp if a side keeps both bishops.','E2a 给保留双象的一方加 40 厘兵。'),
    t('ChessSense scores the position. Stockfish 12 searches the replies.','ChessSense 给局面打分，Stockfish 12 搜索应对。')];
  let model,setup,sample,mode=['w','b'].includes(q.get('chessSide'))?q.get('chessSide'):'watch';
  let depth=sense&&q.get('chessDepth')==='20000'?20000:bound(q.get('chessDepth'),1,4,sense?4:3),scoreOf=score;
  let line=(q.get('chessMoves')||'').split('-').slice(0,maxLine).filter(x=>/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x));
  let catalog,study,worker,read,ui,page=0,step=0,timer=0,playing=false,speed=1;
  let data=null,tape=[],pick='',promotion=[],ticket=0,busy=true;
  let startAt=q.has('chessAt')?q.get('chessAt'):null,startRow=q.get('chessLine');
  const studyKey=()=>Object.hasOwn(study,setup)?study[setup]:null;
  const sourceLine=()=>sample&&setup!=='dev'?study[setup].line[sample-1].split('-'):[];
  const active=()=>data?.runs[model],current=()=>data?.current;
  const done=()=>page===tape.length-1&&step===tape[page]?.rows.length-1;
  const human=()=>!!data&&!busy&&mode===data.side&&current().status==='play'&&line.length<maxLine;
  const flip=()=>mode==='b';
  function sync(){
    const url=new URL(location.href),p=url.searchParams;
    p.set('chess',setup);p.set('chessDepth',depth);
    if(!sense)p.set('chessV',versions[model]);else p.delete('chessV');
    const update=(k,v)=>v?p.set(k,v):p.delete(k);
    update('chessN',sample);update('chessSide',mode==='watch'?null:mode);
    update('chessMoves',line.join('-'));update('chessAt',null);update('chessLine',null);
    if(location.href!==url.href)history.replaceState(history.state,'',url);
  }
  function mark(){
    el('position').value=setup;el('engine').value=id;el('depth').value=String(depth);
    for(const k of ['watch','w','b'])pressed(k,k===mode);
    for(let i=0;i<3;i++)pressed('v'+i,i===model);
    el('undo').hidden=mode==='watch';
    el('undo').disabled=busy||!line.length;
    el('promotion').hidden=!promotion.length;
    const sub=studyKey();
    el('study').hidden=!sub||mode!=='watch'||(sense&&setup!=='dev');
    if(sub){
      say('sample',sample?sample+'/'+sub.n:t('Explore ','再看 ')+number(sub.n));
      el('jump').max=String(sub.n);el('jump').value=String(sample||1);
      el('prev').disabled=busy;el('next').disabled=busy;
      el('change').disabled=busy;
      el('change').hidden=sense;
      el('change').title=t('Jump to the next position with a different move at depth three.','前往下一处搜索三层时走法不同的局面。');
    }
  }
  function updateControls(){
    const run=el('run'),disabled=busy||!tape.length;
    const latest=done(),awaitMove=human()||(!busy&&!active());
    const caption=playing?t('Pause','暂停'):latest&&!awaitMove&&mode!=='watch'?t('Move','落子'):
      latest?t('Replay','重播'):t('Play','播放');
    if(run.textContent!==caption)run.innerHTML=svg(playing?'pause':'play')+caption;
    run.disabled=disabled||awaitMove;
    el('back').disabled=disabled||page<=0;
    el('forward').disabled=disabled||page>=tape.length-1;
    el('finish').disabled=disabled||latest||awaitMove;
    el('line').disabled=disabled||latest;
    el('seek').disabled=disabled||tape.length<2;
    say('state',busy?t('Computing','计算中'):playing?t('Running','运行中'):
      human()?t('Your move','请落子'):latest?t('Complete','完成'):t('Paused','已暂停'));
    root.dataset.play=playing?'running':human()?'user':latest?'end':'paused';
  }
  function pause(){
    clearTimeout(timer);timer=0;playing=false;updateControls();
  }
  function fail(e){
    if(signal.aborted)return;
    pause();busy=false;root.setAttribute('aria-busy','false');
    el('loading').hidden=false;
    say('loading',t('Unable to run this position. Press Reset to retry.','此局面运行失败，点重置重试。')+' '+String(e.message||e));
    el('reset').disabled=false;
    worker?.terminate();worker=null;
  }
  function ask(){
    pause();data=null;page=step=0;tape=[];busy=true;pick='';promotion=[];
    el('jumpbox').hidden=true;mark();updateControls();
    el('loading').hidden=false;say('loading',t('Searching…','正在搜索…'));
    root.setAttribute('aria-busy','true');
    if(!worker){
      worker=new Worker(new URL('./worker.js?v=mc1',import.meta.url),{type:'module'});
      worker.onmessage=({data:d})=>{
        if(d.ticket!==ticket||signal.aborted)return;
        if(d.error){fail(d.error);return}
        try{receive(d.result)}catch(e){fail(e)}
      };
      worker.onerror=fail;
    }
    if(setup==='dev'&&!sample)sample=1;
    worker.postMessage({ticket:++ticket,setup:setup==='dev'?'dev'+sample:setup,model,d:depth,mode,line:[...sourceLine(),...line]});
  }
  function receive(res){
    busy=false;data=res;root.setAttribute('aria-busy','false');el('loading').hidden=true;
    line=res.played.slice(sourceLine().length);
    if(line.length>=maxLine&&res.current.status==='play'){res.current.status='limit';res.runs=[]}
    sync();mark();view();
  }
  function view(){
    ui.set('trace');
    tape=read(data,model,t);
    for(const p of tape)p.initial=sense?active()?.root:active()?.static||data.current.static;
    el('seek').max=String(Math.max(0,tape.length-1));
    const run=active(),end=tape.length-1;
    el('seek').setAttribute('aria-valuetext','');
    const nav=visits(run,data.runs[model===0?1:model-1],tape,sense,scoreOf,t);
    shortcuts(el('shortcuts'),mode==='watch'?nav:[],jump);
    const first=startAt;startAt=null;
    const turn=current().status==='play'?(human()?t('Your move','请落子'):sideName(data.side)+t(' to move','走棋'))+(current().check?t(' · Check',' · 将军'):''):resultName[current().status];
    say('turn',turn);root.dataset.best=run?.best||'';root.dataset.turn=data.side;
    root.dataset.status=current().status;root.dataset.prefix=data.played.join('-');
    if(!run){go(end);updateControls();return}
    if(first!==null){
      const dst=first==='last'?end:bound(first,0,end,0);
      const row=startRow!==null?bound(startRow,1,tape[dst].rows.length,1)-1:dst===0?0:undefined;
      startRow=null;go(dst,row);updateControls();return;
    }
    go(0,0);resume();
  }
  function models(p,over){
    const other=model===0?1:model-1,r=active(),alt=data.runs[other];
    root.querySelector('.mc-models').hidden=sense;
    for(let k=0;k<3;k++){
      const state=data.runs[k];
      const button=el('v'+k);
      button.title=policyText[k];button.dataset.alt=String(over&&k===other&&alt?.best!==r?.best);
      text(button.querySelector('span'),mode!=='watch'?[t('Base','初版'),t('King','王表'),t('Pair','双象')][k]:
        over&&state?notation(state.best):state&&(!p.d&&p.rows.at(-1)!==p.rows[step])?'…':state?score(state.cp):'—');
    }
    let hint=policyText[model];
    if(human())hint=pick?t('Pick a marked target. Select your piece again to cancel.','点标记处走棋。再点同一枚棋子取消。'):t('Select a piece, then choose a marked square.','选己方棋子，再点标记的格子。');
    else if(current().status!=='play')hint=current().status==='mate'?sideName(data.side==='w'?'b':'w')+t(' wins.','获胜。'):resultName[current().status];
    else if(over&&sense&&p.retry){
      const [a,b]=p.retry;
      hint=a.raw===b.raw?
        t('The cutoff fell from ','接受门槛从 ')+a.alphaRaw+t(' to ',' 降至 ')+b.alphaRaw+t('. Select the two calls to see why this move survived.','。点上面两次搜索，看这手棋为什么被留下。'):
        t('The search tried this move again with a new window.','搜索换了窗口，又试了一次相同的走法。');
    }else if(over&&sense&&p.partial){
      hint=t('The last candidate did not finish. Inspect it to see where the search stopped.','最后一手候选没有算完。点上方的中断记录可以定位停止位置。');
    }else if(over&&r&&alt){
      const a=versions[other],b=versions[model];
      hint=alt.best===r.best?t('Both ','')+a+t(' and ',' 和 ')+b+t(' choose this move.',' 选择同一手。'):
        t('Orange · ','橙色 · ')+b+t('   Blue · ','   蓝色 · ')+a+'. '+(r.cp===alt.cp?t('Same initial score, different moves.','初始分相同，落子不同。'):t('The rules favor different moves.','两条规则偏好不同。'));
    }
    say('hint',hint);
    let note=sense?t('ChessSense research engine · Stockfish 12 search with a coded evaluation.','ChessSense 研究版 · Stockfish 12 搜索，程序打分。'):
      t('Morue · Each version uses the same search. Select a move to inspect its first static evaluation.','Morue · 三版共用搜索。选中一手棋，可以展开它第一次计算的静态分。');
    const sub=studyKey();
    if(mode==='watch'&&sub&&!sense){
      const pair=setup==='king'?'E0 → H1':'H1 → E2a';
      const type=setup==='dev'?t('development openings','开发集开局'):t('two-ply continuations','走两手后的棋局');
      note=t('At depth 3, ','搜索三层时，')+pair+t(' changed the move in ',' 在 ')+number(sub.changed.length)+' / '+number(sub.n)+' '+type+
        t('. This measures how often a rule changes a decision.',' 中选择了不同的走法。换招率不能推导胜率。');
    }
    say('note',note);
    return other;
  }
  function go(k,j){
    if(!data||busy)return;
    page=k;
    const p=tape[k],r=active();
    step=j??p.rows.length-1;
    const op=p.rows[step],end=!!p.end||!r,atLeaf=!!op.leaf,during=op.fen&&op.fen!==current().fen;
    const other=models(p,end),alt=data.runs[other],show=[];
    el('shortcuts').hidden=!el('shortcuts').children.length||!(end||p.d);
    if(!during&&r&&end){
      show.push([r.best,'chosen']);
      if(alt?.best&&alt.best!==r.best)show.push([alt.best,'alt']);
    }else if(!during&&p.move)show.push([p.move,'chosen']);
    const fen=op.fen||current().fen;
    draw({fen,show,pick,check:!during&&current().check,canMove:human(),legal:current().legal,
      glow:op.glow??-1,previous:op.last||(op.after?p.move:null)||(!during?data.played.at(-1)||'':''),flip:flip()});
    root.dataset.focus=op.file+'-'+op.line;
    root.dataset.stage=String(page);root.dataset.step=String(step);
    const chosen=end&&r?r.best:p.move;
    const pos=chosen?notation(chosen):human()&&pick?pick:current().status==='play'?sideName(data.side):resultName[current().status];
    say('move',pos);
    say('status',atLeaf?t('Search branch','搜索分支'):!r?t('On the board','当前棋盘'):end?t('Best move','首选着法'):p.d?
      t('Trying · depth ','试走 · 深度 ')+p.d:t('Before search','搜索前'));
    const isReturn=!!op.returned;
    const raw=scoreOf(r?.score,r?.kind);
    const cp=op.total;
    say('detail',!r&&current().status==='play'?Object.keys(current().legal).length+t(' legal moves',' 种合法走法'):
      end&&r?raw:isReturn?number(p.evals)+t(' evaluations',' 次估值'):p.d?'#'+p.count:p.rows.length-1===step?score(cp):t('Evaluating…','正在估值…'));
    const focus=op.glow>=0?label(grid(fen)[op.glow],t)+' · '+square(op.glow):'';
    say('boardTitle',focus?t('Reading','正在读取'):atLeaf?t('First leaf','首个估值点'):end&&r?t('Chosen','落子'):!r?t('Last move','上一手'):p.d?(isReturn?t('Best so far','当前首选'):t('Candidate','候选着法')):t('Last move','上一手'));
    say('piece',focus||(atLeaf?(op.last?notation(op.last):sideName(fen.split(' ')[1])):end&&r?notation(r.best):p.best&&isReturn?notation(p.best):p.move?notation(p.move):notation(data.played.at(-1))));
    say('valueTitle',atLeaf?t('Call value','调用结果'):p.d?sideName(data.side)+t(' · search',' · 搜索分'):sense?t('Root eval','局面估值'):t('White · total','白方 · 累计分'));
    const finishedDepth=!sense&&op.returned&&(op.line===207||op.line===117);
    const bound=p.bound==='lower'?'≥ ':(p.bound==='upper'||!p.bound&&!p.better&&p.move)?'≤ ':'';
    say('value',atLeaf?op.out:end&&r?raw:op.attempt?scoreOf(op.attempt.score,op.attempt.kind):finishedDepth?score(p.high):isReturn?bound+scoreOf(p.score,p.kind):p.d?'—':score(cp));
    say('nodes',number(op.atNode??(end&&r?r.nodes:atLeaf?p.leaf?.n??p.leaf?.stack?.at(-1)?.[5]??0:isReturn?p.n:k?tape[k-1].n:0)));
    el('seek').value=String(k);el('seek').setAttribute('aria-valuetext',p.title);
    say('where',k+' / '+(tape.length-1));
    ui.show(p,step,model);updateControls();
  }
  // Autoplay visits actual piece reads at the root and one real branch
  // for each depth. Every source event remains available for stepping.
  function frames(k){
    const p=tape[k],rows=p.rows,last=rows.length-1;
    if(p.end)return [last];
    if(!p.d)return rows.map((_,i)=>i);
    if(p.d===tape[k-1]?.d||!p.leaf)return [last];
    return [...new Set([rows.findIndex(r=>r.after),rows.findIndex(r=>r.leaf),
      rows.findLastIndex(r=>r.leaf),last])].filter(x=>x>=0).sort((a,b)=>a-b);
  }
  function nextMarker(k){return frames(k).find(x=>x>step)}
  function firstMarker(k){return frames(k)[0]}
  function next(){
    if(done()){
      pause();
      if(mode!=='watch'&&active()&&current().status==='play')play(active().best);
      return;
    }
    if(mode==='watch'&&nextMarker(page)>step)go(page,nextMarker(page));
    else if(page+1<tape.length)go(page+1,mode==='watch'?firstMarker(page+1):undefined);
    else go(page);
    schedule();
  }
  function schedule(){
    if(!playing)return;
    const p=tape[page];
    const delay=mode!=='watch'?(p.end?350:Math.max(6,Math.min(50,950/tape.length))):
      p.end?270:!p.d?(step===p.rows.length-1?650:Math.min(184,2300/p.rows.length)):
      p.rows[step].leaf||p.rows[step].after?350:Math.max(21,Math.min(216,5650/tape.length))*(p.better?1.6:1);
    timer=setTimeout(next,delay/speed);
  }
  function resume(){
    if(!data||busy||!active())return;
    pause();ui.set('trace');
    if(done()){
      if(mode!=='watch'){play(active().best);return}
      go(0,0);
    }
    playing=true;updateControls();schedule();
  }
  function jump(k,j){
    if(!data||busy)return;
    ui.set('trace');
    manual(k,j);
  }
  function manual(k,j){
    if(!data||busy)return;
    pause();go(Math.max(0,Math.min(tape.length-1,k)),j);
  }
  function play(u){
    if(!data||busy||!Object.hasOwn(current().legal,u)||current().status!=='play')return;
    line.push(u);ask();
  }
  function tap(sq){
    if(!human())return;
    const legal=Object.keys(current().legal);
    const options=legal.filter(m=>m.startsWith(pick+sq)&&pick);
    if(options.length===1){play(options[0]);return}
    if(options.length>1){
      promotion=options;mark();return;
    }
    pick=pick!==sq&&legal.some(m=>m.startsWith(sq))?sq:'';
    promotion=[];mark();go(page,step);
  }
  function changeSample(n,change=false){
    const group=studyKey();
    sample=n>group.n?1:n<1?group.n:n;line=[];
    if(change){depth=3;model=setup==='king'?1:2;startAt='last'}
    ask();
  }
  function init([positions,info,src,cs]){
    if(signal.aborted)return;
    catalog=positions;study=info;
    if(sense){src['board/mod.rs']=cs.boardSource;read=cs.senseTrace;scoreOf=cs.senseScore}
    else read=morueTrace;
    const menu=el('position');
    for(const [key,en,cn] of catalog)menu.add(new Option(zh?cn:en,key));
    menu.add(new Option(t('2,000 openings','2,000 个开局'),'dev'));
    setup=[...menu.options].some(o=>o.value===q.get('chess'))?q.get('chess'):sense?'dev':'king';
    sample=studyKey()?bound(q.get('chessN'),1,studyKey().n,setup==='dev'?(sense?1692:53):0):0;
    const preset=k=>sense?3:positions.find(p=>p[0]===k)?.[4]??2;
    const v=versions.indexOf(q.get('chessV'));
    model=!sense&&v>=0&&v<=2?v:preset(setup);
    ui=inspector({el,t,sense,source:src,pause,jump,fmt:scoreOf,seek:i=>manual(page,i)});
    el('speed').value='1';
    el('speed').onchange=e=>{speed=+e.target.value;if(playing){clearTimeout(timer);schedule()}};
    el('engine').onchange=e=>{const url=new URL(location.href);if(e.target.value==='rust-hl-chess'){
      for(const k of ['chess','chessSide','chessV','chessAt','chessDepth','chessN','chessMoves','chessLine'])url.searchParams.delete(k);
    }url.hash=e.target.value;location.href=url.href};
    menu.onchange=()=>{
      setup=menu.value;line=[];sample=setup==='dev'?(sense?1692:53):0;model=preset(setup);ask();
    };
    el('depth').onchange=e=>{depth=+e.target.value;ask()};
    for(const s of ['watch','w','b'])el(s).onclick=()=>{if(mode!==s){mode=s;ask()}};
    for(let v=0;v<3;v++)el('v'+v).onclick=()=>{
      if(sense||model===v)return;
      const here=data&&done();
      pause();model=v;
      if(!busy&&mode==='watch'&&data?.runs[v]){
        startAt=here?'last':null;
        sync();mark();view();
      }else ask();
    };
    for(const p of 'qrbn')el('promote'+p).onclick=()=>play(promotion.find(s=>s[4]===p));
    el('cancel').onclick=()=>{promotion=[];mark()};
    el('undo').onclick=()=>{
      if(!line.length)return;
      const now=human()||current()?.status!=='play'&&mode===data?.side;
      line.splice(Math.max(0,line.length-(now?2:1)));ask();
    };
    el('seek').oninput=e=>manual(+e.target.value);
    el('back').onclick=()=>manual(page-1);el('forward').onclick=()=>manual(page+1);
    el('finish').onclick=()=>manual(tape.length-1);
    el('next').onclick=()=>changeSample(sample+1);el('prev').onclick=()=>changeSample(sample-1);
    el('sample').onclick=()=>{pause();el('jumpbox').hidden=!el('jumpbox').hidden;if(!el('jumpbox').hidden)el('jump').select()};
    el('jumpgo').onclick=()=>changeSample(bound(el('jump').value,1,studyKey().n,sample||1));
    el('jump').onkeydown=e=>{if(e.key==='Enter')el('jumpgo').click();if(e.key==='Escape')el('jumpbox').hidden=true};
    el('change').onclick=()=>changeSample(studyKey().changed.find(i=>i>sample)||studyKey().changed[0],true);
    el('line').onclick=()=>{
      if(!tape.length||done())return;
      if(step+1<tape[page].rows.length)manual(page,step+1);else manual(page+1,0);
    };
    el('reset').onclick=()=>{line=[];startAt=0;ask()};
    el('run').onclick=()=>playing?pause():resume();
    el('full').onclick=()=>document.body.classList.toggle('big-lab',root.classList.toggle('mc-big'));
    window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
      if(promotion.length)el('cancel').click();else if(root.classList.contains('mc-big'))el('full').click();
    }},{signal});
    ask();
  }
  signal.addEventListener('abort',()=>{clearTimeout(timer);ticket++;worker?.terminate();document.body.classList.remove('big-lab')},{once:true});
  el('reset').onclick=()=>location.reload();el('run').disabled=true;el('line').disabled=true;
  Promise.all([get('positions.json'),get('study.json'),get(sense?'sense/source.json':'source.json'),
    sense?Promise.all([import('./chess-sense.js?v=mc1'),get('source.json')]).then(([cs,m])=>({...cs,boardSource:m.src['board/mod.rs']})):null]).then(init).catch(fail);
}
