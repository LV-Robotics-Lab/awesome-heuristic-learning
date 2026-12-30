import {revision,slug,github,players,pass,vertex,seed,sha256} from './engine.js?v=pachi';
import {fetchRecords,rivals,RecordCheck,fetchRematch,rematchWins,rematchData} from './archive.js?v=second';
import {goBoard} from './board.js?v=branch';

import {guide} from './guide.js?v=panels';
const recordURL='https://github.com/'+slug+'/blob/'+revision+'/results/go.csv';
const colourChar=i=>i===1?'B':'W';
const sgfPoint=i=>i===pass?'':String.fromCharCode(97+i%19,97+Math.floor(i/19));
function getSave(slot){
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
function exportSGF(state,human,resigned,program,gameSeed,test){
  const game=test?.game;
  const actor=side=>game&&side!==game.color?game.rival+' (recorded)':side===human?'Human':program;
  const re=test&&(test.failure||game.outcome==='unresolved'||!test.done)?'':result(state,human,resigned);
  const detail=game?' · '+game.rival+' #'+(game.id+1)+(test.failure?' · mismatch':game.partial?' · partial':game.outcome==='unresolved'?' · unresolved':''):'';
  const header=`(;GM[1]FF[4]CA[UTF-8]AP[Heuristic Learning:1]SZ[19]KM[7.5]RU[Chinese]GN[Seed ${gameSeed}${detail}]PB[${actor(1)}]PW[${actor(2)}]${re?'RE['+re+']':''}`;
  const data=header+state.moves.map((p,n)=>';'+(n%2?'W':'B')+'['+sgfPoint(p)+']').join('')+')\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'application/x-go-sgf'}));
  a.download='go-'+program.replace(' ','-')+'-'+state.ply+'.sgf';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
async function readSource(signal,{source,sourceHash,local}){
  const sourcePath=source+'/solution.h';
  const areas=['https://raw.githubusercontent.com/'+slug+'/'+revision+'/go/'+sourcePath];
  if(['127.0.0.1','localhost','[::1]'].includes(location.hostname))areas.unshift(new URL('../../media/sources/'+local+'-solution.h.txt',import.meta.url));
  for(const url of areas){
    try{
      const response=await fetch(url,{signal,credentials:'omit'});
      if(!response.ok)continue;
      const bytes=await response.arrayBuffer();
      if(await sha256(bytes)===sourceHash)return new TextDecoder().decode(bytes);
    }catch{if(signal.aborted)return}
  }
}
export function mount({panel,tr:t,signal,svg,modes,player,label,watch,verify}){
  const $=s=>panel.querySelector(s);
  const el=id=>$('[data-match="'+id+'"]');
  const controls=(name,title,css='')=>`<button class="${css}" data-match="${name}">${title}</button>`;
  const stone=i=>`<i class="g-stone g-${i}" aria-hidden="true"></i>`;
  const colour=s=>s===1?t('Black','黑棋'):t('White','白棋');
  const point=i=>i===pass?t('Pass','停一手'):vertex(i);
  const sides=[1,2];
  const config=players[player];
  const {version,policyURL,policySize,pachi}=config;
  const weighted=!!policySize;
  const modelSize=(policySize/1e6).toFixed(1)+' MB';
  const scoring=!config.max;
  const slot='lv-go'+(player==='63-selected'?'63':player)+'-'+revision;
  const {lines:sections,start,rule,count,benchmark,proof}=guide(config,t);
  const upstream=github+config.source+'/solution.h';
  const example=new URL(location.href).searchParams;
  let games,test;
  let gameSeed=watch&&[1,2,3,4].includes(+example.get('goSeed'))?+example.get('goSeed'):watch?1:seed;
  const program=version+(weighted?' Final':' Starter');
  const modelLabel=weighted?'policy.bin · '+modelSize:t('Rules only','仅规则');
  const canRerun=player==='63-selected';
  const rerunName=t('Pachi · rerun','Pachi · 重赛');
  const freshText=t(`The browser player faced Pachi 500 twice per seed, once per color. It won ${rematchWins}/512. Our Pachi 12.90 binary differs from the author’s. Here, Pachi’s moves come from that rerun.`,
    `我们让浏览器程序和 Pachi 500 在全部 256 个种子上交换黑白重赛，胜 ${rematchWins}/512。本地编译的 Pachi 12.90 与作者使用的可执行文件不同。这里逐手重算本方，对方按重赛棋谱落子。`);
  const compareLink='?player=63-selected&amp;rival=rerun&amp;game=20&amp;move=172'+t('','&amp;lang=zh')+'#go-check';
  const mathNotes=rematchData.replace('rematch.csv','README.md#why-game-20-can-change');
  const gameText=verify?t('The program calculates its moves here. Only the opponent’s replies come from the selected record. Choose Play to end to check every decision and the final score.','我方程序在浏览器里逐手决策。只有对方的落子来自所选棋谱。点击「下到终局」可核对全部决策和终局分差。'):t('One program chooses both colors using the deterministic genmove rule. It searches the current board for every move.','同一程序轮流执黑、白，按确定性的 genmove 规则，根据当前棋局逐手计算。');
  panel.innerHTML=`<div class="go-match${verify?' g-verify':''}${watch?' g-watching':''}${scoring?' g-rules':''}">
    <div class="g-main">
      <div class="g-top">${modes}<span class="g-ply" data-match="ply"></span>
        <div class="g-switch" ${watch?'hidden':''} aria-label="${t('Play as','选择颜色')}" role="group">
          ${sides.map(i=>controls('side'+i,stone(i)+colour(i))).join('')}
        </div>
      </div>
      ${verify?`<div class="g-records">
        <select data-match="rival" aria-label="${t('Recorded opponent','棋谱中的对手')}" disabled>
          ${Object.entries(rivals).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}
          ${canRerun?`<option value="rerun">${rerunName}</option>`:''}
        </select>
        <label>${t('Game','局号')} <select data-match="record" aria-label="${t('Game number from 1 to 512','局号 1 到 512')}" disabled></select></label>
        <span data-match="checked"></span>
      </div>`:''}
      <div class="g-board">
        <canvas tabindex="0" data-match="board"></canvas>
        <div class="g-load">
          <strong data-match="status"></strong>
          <progress data-match="progress" max="${policySize||1}" value="0"></progress>
          <span data-match="size"></span>
          <div class="g-retry" hidden>
            ${controls('retry',t('Retry','重试'))}
            <label ${weighted?'':'hidden'}>${t('Choose policy.bin','选择 policy.bin')}<input type="file" accept=".bin" data-match="file"></label>
            <a ${weighted?'':'hidden'} href="${policyURL}" rel="noopener" target="_blank">${t('Download original','原始参数文件')} ↗</a>
          </div>
        </div>
      </div>
      <div class="g-report">
        <span data-match="message" role="status"></span>
        <span data-match="captures"></span>
      </div>
    </div>
    <div class="g-side">
      <div class="g-top">${svg('code')}<strong>${label}</strong>
        <div class="g-switch" role="group" aria-label="${t('Decision view','决策视图')}">
          ${controls('live',scoring?t('Weights','权重'):t('Search','搜索'))}${controls('explain',t('Explain','讲解'))}${controls('source',t('Original','原始代码'))}
        </div>
      </div>
      <div class="g-scroll">
        <div class="g-section" data-match="search">
          <div class="g-vs">${sides.map(i=>`<div>${stone(i)}<strong data-match="who${i}"></strong><span data-match="where${i}"></span></div>`).join('')}</div>
          ${verify?'<div class="g-compare" data-match="compare"></div>':''}
          <div data-match="summary"></div>
          <div class="g-probe">
            <label ${watch?'hidden':''}><input type="checkbox" data-match="manual">${t('Pause before the reply','应手前暂停')}</label>
            ${controls('probe',t('Search only','只算落点'))}
          </div>
          <details class="g-execution" data-match="execution" ${new URLSearchParams(location.search).get('calls')==='1'?'open':''} hidden>
            <summary>${t('Engine calls','引擎调用')} <span data-match="path"></span></summary>
            <ol data-match="calls"></ol>
            <p data-match="record-flow" hidden></p>
            <p>${t('Each row records a call to the running engine. Search returns a point or pass. Play commits it. The C++ search runs as one WebAssembly call.',
            '逐项记录当前棋局中实际调用的引擎函数。search 算出落点或停着，play 才会落子。C++ 搜索由一次 WebAssembly 调用完成。')}</p>
          </details>
          <div data-match="candidates"></div>
          <div data-match="process" class="g-process"></div>
        </div>
        <div class="g-section g-copy" data-match="explanation" hidden>
          <h3>${t('What goes into a move?','程序如何选择下一手？')}</h3>
          <p>${t('The program gets the stones, side to play and move history. It checks captures, suicide and positional superko. It can also pass.','程序读取棋盘、轮到哪一方以及历史局面。它检查提子、自杀和全局同形禁着，也允许停一手。')}</p>
          <p>${rule}</p>
          <p>${count}</p>
          <p>${scoring?t('The weights rank moves. They have no units.','权重只表示落点的优先级，没有单位。'):t('Prior is the initial share assigned to a point. Count is the final search output. Neither value estimates the chance of winning.','先验表示推演前分给该点的权重占比，计数是搜索最终输出。两项都不能当作胜率。')}</p>
          <h3>${verify?t('Checking a recorded game','核对棋谱'):watch?t('Self-play','自弈方式'):t('How to play','对弈规则')}</h3>
          <p>${watch?gameText:t('Click a point or use the arrow keys and Enter. On touch screens, tap again to confirm. Undo and restore recompute past engine turns with the same seed. Each version keeps its own game for this tab.','点交叉点或用方向键选点并回车。触屏点两次确认。悔棋和恢复棋局时会按原种子重算程序走过的每一手。当前标签页分别保存各版本的对局。')}</p>
          ${verify?`<p>${t('We check the compressed record against its published file hash. A separate worker starts with the original color and seed. Its reply is compared after each decision. Play stops at the first mismatch. An interrupted game ends at the last available move and has no result.','网页校验原始棋谱文件的哈希。独立线程从原局的执子颜色和种子开始计算。每次程序走完才比对，第一处不一致就停。原局若中断，只核对至最后一手，不判胜负。')}</p>
          <p>${t('At the end we also check the number of new simulations and Black’s area minus White’s, including komi. If the opponent counted differently, we show both scores. Game 1 here corresponds to row ID 0 in the verification tables.','终局还会核对新增模拟次数和黑棋扣除白棋贴目后的分差。对手计分不同时会列出两个分差。页面第 1 局对应核对表的编号 0。')}</p>
          <a target="_blank" rel="noopener" href="${github+config.records}">${t('Author’s games','作者原谱')} ↗</a>${canRerun?` · <a target="_blank" rel="noopener" href="${rematchData}">${t('Our rerun','重赛记录')} ↗</a>`:''}`:`<p>${t('Black starts. White receives 7.5 points. Capture dead groups before passing. After two consecutive passes, the engine counts stones and enclosed empty points on the board as it stands. Seed ','黑先行，白贴 7.5 目。停一手之前请先提净死子。双方连续停着后按盘面上的棋子和围住的空点计分。种子 ')}${gameSeed}.</p>`}
          <h3>${player==='63-selected'?t('Where 75% comes from','75% 是怎么来的？'):t('Published games','原始评测')}</h3>
          <p>${benchmark}</p>
          ${canRerun?`<p>${t(`In a separate match against a local build of Pachi 12.90, this page’s engine won ${rematchWins} of 512 games. Choose Verify → Pachi · rerun to check its moves.`,`使用本地编译的 Pachi 12.90 重新对弈，网页引擎共胜 ${rematchWins}/512。选择「核对棋谱」中的「Pachi · 重赛」可逐局检查。`)} <a target="_blank" rel="noopener" href="${rematchData}">${t('Results','逐局结果')} ↗</a></p>
          <p><a href="${compareLink}" target="_blank" rel="noopener">${t('Inspect move 172 in game 20','查看第 20 局第 172 手')} ↗</a> ${t('The same player chooses two different points when we change the math library.','同一份程序，换用不同的数学库，这一手就选了不同的落点。')}</p>`:''}
          ${proof}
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
      ${watch?controls('auto',t('Pause','暂停'),'g-primary')+controls('step',t('One move','下一手'))+controls('end',t('Play to end','下到终局')):''}
      ${controls('pass',t('Pass','停一手'),'g-primary')}
      ${controls('commit','','g-primary')+controls('undo',t('Undo','悔棋'))+controls('new',t('New game','新对局'))+controls('resign',t('Resign','认输'))}
      <div class="g-check" hidden><span data-match="confirm"></span>${controls('yes',t('Confirm','确认'),'g-primary')+controls('no',t('Cancel','取消'))}</div>
      <span class="g-fill"></span>
      ${controls('save',t('Save SGF','保存 SGF'))}
      ${controls('zoom',svg('expand'))}
    </div>
  </div>
  <div class="lab-note"><span class="blurb">${watch?gameText:t(`In the author’s tests, this version won ${pachi} of 512 games against Pachi 500. Your game runs on this device.`,`在作者对 Pachi 500 的测试中，这版程序 512 局胜 ${pachi} 局。对弈在你的设备上运行。`)}</span>
  <span class="references">
    <a class="upstream" target="_blank" rel="noopener" href="${upstream}">C++ ↗</a>
    <a class="upstream" data-match="results" target="_blank" rel="noopener" href="${recordURL}">${t('Results','作者评测')} ↗</a>
    <button type="button" class="upstream check-toggle">${t('Verification','复现核对')}</button>
  </span></div>`;
  const init=watch?{human:0,moves:[]}:getSave(slot);
  let worker,s,human=init.human,lastMove=null,resigned=!!init.resigned,ready=false,waiting=false,serial=0,ask=null,tap=-1,loaded=false;
  // Numeric links seek by computing every turn from the empty board.
  // Stop only after accepting the requested move and checking its record.
  const target=Number(example.get('move'));
  let stopAt=watch&&Number.isSafeInteger(target)&&target>0?target:0;
  let autoplay=watch&&example.get('move')!=='0',fast=watch&&(example.get('move')==='end'||stopAt>0),timer;
  let proposed=null,recordCall=null;
  const board=goBoard(el('board'),signal,play,preview,t,watch);
  const finished=()=>resigned||s?.finished||!!test?.done;
  const canMove=()=>ready&&s&&!waiting&&!finished()&&s.side===human&&!ask;
  function preview(p){
    tap=p;
    el('commit').hidden=p<0;
    el('pass').hidden=p>=0;
    if(p>=0)el('commit').textContent=t('Play ','落子 ')+vertex(p);
  }
  // The mode, record and player are linkable. Changing the game resets only
  // the search state. It never restores the user's separate playing session.
  function pickRecord(updateURL=false){
    const rival=el('rival').value,number=+el('record').value;
    const game=games[rival][number-1];
    const rerun=rival==='rerun';
    $('.lab-note .blurb').textContent=rerun?freshText:gameText;
    el('results').href=rerun?rematchData:recordURL;
    el('results').textContent=(rerun?t('Rerun scores','重赛成绩'):t('Results','作者评测'))+' ↗';
    test=new RecordCheck(game);gameSeed=game.seed;
    if(updateURL){
      const url=new URL(location.href);
      url.searchParams.set('rival',rival);url.searchParams.set('game',number);
      url.searchParams.delete('move');
      history.replaceState(null,'',url);
      autoplay=true;fast=false;stopAt=0;
    }
    reset();
  }
  function enableRecords(){
    for(const opt of el('rival').options)opt.disabled=!Object.hasOwn(games,opt.value);
  }
  function configureRecords(){
    const opponent=el('rival'),number=el('record');
    const requested=example.get('rival');
    enableRecords();
    opponent.value=Object.hasOwn(games,requested)?requested:Object.keys(games)[0];
    const game=+example.get('game');
    number.replaceChildren(...Array.from({length:512},(_,i)=>new Option(i+1,i+1)));
    number.value=Number.isInteger(game)&&game>=1&&game<=512?game:1;
    number.onchange=opponent.onchange=()=>pickRecord(true);
    number.disabled=opponent.disabled=false;
    pickRecord();
  }
  function syncRecord(){
    const counter=el('checked'),hint=el('compare');
    if(!test){counter.textContent='';hint.textContent='';return}
    const {game,matched,index,trials,done,failure}=test;
    const {rival,color,moves,total,partial,agreement}=game;
    const tally=matched+' / '+total;
    counter.textContent=t('Matched ','吻合 ')+tally;
    counter.title=t('Only the program’s moves are counted. Seed ','只统计程序算出的落子。种子 ')+game.seed;
    const fromProgram=index>0&&(index-1)%2+1===color;
    const origin=fromProgram?t('Computed','现算'):t('Recorded','棋谱');
    const last=index?origin+' · '+point(moves[index-1]):colour(color)+' · '+label;
    const status=t('Move ','第 ')+index+t('',' 手');
    const flag=!!failure||done&&partial?'warn':done?'ok':'';
    el('message').dataset.flag=hint.dataset.flag=flag;
    const margin=n=>(n>0?'B+':'W+')+Math.abs(n);
    const live=colour(color)+' · '+t('Computed','浏览器计算');
    const recorded=colour(3-color)+' · '+t('Recorded','棋谱落子');
    const note=(a,b)=>`<div><span>${a}</span><b>${b}</b></div>`;
    const movesChecked=total?t('Moves matched','落子吻合'):t('No decisions','无可核对决策');
    let desc=note(live,label)+note(recorded,game.key==='rerun'?rerunName:rival);
    if(failure){
      el('message').textContent=status+' · '+t('Mismatch','不一致');
      const actual=failure==='move'?point(s.moves.at(-1)):failure==='margin'?margin(s.area-s.komi):failure==='trials'?trials:index;
      const wanted=failure==='move'?point(moves[index-1]):failure==='margin'?margin(game.margin):failure==='trials'?game.trials:moves.length;
      const reason={move:t('Move','落子'),margin:t('Margin','分差'),trials:t('Simulations','模拟次数'),length:t('Game length','总手数')};
      desc=note(status,reason[failure])+note(t('Computed / Recorded','现算 / 棋谱'),actual+' / '+wanted);
    }else if(done){
      if(partial){
        el('message').textContent=index?t('Record ends at move ','原谱止于第 ')+index+t('',' 手'):t('Empty record','空棋谱');
        desc=note(movesChecked,tally)+note(t('Incomplete game','原局中断'),t('No result','无结果'));
      }else{
        el('message').textContent=agreement==='winner'?t('Disputed score','胜负有分歧'):t('Verified','核对通过')+' · '+margin(game.margin);
        desc=note(movesChecked,tally)+note(t('Simulations matched','模拟次数吻合'),trials.toLocaleString('en-US'))+
          (agreement==='exact'?note(t('Margin matched','终局分差吻合'),margin(game.margin)):note(t('Arena / opponent','评测器 / 对方'),margin(game.margin)+' / '+margin(game.peer)));
      }
    }else{
      el('message').textContent=autoplay?last:t('Paused','暂停')+' · '+last;
      if(index&&fromProgram)desc=note(t('Computed / Recorded','现算 / 棋谱'),point(s.moves.at(-1))+' / '+point(moves[index-1]))+note(t('New simulations so far','累计新增模拟'),trials.toLocaleString('en-US'));
    }
    hint.innerHTML=desc;
    el('captures').textContent=index+' / '+moves.length+t(' moves',' 手');
    el('captures').title=t('Move count · Seed ','总手数 · 种子 ')+gameSeed;
    el('new').textContent=t('Restart','重来');
    el('auto').disabled=!ready||!moves.length;
    if(done&&!index)el('auto').textContent=t('No moves','无落子');
  }
  function remember(){
    if(!s||watch)return;
    try{sessionStorage.setItem(slot,JSON.stringify({human,moves:s.moves,resigned}))}catch{}
  }
  function position(i){return s&&s.ply>=i?point(s.moves[s.ply-1-((s.ply-i)%2)]):'—'}
  function sync(){
    const end=finished();
    if(watch)el('ply').title=t('Seed ','种子 ')+gameSeed;
    const able=canMove();
    el('ply').textContent=t('Move ','第 ')+(s?.ply??0)+t('',' 手');
    for(const i of sides){
      el('side'+i).setAttribute('aria-pressed',String(i===human));
      el('side'+i).disabled=waiting||!!ask||(!ready&&init.moves.length>0);
      el('who'+i).textContent=test&&test.game.color!==i?(test.game.key==='rerun'?rerunName:test.game.rival):i===human?t('You','你'):label;
      el('where'+i).textContent=position(i);
    }
    board.sync(s,human,able,proposed);
    const recorded=test&&s&&test.game.color!==s.side;
    const probe=el('probe');
    probe.hidden=!watch&&!proposed;
    probe.disabled=!ready||!s||waiting||end||!!ask;
    probe.textContent=proposed?(proposed.choice===pass?t('Apply pass','确认停着'):
      t('Play ','落子 ')+point(proposed.choice)):recorded?t('Play recorded reply','按棋谱落子'):t('Search only','只算落点');
    el('manual').disabled=waiting||!!ask;
    if(!able)preview(-1);
    el('pass').disabled=el('commit').disabled=!able;
    el('resign').disabled=!able||!s.ply;
    el('new').disabled=!ready||waiting;
    el('undo').disabled=!ready||waiting||!s||s.ply<human;
    el('save').disabled=!s?.ply||!!test?.failure;
    if(watch){
      el('auto').disabled=!ready;
      el('auto').textContent=end?t('Replay','重播'):autoplay?t('Pause','暂停'):t('Resume','继续');
      el('step').disabled=!ready||waiting||end;
      el('end').disabled=!ready||end||(autoplay&&fast&&!stopAt);
    }
    el('message').textContent=!s||!ready?t('Preparing game…','正在准备…'):
      end?(resigned?t('Resigned','已认输'):s.passes>=2?t('Two passes','连续停着'):t('Move limit','手数上限'))+' · '+result(s,human,resigned):
      (s.ply?point(s.moves.at(-1))+' · ':'')+(watch?colour(s.side)+' · '+(autoplay?t('Self-play','自弈中'):t('Paused','已暂停')):waiting?version+t(' is thinking…',' 思考中…'):t('Your turn','该你了')+' · '+colour(human));
    el('captures').textContent=t('Captures ','提子 ')+(s?.captures.join(' / ')??'0 / 0');
    el('captures').title=t('Black / White','黑棋 / 白棋');
    if(verify)syncRecord();
    if(proposed){
      el('message').textContent=colour(proposed.side)+t(' proposes ',' 拟下 ')+point(proposed.choice)+
        (autoplay?'':t(' · Paused',' · 已暂停'));
    }
    drawDecision();
  }
  function drawCalls(calls){
    el('execution').hidden=!calls?.length;
    const flow=el('record-flow');
    flow.hidden=!recordCall;
    flow.textContent=recordCall?.join(' → ')||'';
    if(!calls?.length){
      el('path').textContent='';el('calls').replaceChildren();
      return;
    }
    const origin={record:t('recorded opponent','对手棋谱'),human:t('you','你的落子'),
      computed:t('engine','引擎'),saved:t('saved move','保存的落子'),recomputed:t('recomputed','重算')};
    const entries=calls.map(c=>{
      const li=document.createElement('li'),fn=document.createElement('code');
      const arg=c.fn==='reset'?c.seed:c.fn==='play'?point(c.point):'';
      fn.textContent='player.'+c.fn+'('+arg+')';
      li.dataset.fn=c.fn;
      if(c.origin)li.dataset.origin=c.origin;
      const result=c.fn==='search'?' → '+point(c.point)+' · '+c.branches+t(' candidates',' 个候选')+' · '+c.fresh+t(' simulations',' 次模拟'):
        c.fn==='state'?' → '+c.ply+t(c.ply===1?' move':' moves',' 手')+' · '+(c.finished?t('finished','结束'):
          colour(c.side)+' · '+c.legal+t(' legal points',' 个合法落点')):
        c.fn==='play'?' · '+origin[c.origin]:'';
      li.append(fn,result);
      return li;
    });
    el('path').textContent=calls.length>6?calls.length:calls.map(c=>c.fn).join(' → ');
    entries.at(-1).setAttribute('aria-current','step');
    el('calls').replaceChildren(...entries);
  }
  function drawDecision(){
    const r=lastMove;
    const info=el('summary'),table=el('candidates'),log=el('process');
    info.dataset.ply=String(r?.ply??s?.ply??0);
    info.dataset.phase=proposed?'proposed':r?'computed':!s?.ply?'start':test?'recorded':waiting?'thinking':'restored';
    const line=(key,value)=>`<div><span>${key}</span><b>${value}</b></div>`;
    if(!r&&test){
      const theirs=s?.ply&&s.ply%2+1===test.game.color;
      const title=theirs?t('Record','棋谱')+' · '+colour(3-test.game.color)+' '+point(s.moves.at(-1)):t('Reading the board','读取棋局');
      const note=theirs?t('This reply came from the selected record. The worker played it without searching.',
        '这手棋来自所选棋谱。引擎直接落子，没有为对方运行搜索。'):gameText;
      info.innerHTML=`<h3>${title}</h3><p>${note}</p>`;
      table.textContent='';
      log.innerHTML=line(t('Seed','种子'),test.game.seed)+line(t('Model','参数'),modelLabel);
      return;
    }
    if(!r){
      const start=s?.ply>0;
      info.innerHTML=`<h3>${finished()?t('Game over','对局结束'):waiting?t('Evaluating moves…','正在选择落点…'):start?t('Game restored','已恢复棋局'):watch?t('Self-play','自弈'):t('Play against ','挑战 ')+label}</h3>
        <p>${finished()?t('Save the record below or start a new game.','可以保存棋谱或重新开始。'):start?t('The next reply will show its search details.','下次应手时会显示搜索详情。'):watch?gameText:t('Take Black and play anywhere, or choose White to let the program open. On a touch screen, tap twice to place a stone.','执黑可直接落子，选择执白则由程序先行。触屏点击两次确认落子。')}</p>`;
      table.innerHTML=`<div class="g-proof"><b>${pachi} <small>/ 512</small></b><span>${t('Wins against Pachi 500','对 Pachi 500 的胜局')} · <a href="${recordURL}" target="_blank" rel="noopener">${t('Author’s evaluation','作者评测')} ↗</a></span></div>`;
      log.innerHTML=line(t('Input','输入'),t('Board + history','棋局和历史'))+line(t('Model','参数'),modelLabel)+line(t('Output','输出'),t('A move or pass','落点或停一手'));
      return;
    }
    const order=[...r.counts.keys()].filter(i=>r.counts[i]>0||r.priors[i]>0).sort((a,b)=>r.counts[b]-r.counts[a]||(a===r.choice?-1:b===r.choice?1:r.priors[b]-r.priors[a]));
    const top=order.slice(0,5);
    info.innerHTML=`<h3>${proposed?t('Proposed move ','拟下第 '):t('Move ','第 ')}${r.ply}${t('',' 手')} · ${colour(r.side)} <em>${point(r.choice)}</em></h3>
      <p>${scoring?t('The largest surviving weight decides the move. Each weight comes directly from the current position.','程序只看当前盘面，根据保留下来的权重，选取权重最高的落点。'):t('The player returns a count for each move. The largest count decides the reply.','程序为每个候选点返回一个计数，选择计数最高的应手。')}</p>`;
    if(proposed){
      info.querySelector('p').textContent=t(
        'The search has finished. The board is still at move '+s.ply+'. The outlined point is the proposed move. Only play changes the position.',
        '搜索已经结束，棋盘仍停在第 '+s.ply+' 手。描边标明候选落点，调用 play 才会改变棋局。');
      if(r.choice===pass)info.querySelector('p').textContent=t('The program proposes a pass. The pass count has not changed yet.',
        '程序打算停着，当前连续停着次数尚未改变。');
    }else if(test?.game.key==='rerun'&&test.game.id===19&&test.index===172&&!test.failure){
      // This note is a separate native measurement. The counts and choice
      // above and below always come from the live worker.
      info.querySelector('p').innerHTML=t(
        'With the macOS math library, E13 led J13 by 801 visits to 729. Switching just the single-precision exponential changed the choice.',
        '用 macOS 数学库时，E13 的访问数为 801，超过 J13 的 729。只换单精度指数函数，选择就变了。'
      )+` <a href="${mathNotes}" target="_blank" rel="noopener">${t('Four builds','四组对照')} ↗</a>`;
    }
    table.innerHTML=`<div class="g-row g-label"><span>${t('Point','落点')}</span><span>${scoring?t('Relative weight','相对权重'):t('Relative count','相对计数')}</span><span>${t('Prior','先验')}</span><span>${scoring?t('Weight','权重'):t('Count','计数')}</span></div>`+
      top.map(i=>`<button class="g-row ${i===r.choice?'g-choice':''}" data-p="${i}">
        <span>${point(i)}</span><span><i style="width:${100*r.counts[i]/r.counts[r.choice]}%"></i></span>
        <span>${(100*r.priors[i]).toFixed(1)}%</span><span>${r.counts[i]}</span></button>`).join('');
    for(const b of table.querySelectorAll('button')){
      b.onmouseenter=b.onfocus=b.onclick=()=>board.hint(+b.dataset.p,r.side);
      b.onmouseleave=b.onblur=()=>board.hint(-1);
    }
    log.innerHTML=line(scoring?t('Candidates kept','保留落点数'):t('Root candidates','根节点候选数'),r.branches)+line(t('New simulations','新增模拟次数'),scoring?'0':r.fresh+' / '+r.budget)+line(t('Decision time','决策耗时'),r.elapsed.toFixed(1)+' ms');
  }
  function run(data){
    waiting=true;
    board.cancel();
    sync();
    if(!watch&&el('manual').checked&&(data.type==='play'||data.type==='reset'))data.preview=true;
    worker.postMessage({...data,human,id:++serial,over:resigned});
  }
  function reset(moves=[],over=false){
    clearTimeout(timer);
    resigned=over;lastMove=proposed=recordCall=s=null;
    drawCalls(null);
    if(test)test=new RecordCheck(test.game);
    run({type:'reset',moves,seed:gameSeed});
  }
  function schedule(){
    clearTimeout(timer);
    if(!watch||!autoplay||!ready||waiting||finished()||signal.aborted||document.hidden)return;
    const delay=proposed?170:test&&s?.side!==test.game.color?430:260;
    timer=setTimeout(nextMove,fast?0:delay);
  }
  function nextMove(peek=false){
    if(!ready||waiting||finished())return;
    if(proposed){run({type:'commit'});return}
    const cmd=test?test.next():{type:'advance'};
    if(test)recordCall=['RecordCheck.next() → '+(cmd.type==='play'?'play('+point(cmd.move)+')':'advance')];
    // During ordinary playback show the computed point before committing it.
    // Fast checks and "One move" keep one command per complete move.
    if(cmd.type==='advance'&&(peek||autoplay&&!fast))cmd.preview=true;
    run(cmd);
  }
  el('probe').onclick=()=>{
    clearTimeout(timer);stopAt=0;autoplay=fast=false;
    el('execution').open=true;nextMove(true);
  };
  el('manual').onchange=()=>{
    if(el('manual').checked)el('execution').open=true;
    else if(proposed)nextMove();
  };
  if(watch){
    el('auto').onclick=()=>{
      stopAt=0;
      if(finished()){autoplay=true;fast=false;reset();return}
      autoplay=!autoplay;fast=false;sync();schedule();
    };
    el('step').onclick=()=>{
      stopAt=0;autoplay=false;fast=false;clearTimeout(timer);nextMove();
    };
    el('end').onclick=()=>{stopAt=0;autoplay=fast=true;sync();schedule()};
    document.addEventListener('visibilitychange',schedule,{signal});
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
    clearTimeout(timer);
    if(verify)el('record').disabled=el('rival').disabled=true;
    waiting=ready=false;
    $('.g-load').hidden=false;
    el('progress').hidden=true;
    el('status').textContent=message==='policy-hash'?t('The model file did not match.','参数文件校验失败。'):t('Could not load the player.','棋手载入失败。');
    el('size').textContent=weighted?t(`Retry or open the released ${modelSize} file.`,`重试或选择作者发布的 ${modelSize} 文件。`):t('Reload the module to try again.','请重试加载程序。');
    const recordIssue=message.startsWith('record-');
    if(recordIssue){
      el('status').textContent=t('Could not verify the game record.','无法核验原始棋谱。');
      el('size').textContent=t('Check your connection and try again.','请检查网络并重试。');
    }
    for(const node of panel.querySelectorAll('.g-retry label,.g-retry a'))node.hidden=!weighted||recordIssue;
    $('.g-retry').hidden=false;
    sync();
  }
  function load(file){
    worker?.terminate();ready=false;waiting=false;
    $('.g-load').hidden=false;el('progress').hidden=!weighted;$('.g-retry').hidden=true;
    el('progress').value=0;
    el('status').textContent=t('Loading ','载入 ')+label;
    el('size').textContent=weighted?t('One download · ','首次加载 · ')+modelSize:modelLabel;
    sync();
    worker=new Worker(new URL('./worker.js?v=branch',import.meta.url),{type:'module'});
    worker.onerror=()=>fail('worker');
    worker.onmessage=async({data:d})=>{
      if(signal.aborted||d.id!=null&&d.id!==serial)return;
      if(d.type==='progress'){
        el('progress').value=d.size;
        el('size').textContent=d.size===policySize?t('Verifying weights…','校验参数…'):(d.size/1e6).toFixed(1)+' / '+modelSize;
      }else if(d.type==='ready'){
        if(verify){
          el('progress').hidden=true;
          el('size').textContent=t('Verifying game records…','校验原始棋谱…');
          try{
            if(!games){
              // A slow or unavailable second archive cannot hold up the
              // requested game. Only enable a series once its hash checks.
              const published=()=>fetchRecords(config,signal);
              const local=async()=>({rerun:await fetchRematch(signal)});
              const preferLocal=canRerun&&example.get('rival')==='rerun';
              const records=await (preferLocal?local:published)();
              if(signal.aborted||serial!==d.id)return;
              games=records;
              if(canRerun){
                const more=preferLocal?published:local;
                more().then(extra=>{
                  if(signal.aborted||games!==records)return;
                  Object.assign(games,extra);
                  enableRecords();
                },()=>{}); // The unavailable series stays disabled.
              }
            }
          }catch{if(!signal.aborted&&serial===d.id)fail('record-download');return}
          if(signal.aborted||serial!==d.id)return;
        }
        ready=true;$('.g-load').hidden=true;
        if(verify)configureRecords();
        else reset(s?.moves??init.moves,resigned);
      }else if(d.type==='restore'){
        el('message').textContent=t('Restoring game ','重算历史局面 ')+d.n+' / '+d.total;
      }else if(d.type==='invalid-save'){
        resigned=false;
      }else if(d.type==='board'||d.type==='move'||d.type==='proposed'){
        waiting=!!d.reply;s=d.state;
        proposed=d.type==='proposed'?d.decision:null;
        // Never leave the previous side's ranking on an opponent or user move.
        lastMove=d.decision||null;
        if(!waiting&&!proposed&&s.ply){
          if(test){
            try{test.accept(s,d.decision)}catch{fail('record-sync');return}
            recordCall.push('RecordCheck.accept() · '+(test.failure||t('checked move ','已核对第 ')+test.index+t('',' 手')));
          }
          if(stopAt&&s.ply===stopAt){
            stopAt=0;
            fast=autoplay=false;
          }
        }
        drawCalls(d.calls);
        remember();sync();schedule();
      }else if(d.type==='error')fail(d.message);
    };
    worker.postMessage({type:'load',player,file,id:++serial});
  }
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker?.terminate()},{once:true});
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
  for(const i of sides){
    const button=el('side'+i);
    button.title=button.ariaLabel=i===1?t('Play as Black','执黑'):t('Play as White','执白');
  }
  for(const i of sides)el('side'+i).onclick=()=>{
    if(human===i)return;
    check('new',()=>{human=i;if(ready)reset();else sync()});
  };
  el('pass').onclick=()=>play(pass);
  el('commit').onclick=()=>play(tap);
  el('new').onclick=()=>{if(watch){stopAt=0;autoplay=true;fast=false;reset()}else check('new',()=>reset())};
  el('resign').onclick=()=>check('resign',()=>{resigned=true;remember();sync()});
  el('undo').onclick=()=>reset(s.moves.slice(0,s.ply-(s.side===human?2:1)));
  el('save').onclick=()=>exportSGF(s,human,resigned,program,gameSeed,test);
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
    const src=await readSource(signal,config);
    if(signal.aborted)return;
    if(!src){loaded=false;pre.textContent=t('Source not available here. Open GitHub above.','源码未能载入，可从上方 GitHub 查看。');return}
    const f=document.createDocumentFragment();
    for(const [i,line] of src.split('\n').entries()){
      const part=document.createElement('span');
      part.dataset.n=i+1;part.textContent=line+'\n';
      f.append(part);
    }
    pre.replaceChildren(f);el('jump').value=start;el('jump').onchange();
  }
  for(const name of ['live','explain','source'])el(name).onclick=()=>view(name);
  view(new URLSearchParams(location.search).get('view')==='guide'?'explain':'live');
  load();
}
