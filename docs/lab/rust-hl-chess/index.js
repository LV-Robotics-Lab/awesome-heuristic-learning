import {layout,link,text} from '../morue/layout.js?v=mc1';
import {chessboard,notation} from '../morue/board.js?v=mc1';
import {trace,cp,score,result,side,presets,repo,rev} from './trace.js?v=rhl1';
import {inspector,readSources} from './inspector.js?v=rhl1';

const oldKeys=['chess','chessAt','chessN','chessDepth','chessSide','chessMoves','chessLine','chessV'];
const tools='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/rust-hl-chess';

export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  const q=new URL(location.href).searchParams,starts=presets(t);
  const style=new URL('./view.css?v=rhl1',import.meta.url);
  panel.innerHTML=layout(ctx,false)+`<link rel="stylesheet" href="${style}">`;
  const root=panel.querySelector('.mc'),board=root.querySelector('.mc-board');
  root.dataset.kind='rust-hl';
  root.classList.add('rh');
  root.querySelector('.mc-models').outerHTML=`
    <div class="rh-now">
      <div class="rh-balance" aria-hidden="true"><i data-mc="balance"></i></div>
      <span data-mc="pv"></span>
    </div>
    <div class="rh-pick">
      <select data-mc="candidate" aria-label="${t('Inspect a legal move','查看合法着法')}"></select>
      <button data-mc="return" type="button">${t('Return to search','回到搜索')}</button>
    </div>`;
  root.querySelector('[data-mc="study"]').remove();
  const nodes=Object.fromEntries([...panel.querySelectorAll('[data-mc]')].map(n=>[n.dataset.mc,n]));
  const el=k=>nodes[k],say=(k,s)=>text(el(k),s);
  const draw=chessboard(board,t,tap,signal);
  const fill=(key,items)=>el(key).replaceChildren(...items.map(([value,label])=>new Option(label,value)));
  const press=(key,v)=>el(key).setAttribute('aria-pressed',String(v));
  fill('engine',[['morue','Morue'],['chess-sense','ChessSense'],['rust-hl-chess','Rust HL']]);
  fill('position',starts);
  fill('depth',[1,2,3,4,5].map(n=>[n,t('Depth ','深度 ')+n]));
  el('engine').value='rust-hl-chess';
  el('position').value=starts.find(s=>s[0]===q.get('chessAt'))?.[0]||starts[0][0];
  el('depth').value=/^[1-5]$/.test(q.get('chessDepth'))?q.get('chessDepth'):'3';
  el('speed').value='1';
  say('watch',t('Watch','观摩'));
  say('weights',t('Weights','权重'));
  say('version','v5.0-HL');
  say('note',t('Rust v5.0-HL · Play locally or inspect a move. Positive scores favor White.','Rust v5.0-HL · 可本地对弈或查看候选着法。正分对白方有利。'));
  const links=panel.querySelector('.lab-links');
  links.querySelectorAll('a').forEach(a=>a.remove());
  links.insertAdjacentHTML('afterbegin',link(tools,t('Reproduction','复现说明'))+link(repo+'/tree/'+rev,t('Source','源码')));
  let mode=({white:'w',black:'b',w:'w',b:'b'})[q.get('chessSide')]||'watch';
  if(!['w','b','watch'].includes(mode))mode='watch';
  let report=null,events=[],at=0,returnTo=0,candidate=null,ticket=0,worker,ui,clock;
  let busy=true,running=false,pick='',promotion=[],moves=[],failed=false;
  const human=()=>!!report&&!report.status&&!busy&&report.turn===mode;
  const isLast=()=>at===events.length-1;
  const stop=()=>{clearTimeout(clock);running=false};
  function sync(){
    const url=new URL(location.href);
    for(const key of oldKeys) url.searchParams.delete(key);
    url.searchParams.set('chessAt',el('position').value);
    url.searchParams.set('chessDepth',el('depth').value);
    if(mode!=='watch')url.searchParams.set('chessSide',mode==='w'?'white':'black');
    if(url.href!==location.href)history.replaceState(history.state,'',url);
  }
  function controls(){
    for(const key of ['watch','w','b']){
      press(key,mode===key);
      el(key).disabled=busy;
    }
    for(const key of ['candidate','back','forward','finish','line','run','seek','return'])
      el(key).disabled=busy||!events.length;
    for(const key of ['trace','guide','src','calls','weights'])el(key).disabled=busy;
    el('undo').disabled=!moves.length||busy;
    el('reset').disabled=!worker;
    el('promotion').hidden=!promotion.length;
    el('return').hidden=!candidate;
    el('candidate').hidden=!!report?.status;
    el('loading').hidden=!busy;
    root.setAttribute('aria-busy',String(busy));
    if(!busy){
      el('back').disabled=!at;
      el('forward').disabled=isLast();
      el('finish').disabled=isLast();
      el('line').disabled=isLast()&&(!!candidate||!!report.status||human());
    }
    const next=running?t('Pause','暂停'):busy?t('Wait','计算中'):
      isLast()&&(report?.status||candidate||human())?t('Replay','重播'):t('Play','播放');
    const icon=running?'pause':'play';
    if(el('run').dataset.label!==next){
      el('run').dataset.label=next;el('run').innerHTML=svg(icon)+next;
    }
    say('state',failed?t('Unavailable','加载失败'):busy?t('Thinking','搜索中'):result(t,report)||
      (human()?t('Your move','轮到你'):candidate?t('Inspecting','查看中'):running?t('Running','运行中'):t('Paused','已暂停')));
    const name=report&&!busy?result(t,report)||side(t,report.turn)+(report.check?t(' · Check',' · 被将军'):''):'';
    say('turn',name);
  }
  function pause(){stop();controls()}
  function paint(){
    const op=events[at],r=report;
    if(!op||busy)return;
    const showMove=!candidate&&op.u&&(!human()||!pick);
    draw({fen:op.fen,flip:mode==='b',glow:pick?-1:op.glow??-1,
      show:showMove?[[op.u,op.kind==='root'?'':'lead']]:[],
      previous:candidate?.u||moves.at(-1)||'',check:!candidate&&r.check,pick,
      canMove:human()&&!candidate&&!promotion.length,legal:r.byMove});
    for(const cell of board.querySelectorAll('[data-probe]'))delete cell.dataset.probe;
    if(op.dest<64&&!pick)board.children[op.dest].dataset.probe='';
    const s=r.search,p=r.byMove[op.u],decision=op.kind==='choice',search=!!op.d;
    const active=search?op.sc:op.post.base+op.hl;
    const pretty=decision?t('Chosen move','最终着法'):op.kind==='depth'?t('Depth winner','本层最优'):
      search?t('Search','搜索'):candidate?t('After move','试走局面'):t('Position','当前局面');
    say('status',result(t,r)||pretty+(search?' · d'+op.d:''));
    say('move',human()&&pick?pick:p?notation(p.u):r.played.length?r.played.at(-1):starts[el('position').selectedIndex][1]);
    say('detail',(op.bound||'')+score(active));
    el('balance').style.width=(50+48*Math.tanh(active/350))+'%';
    el('balance').parentNode.title=score(active);
    say('pv',decision?'PV · '+s.pv.join(' '):r.played.length?t('Moves · ','着法 · ')+r.played.slice(-5).join(' '):
      search?t('Calls · ','估值 · ')+op.evals:t('White +  /  Black −','白 +  /  黑 −'));
    say('hint',r.status?(r.played.slice(-6).join(' ')||result(t,r)):candidate?
      t('Showing the board after this move. Pick another to compare.','显示试走后的局面，可切换比较。'):human()?
      (pick?t('Tap a marked square.','点击有标记的格子。'):t('Your turn. Tap a piece and a destination.','轮到你。点击棋子，再点击目标格。')):
      search?t('Arrows follow root moves. Green marks the current choice.','箭头依次标记搜索着法。绿色表示当前优选。'):
      t('Select a move to see which rules change its score.','选择着法，查看哪些规则改变分数。'));
    say('boardTitle',search?t('After · base','试走 · 古典分'):t('Classical','古典分'));
    say('piece',cp(op.post.base));
    say('valueTitle',search?t('After · rules','试走 · 规则分'):t('Rules','规则加减分'));
    say('value',cp(op.hl));
    say('nodesTitle',search?t('Search · cp','搜索 · 厘兵'):t('Static · cp','静态 · 厘兵'));
    say('nodes',(op.bound||'')+cp(active));
    el('nodes').title=search?op.nodes+t(' nodes',' 个节点'):'';
    say('where',(at+1)+' / '+events.length);
    el('seek').value=at;
    say('finish',candidate?t('Total','合计'):t('Decision','看落子'));
    root.dataset.kindStep=op.kind;
    root.dataset.line=op.line;root.dataset.ply=moves.length;
    ui.show(at);
    controls();
  }
  function jump(i){
    stop();
    if(!events.length||busy)return;
    at=Math.max(0,Math.min(events.length-1,i));
    ui.set('trace');paint();
  }
  function advance(auto){
    if(isLast()){
      if(report.status||human()||candidate){pause();return}
      moves.push(report.search.best);
      request(auto);return;
    }
    at++;
    paint();
    if(auto)schedule();
  }
  function schedule(){
    clearTimeout(clock);
    if(!running||busy||signal.aborted)return;
    const op=events[at];
    const delay=op.kind==='choice'?1150:op.kind==='depth'?530:
      op.kind==='root'?Math.max(28,Math.min(230,3600/events.length)):480;
    clock=setTimeout(()=>advance(true),delay/+el('speed').value);
  }
  function bind(next,index=0){
    candidate=next;
    el('candidate').value=candidate?.u||'';
    events=trace(t,report,candidate);
    at=Math.min(index,events.length-1);
    el('seek').max=events.length-1;
    ui.bind(events);paint();
  }
  function inspect(u){
    if(busy)return;
    stop();pick='';promotion=[];
    if(!candidate)returnTo=at;
    const next=report.byMove[u]||null;
    bind(next,next?0:returnTo);
    if(next)jump(events.length-1);
  }
  function receive(data,autoplay){
    if(data.ticket!==ticket||signal.aborted)return;
    if(data.error){error(data.error);return}
    report=data.report;
    const r=report;
    r.byMove=Object.fromEntries(r.legal.map(m=>[m.u,m]));
    r.turn=r.initial.fen.split(' ')[1];
    fill('candidate',[['',t('Inspect move…','查看候选…')],...r.legal.map(p=>[p.u,p.san+' · '+cp(p.post.base+p.post.hl)])]);
    busy=false;
    running=autoplay&&!human()&&!r.status;
    bind(null);
    if(r.status)jump(events.length-1);
    schedule();
  }
  function request(autoplay=true){
    if(!worker)return;
    failed=false;
    stop();pick='';promotion=[];candidate=null;busy=true;
    say('loading',t('Searching…','搜索中…'));
    controls();sync();
    worker.onmessage=({data})=>receive(data,autoplay);
    worker.postMessage({ticket:++ticket,preset:el('position').selectedIndex,depth:+el('depth').value,history:moves});
  }
  function error(message){
    if(signal.aborted)return;
    stop();failed=true;busy=true;controls();
    say('loading',t('Engine error · ','引擎错误 · ')+message);
    console.error('Rust HL',message);
  }
  function commit(u){
    if(!human()||!report.byMove[u])return;
    moves.push(u);request(true);
  }
  function tap(sq){
    if(!human()||candidate||promotion.length)return;
    stop();
    const options=report.legal.filter(p=>p.u.slice(0,4)===pick+sq);
    if(options.length===1)return commit(options[0].u);
    if(options.length>1)promotion=options.map(p=>p.u);
    else pick=pick!==sq&&report.legal.some(p=>p.u.startsWith(sq))?sq:'';
    paint();
  }
  for(const p of ['q','r','b','n'])el('promote'+p).onclick=()=>commit(promotion.find(u=>u[4]===p));
  el('cancel').onclick=()=>{promotion=[];pick='';paint()};
  el('engine').onchange=()=>{
    const url=new URL(location.href);
    for(const key of oldKeys)url.searchParams.delete(key);
    url.hash=el('engine').value;location.href=url.href;
  };
  for(const key of ['watch','w','b'])el(key).onclick=()=>{mode=key;request()};
  el('position').onchange=()=>{moves=[];request()};
  el('depth').onchange=()=>request();
  el('candidate').onchange=()=>inspect(el('candidate').value);
  el('return').onclick=()=>inspect('');
  el('reset').onclick=()=>{moves=[];failed=false;request(false)};
  el('undo').onclick=()=>{
    const n=mode==='watch'||report.turn!==mode?1:2;
    moves.splice(Math.max(0,moves.length-n));
    request(false);
  };
  el('run').onclick=()=>{
    if(running){pause();return}
    if(isLast()&&(report.status||candidate||human()))at=0;
    running=true;ui.set('trace');paint();schedule();
  };
  el('line').onclick=()=>{stop();ui.set('trace');advance(false)};
  el('back').onclick=()=>jump(at-1);
  el('forward').onclick=()=>jump(at+1);
  el('finish').onclick=()=>jump(events.length-1);
  el('seek').oninput=()=>jump(+el('seek').value);
  el('speed').onchange=schedule;
  el('full').onclick=()=>document.body.classList.toggle('big-lab',root.classList.toggle('mc-big'));
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(promotion.length)el('cancel').click();else if(root.classList.contains('mc-big'))el('full').click();
  },{signal});
  signal.addEventListener('abort',()=>{stop();ticket++;worker?.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();
  readSources(signal).then(source=>{
    if(signal.aborted)return;
    ui=inspector({el,t,source,pause,jump});
    worker=new Worker(new URL('./worker.js?v=rhl1',import.meta.url),{type:'module'});
    worker.onerror=e=>error(e.message);
    request();
  }).catch(e=>error(e.message));
}
