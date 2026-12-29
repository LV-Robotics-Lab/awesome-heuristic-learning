import {revision,slug,github,policyURL,policySize,pass,vertex,seed,sha256} from './engine.js';
import {goBoard} from './board.js';

const sourcePath='6.3/selected/solution.h';
const sourceHash='aa9800673b0643fc1445d5a0c08f0c16034bdacd94a379f6cbc08d6b27244aa6';
const upstream=github+sourcePath;
const recordURL='https://github.com/'+slug+'/blob/'+revision+'/results/go.csv';
const slot='lv-go63-'+revision;
const colourChar=i=>i===1?'B':'W';
const sgfPoint=i=>i===pass?'':String.fromCharCode(97+i%19,97+Math.floor(i/19));
const actor=(side,human)=>side===human?'Human':'6.3 Astra';
function getSave(){
  try{
    const s=JSON.parse(sessionStorage.getItem(slot));
    if(s&&[1,2].includes(s.human)&&Array.isArray(s.moves)&&s.moves.length<=1536&&s.moves.every(i=>Number.isInteger(i)&&i>=0&&i<=pass))return s;
  }catch{/* Storage may be disabled. */}
  return {human:1,moves:[]};
}
function result(s,human,resigned){
  if(resigned)return colourChar(3-human)+'+R';
  const score=s.area-s.komi;
  return s.finished?((score>0?'B':'W')+'+'+Math.abs(score)):'';
}
function exportSGF(state,human,resigned){
  const re=result(state,human,resigned);
  const header=`(;GM[1]FF[4]CA[UTF-8]AP[Heuristic Learning:1]SZ[19]KM[7.5]RU[Chinese]PB[${actor(1,human)}]PW[${actor(2,human)}]${re?'RE['+re+']':''}`;
  const data=header+state.moves.map((p,n)=>';'+(n%2?'W':'B')+'['+sgfPoint(p)+']').join('')+')\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'application/x-go-sgf'}));
  a.download='go-6.3-'+state.ply+'.sgf';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
async function readSource(signal){
  const areas=['https://raw.githubusercontent.com/'+slug+'/'+revision+'/go/'+sourcePath];
  if(['127.0.0.1','localhost','[::1]'].includes(location.hostname))areas.unshift(new URL('../../media/sources/go63-solution.h.txt',import.meta.url));
  for(const url of areas){
    try{
      const response=await fetch(url,{signal,credentials:'omit'});
      if(!response.ok)continue;
      const bytes=await response.arrayBuffer();
      if(await sha256(bytes)===sourceHash)return new TextDecoder().decode(bytes);
    }catch{if(signal.aborted)return}
  }
}
export function mount({panel,tr:t,signal,svg}){
  const $=s=>panel.querySelector(s);
  const el=id=>$('[data-match="'+id+'"]');
  const controls=(name,title,css='')=>`<button class="${css}" data-match="${name}">${title}</button>`;
  const stone=i=>`<i class="g-stone g-${i}" aria-hidden="true"></i>`;
  const colour=s=>s===1?t('Black','黑棋'):t('White','白棋');
  const point=i=>i===pass?t('Pass','停一手'):vertex(i);
  const sides=[1,2];
  const sections=[
    [1132,t('Load the fitted tables and evaluation forest','载入学到的参数表和评估树')],
    [1322,t('Score nearby patterns and tactical moves','计算局部棋形和战术分数')],
    [1439,t('Normalize candidate weights','将候选点权重归一化')],
    [1640,t('Search the board','搜索当前局面')],
    [1846,t('Read the final counts and handle passes','读取最终计数和停着条件')]
  ];
  panel.innerHTML=`<div class="go-match">
    <div class="g-main">
      <div class="g-top"><strong>19×19 Go</strong><span class="g-ply" data-match="ply"></span>
        <div class="g-switch" aria-label="${t('Play as','选择颜色')}" role="group">
          ${sides.map(i=>controls('side'+i,stone(i)+colour(i))).join('')}
        </div>
      </div>
      <div class="g-board">
        <canvas tabindex="0" data-match="board"></canvas>
        <div class="g-load">
          <strong data-match="status"></strong>
          <progress data-match="progress" max="${policySize}" value="0"></progress>
          <span data-match="size"></span>
          <div class="g-retry" hidden>
            ${controls('retry',t('Retry','重试'))}
            <label>${t('Choose policy.bin','选择 policy.bin')}<input type="file" accept=".bin" data-match="file"></label>
            <a href="${policyURL}" rel="noopener" target="_blank">${t('Download original','原始参数文件')} ↗</a>
          </div>
        </div>
      </div>
      <div class="g-report">
        <span data-match="message" role="status"></span>
        <span data-match="captures"></span>
      </div>
    </div>
    <div class="g-side">
      <div class="g-top">${svg('code')}<strong>6.3 Astra</strong>
        <div class="g-switch" role="group" aria-label="${t('Decision view','决策视图')}">
          ${controls('live',t('Search','搜索'))}${controls('explain',t('Explain','讲解'))}${controls('source',t('Original','原始代码'))}
        </div>
      </div>
      <div class="g-scroll">
        <div class="g-section" data-match="search">
          <div class="g-vs">${sides.map(i=>`<div>${stone(i)}<strong data-match="who${i}"></strong><span data-match="where${i}"></span></div>`).join('')}</div>
          <div data-match="summary"></div>
          <div data-match="candidates"></div>
          <div data-match="process" class="g-process"></div>
        </div>
        <div class="g-section g-copy" data-match="explanation" hidden>
          <h3>${t('What goes into a move?','程序如何选择下一手？')}</h3>
          <p>${t('The program gets the stones, side to play and move history. It checks captures, suicide and positional superko. It can also pass.','程序读取棋盘、轮到哪一方以及历史局面。它检查提子、自杀和全局同形禁着，也允许停一手。')}</p>
          <p>${t('Local shapes and tactical tests give a prior weight to each candidate. The player explores continuations with Monte Carlo tree search and evaluates positions with learned tables and a forest of decision trees.','程序根据局部棋形和战术规则给候选点分配先验权重，再用蒙特卡洛树搜索推演后续，并用学到的参数表和决策树集合评估局面。')}</p>
          <p>${t('The highest returned count wins. Counts usually reflect visits. Reused branches can carry earlier visits, and endgame rules can override a count. Neither column measures win probability. The limit is 3,072 new simulations per move.','程序选择最终计数最高的点。计数通常是访问次数，复用的分支可能带有此前的访问，收官规则也能调整计数。两列数值都不能当作胜率。每手最多新做 3,072 次模拟。')}</p>
          <h3>${t('How to play','对弈规则')}</h3>
          <p>${t('Click a point or use the arrow keys and Enter. On touch screens, tap again to confirm. Black starts. White receives 7.5 points. Capture dead groups before passing. Two consecutive passes end the game. The engine counts stones and enclosed empty points on the board as it stands.','点击交叉点落子，或用方向键选择后回车。触屏点两次确认。黑先行，白贴 7.5 目。停一手之前请先提净死子。双方连续停着后按盘面上的棋子和围住的空点计分。')}</p>
          <p>${t('Undo removes your last turn and the reply. Returning to the tab restores the stones and history in this session. Both operations restart the search tree with seed ','悔棋会退回到你上一手之前。同一会话重新打开会恢复棋局。两种操作都会用以下种子重建搜索树 ')}${seed}.</p>
          <h3>${t('Where 75% comes from','75% 是怎么来的？')}</h3>
          <p>${t('Jiayi Weng’s selected player won 384 of 512 held-out games against Pachi 500, 279 against GNU Go 10 and 64 against KataGo S65M. Here you face that player locally with the released 36.5 MB model.','在 Jiayi Weng 留出的测试中，终版对三种对手各下 512 局，对 Pachi 500 胜 384 局，对 GNU Go 10 胜 279 局，对 KataGo S65M 胜 64 局。这里你对战的是同一版棋手，在本地读取公开的 36.5 MB 参数。')}</p>
          <p>${t('Given only Pachi’s replies, the color and the seed, Chrome reproduced all 105,412 decisions across those 512 games.','只提供对手的落子、执子颜色和随机种子，Chrome 中的终版程序在这 512 局里重算的 105,412 手与原记录全部一致。')} <a href="https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/go/verification.csv" target="_blank" rel="noopener">${t('Game by game','逐局核对')} ↗</a></p>
          <a target="_blank" rel="noopener" href="${recordURL}">${t('Original results','原始成绩')} ↗</a>
        </div>
        <div data-match="original" class="g-original" hidden>
          <div class="g-bar"><select data-match="jump" aria-label="${t('Source section','源码位置')}">
            <option value="1">solution.h</option>${sections.map(([n,s])=>`<option value="${n}">L${n} · ${s}</option>`).join('')}
          </select><a href="${upstream}" target="_blank" rel="noopener">GitHub ↗</a></div>
          <pre data-match="cpp" tabindex="0"></pre>
        </div>
      </div>
    </div>
    <div class="g-tools">
      ${controls('pass',t('Pass','停一手'),'g-primary')}
      ${controls('commit','','g-primary')+controls('undo',t('Undo','悔棋'))+controls('new',t('New game','新对局'))+controls('resign',t('Resign','认输'))}
      <div class="g-check" hidden><span data-match="confirm"></span>${controls('yes',t('Confirm','确认'),'g-primary')+controls('no',t('Cancel','取消'))}</div>
      <span class="g-fill"></span>
      ${controls('save',t('Save SGF','保存 SGF'))}
      ${controls('zoom',svg('expand'))}
    </div>
  </div>
  <div class="lab-note"><span class="blurb">${t('Jiayi Weng’s final player won 384 of 512 games against Pachi 500. The game runs on this device.','Jiayi Weng 的终版对 Pachi 500 胜 384 局，共 512 局。对弈在你的设备上运行。')}</span>
  <span class="references">
    <a class="upstream" href="#go">${t('6.2 opening','6.2 开局')}</a>
    <a class="upstream" target="_blank" rel="noopener" href="${upstream}">C++ ↗</a>
    <a class="upstream" target="_blank" rel="noopener" href="${recordURL}">${t('Results','作者评测')} ↗</a>
    <a class="upstream" target="_blank" rel="noopener" href="https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/go">${t('Verification','移植验证')} ↗</a>
  </span></div>`;
  const init=getSave();
  let worker,s,human=init.human,lastMove=null,resigned=!!init.resigned,ready=false,waiting=false,serial=0,ask=null,tap=-1,loaded=false;
  const board=goBoard(el('board'),signal,play,preview,t);
  const finished=()=>resigned||s?.finished;
  const canMove=()=>ready&&s&&!waiting&&!finished()&&s.side===human&&!ask;
  function preview(p){
    tap=p;
    el('commit').hidden=p<0;
    el('pass').hidden=p>=0;
    if(p>=0)el('commit').textContent=t('Play ','落子 ')+vertex(p);
  }
  function remember(){
    if(!s)return;
    try{sessionStorage.setItem(slot,JSON.stringify({human,moves:s.moves,resigned}))}catch{}
  }
  function position(i){return s&&s.ply>=i?point(s.moves[s.ply-1-((s.ply-i)%2)]):'—'}
  function sync(){
    const end=finished();
    const able=canMove();
    el('ply').textContent=t('Move ','第 ')+(s?.ply??0)+t('',' 手');
    for(const i of sides){
      el('side'+i).setAttribute('aria-pressed',String(i===human));
      el('side'+i).disabled=waiting||!!ask||(!ready&&init.moves.length>0);
      el('who'+i).textContent=i===human?t('You','你'):'6.3 Astra';
      el('where'+i).textContent=position(i);
    }
    board.sync(s,human,able);
    if(!able)preview(-1);
    el('pass').disabled=el('commit').disabled=!able;
    el('resign').disabled=!able||!s.ply;
    el('new').disabled=!ready||waiting;
    el('undo').disabled=!ready||waiting||!s||s.ply<human;
    el('save').disabled=!s?.ply;
    el('message').textContent=!s||!ready?t('Preparing game…','正在准备…'):
      end?(resigned?t('Resigned','已认输'):s.passes>=2?t('Two passes','连续停着'):t('Move limit','手数上限'))+' · '+result(s,human,resigned):
      (s.ply?point(s.moves.at(-1))+' · ':'')+(waiting?t('6.3 is thinking…','6.3 思考中…'):t('Your turn','该你了')+' · '+colour(human));
    el('captures').textContent=t('Captures ','提子 ')+(s?.captures.join(' / ')??'0 / 0');
    el('captures').title=t('Black / White','黑棋 / 白棋');
    drawDecision();
  }
  function drawDecision(){
    const r=lastMove;
    const info=el('summary'),table=el('candidates'),log=el('process');
    const line=(key,value)=>`<div><span>${key}</span><b>${value}</b></div>`;
    if(!r){
      const start=s?.ply>0;
      info.innerHTML=`<h3>${finished()?t('Game over','对局结束'):waiting?t('Searching continuations…','正在推演…'):start?t('Game restored','已恢复棋局'):t('Play against 6.3','和 6.3 下棋')}</h3>
        <p>${finished()?t('Save the record below or start a new game.','可以保存棋谱或重新开始。'):start?t('The next reply will show its search details.','下次应手时会显示搜索详情。'):t('Take Black and play anywhere, or choose White to let the program open. On a touch screen, tap twice to place a stone.','执黑可直接落子，选择执白则由程序先行。触屏点击两次确认落子。')}</p>`;
      table.innerHTML=`<div class="g-proof"><b>384 <small>/ 512</small></b><span>${t('Wins against Pachi 500','对 Pachi 500 的胜局')} · <a href="${recordURL}" target="_blank" rel="noopener">${t('Author’s evaluation','作者评测')} ↗</a></span></div>`;
      log.innerHTML=line(t('Input','输入'),t('Board + history','棋局和历史'))+line(t('Model','参数'),'policy.bin · 36.5 MB')+line(t('Output','输出'),t('A move or pass','落点或停一手'));
      return;
    }
    const order=[...r.counts.keys()].filter(i=>r.counts[i]>0||r.priors[i]>0).sort((a,b)=>r.counts[b]-r.counts[a]||(a===r.choice?-1:b===r.choice?1:r.priors[b]-r.priors[a]));
    const top=order.slice(0,5);
    info.innerHTML=`<h3>${t('Move ','第 ')}${r.ply}${t('',' 手')} · ${colour(r.side)} <em>${point(r.choice)}</em></h3>
      <p>${t('The player returns a count for each move. The largest count decides the reply.','程序为每个候选点返回一个计数，选择计数最高的应手。')}</p>`;
    table.innerHTML=`<div class="g-row g-label"><span>${t('Point','落点')}</span><span>${t('Relative count','相对计数')}</span><span>${t('Prior','先验')}</span><span>${t('Count','计数')}</span></div>`+
      top.map(i=>`<button class="g-row ${i===r.choice?'g-choice':''}" data-p="${i}">
        <span>${point(i)}</span><span><i style="width:${100*r.counts[i]/r.counts[r.choice]}%"></i></span>
        <span>${(100*r.priors[i]).toFixed(1)}%</span><span>${r.counts[i]}</span></button>`).join('');
    for(const b of table.querySelectorAll('button')){
      b.onmouseenter=b.onfocus=b.onclick=()=>board.hint(+b.dataset.p);
      b.onmouseleave=b.onblur=()=>board.hint(-1);
    }
    log.innerHTML=line(t('Root candidates','根节点候选数'),r.branches)+line(t('New simulations','新增模拟次数'),r.fresh+' / '+r.budget)+line(t('Search time','搜索耗时'),r.elapsed.toFixed(1)+' ms');
  }
  function run(data){
    waiting=true;
    board.cancel();
    sync();
    worker.postMessage({...data,human,id:++serial,over:resigned});
  }
  function reset(moves=[],over=false){
    resigned=over;lastMove=null;
    run({type:'reset',moves});
  }
  function play(i){
    if(!canMove())return;
    if(!s.legal[i]){
      el('message').textContent=point(i)+' · '+(s.board[i]?t('Occupied','已有棋子'):t('Suicide or repetition','自杀或全局同形'));
      return;
    }
    run({type:'play',move:i});
  }
  function fail(message){
    waiting=ready=false;
    $('.g-load').hidden=false;
    el('progress').hidden=true;
    el('status').textContent=message==='policy-hash'?t('The model file did not match.','参数文件校验失败。'):t('Could not load the player.','棋手载入失败。');
    el('size').textContent=t('Retry or open the released 36.5 MB file.','重试或选择作者发布的 36.5 MB 文件。');
    $('.g-retry').hidden=false;
    sync();
  }
  function load(file){
    worker?.terminate();ready=false;waiting=false;
    $('.g-load').hidden=false;el('progress').hidden=false;$('.g-retry').hidden=true;
    el('progress').value=0;
    el('status').textContent=t('Loading 6.3 Astra','载入 6.3 Astra');
    el('size').textContent=t('One download · 36.5 MB','首次加载 · 36.5 MB');
    sync();
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onerror=()=>fail('worker');
    worker.onmessage=({data:d})=>{
      if(signal.aborted||d.id!=null&&d.id!==serial)return;
      if(d.type==='progress'){
        el('progress').value=d.size;
        el('size').textContent=d.size===policySize?t('Verifying weights…','校验参数…'):(d.size/1e6).toFixed(1)+' / 36.5 MB';
      }else if(d.type==='ready'){
        ready=true;$('.g-load').hidden=true;
        reset(s?.moves??init.moves,resigned);
      }else if(d.type==='board'||d.type==='move'){
        waiting=!!d.reply;s=d.state;
        if(d.decision)lastMove=d.decision;
        remember();sync();
      }else if(d.type==='error')fail(d.message);
    };
    worker.postMessage({type:'load',file,id:++serial});
  }
  signal.addEventListener('abort',()=>worker?.terminate(),{once:true});
  el('file').onchange=e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value=''};
  el('retry').onclick=()=>load();
  function check(msg,fn){
    if(!s?.ply||(s.ply===1&&human===2&&msg!=='resign')||finished()){fn();return}
    ask=fn;$('.g-check').hidden=false;
    el('confirm').textContent=msg==='resign'?t('Resign this game?','确认认输？'):t('Start over?','重新开始？');
    $('.g-tools').classList.add('g-asking');sync();el('no').focus({preventScroll:true});
  }
  function answer(yes){
    const fn=ask;ask=null;$('.g-check').hidden=true;$('.g-tools').classList.remove('g-asking');
    if(yes)fn();else sync();
  }
  el('yes').onclick=()=>answer(true);el('no').onclick=()=>answer(false);
  for(const i of sides)el('side'+i).onclick=()=>{
    if(human===i)return;
    check('new',()=>{human=i;if(ready)reset();else sync()});
  };
  el('pass').onclick=()=>play(pass);
  el('commit').onclick=()=>play(tap);
  el('new').onclick=()=>check('new',()=>reset());
  el('resign').onclick=()=>check('resign',()=>{resigned=true;remember();sync()});
  el('undo').onclick=()=>reset(s.moves.slice(0,s.ply-(s.side===human?2:1)));
  el('save').onclick=()=>exportSGF(s,human,resigned);
  function expand(){
    const big=$('.go-match').classList.toggle('g-full');
    document.body.classList.toggle('big-lab',big);
    el('zoom').ariaLabel=big?t('Collapse','收起'):t('Expand','放大');
  }
  el('zoom').ariaLabel=t('Expand','放大');
  el('zoom').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(ask)answer(false);
    else if(tap>=0)board.cancel();
    else if($('.go-match').classList.contains('g-full'))expand();
  },{signal});
  el('jump').onchange=()=>{
    const pre=el('cpp'),n=+el('jump').value;
    pre.querySelector('.g-mark')?.classList.remove('g-mark');
    const row=pre.children[n-1];
    if(row){row.classList.add('g-mark');pre.scrollTop=row.offsetTop-12;pre.scrollLeft=0}
  };
  async function view(which){
    for(const [i,k] of ['live','explain','source'].entries()){
      el(k).setAttribute('aria-pressed',String(k===which));
      el(['search','explanation','original'][i]).hidden=k!==which;
    }
    $('.g-scroll').scrollTop=0;
    if(which!=='source'||loaded)return;
    loaded=true;
    const pre=el('cpp');pre.textContent=t('Checking original code…','校验原始代码…');
    const src=await readSource(signal);
    if(signal.aborted)return;
    if(!src){loaded=false;pre.textContent=t('Source not available here. Open GitHub above.','源码未能载入，可从上方 GitHub 查看。');return}
    const f=document.createDocumentFragment();
    for(const [i,line] of src.split('\n').entries()){
      const part=document.createElement('span');
      part.dataset.n=i+1;part.textContent=line+'\n';
      f.append(part);
    }
    pre.replaceChildren(f);el('jump').value=1640;el('jump').onchange();
  }
  for(const name of ['live','explain','source'])el(name).onclick=()=>view(name);
  view(new URLSearchParams(location.search).get('view')==='guide'?'explain':'live');
  load();
}
