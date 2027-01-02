import {view,tag} from '../program-view/view.js';
import {tree} from './source.js';
import {guide,result} from './steps.js';
import {board} from './board.js';
import {rank,nameOf} from './game.js';

export function mount(context){
  const {tr:t}=context;
  const choices=['black','white','watch'];
  const top='<strong class="omok-title">'+t('Gomoku','五子棋')+'</strong>'+
    '<select class="om-side" disabled aria-label="'+t('Your side','执子')+'">'+
      '<option value="watch">'+t('Self-play','自弈')+'</option><option value="black">'+t('Play black','执黑')+'</option><option value="white">'+t('Play white','执白')+'</option></select>'+
    '<select class="om-budget" disabled aria-label="'+t('Simulation limit per move','每手模拟上限')+'">'+
      [128,512,10000].map(n=>'<option value="'+n+'">'+n.toLocaleString('en-US')+t(' sims',' 次')+'</option>').join('')+'</select>';
  const html='<div class="om-match"><div class="om-surface"><canvas></canvas></div>'+
    '<div class="om-sidepanel"><div class="om-overview"><strong class="om-turn" aria-live="polite"></strong>'+
    '<span class="om-number"></span></div><div class="om-stage"></div>'+
    '<div class="om-list"></div><div class="om-key"></div>'+
    '<div class="om-actions"><button class="om-new" disabled>'+t('New game','新对局')+'</button>'+
    '<button class="om-undo" disabled>'+t('Undo','悔棋')+'</button></div></div></div>';
  view(context,{
    id:'omok-hl',top,html,link:tree,style:new URL('./style.css',import.meta.url),
    worker:new URL('./worker.js?v=plain1',import.meta.url),boot:{zh:t(false,true)},cycles:true,showInitial:true,
    loading:t('Loading Python and verifying the round 5 player…','加载 Python，校验第 5 轮棋手…'),
    note:t('sjjeong94 · Freestyle Gomoku. Choose a color to play. Five or more in a row wins. The default limit is 128 simulations per move. The original player requests 10,000.','sjjeong94 · 自由五子棋。选颜色即可对弈，五连或长连获胜。默认每手最多模拟 128 次，原版请求 10,000 次。'),
    traceNote:t('Each stop records the Python call stack at that line. A move runs in a worker, then plays back with its root statistics. Only selected root updates appear.','每个停点记录该行的 Python 调用栈。后台算完一手后，同步回放局面与根节点统计。只采样部分根节点更新。'),
    bind(a){
      const {$}=a,side=$('.om-side'),budget=$('.om-budget'),fresh=$('.om-new'),undo=$('.om-undo');
      const turn=$('.om-turn'),number=$('.om-number'),stage=$('.om-stage'),list=$('.om-list'),key=$('.om-key');
      const params=new URLSearchParams(location.search);
      side.value=choices.includes(params.get('omokSide'))?params.get('omokSide'):'watch';
      budget.value=['128','512','10000'].includes(params.get('omokBudget'))?params.get('omokBudget'):'128';
      let match=0,current=null,canMove=false;
      const lines=guide(t),titles=new Map(lines);
      const setup=(moves=[])=>({moves,budget:Number(budget.value),human:side.value==='watch'?-1:choices.indexOf(side.value),match});
      const draw=board($('.om-surface canvas'),cell=>{
        if(canMove)a.start(setup([...current,cell]));
      },t);
      const name=i=>i===0?t('Black','黑'):t('White','白');
      const restart=()=>{
        match++;
        const url=new URL(location.href);
        url.searchParams.set('omokSide',side.value);url.searchParams.set('omokBudget',budget.value);
        history.replaceState(history.state,'',url);a.start(setup());
      };
      side.onchange=budget.onchange=fresh.onclick=restart;
      undo.onclick=()=>{
        if(undo.disabled)return;
        const truncate=current.length-(current.length%2===setup().human?2:1);
        match++;a.start(setup(current.slice(0,truncate)));
      };
      function candidates(rows,e,moves){
        list.replaceChildren();
        const visits=rows[0]?.n>0,priors=!visits&&rows[0]?.prior!=null;
        const shown=rows.length?rows:moves.slice(-4).reverse().map(cell=>({cell}));
        for(const [i,row] of shown.entries()){
          const item=tag(list,'div','om-entry');
          item.classList.toggle('om-selected',rows.length>0&&(row.cell===e.point||i===0&&e.point==null));
          item.classList.toggle('om-lost',!!row.lost);
          const marker=rows.length?i+1:moves.length-i;
          tag(item,'i',rows.length?'':'om-stone '+(marker%2?'om-black':'om-white'),rows.length?marker:'');
          tag(item,'b','',nameOf(row.cell));
          tag(item,'span','',visits?row.n:priors?(100*row.prior).toFixed(1)+'%':rows.length?'':marker);
          if(visits)tag(item,'span','',row.lost?'×':row.q.toFixed(2));
        }
        if(!shown.length)tag(list,'span','om-empty',t('Black plays first','黑棋先行'));
        key.textContent=visits?t('Visits  ·  Mean Q','访问次数 · 平均 Q'):priors?t('Prior weight','先验权重'):rows.length?t('Tactical move','战术落点'):t('Move history','最近落子');
      }
      return {
        files:info=>info,
        ready(){
          side.disabled=budget.disabled=fresh.disabled=false;
          a.onFrame?.();return setup();
        },
        program:()=>({size:'R5 · Python',file:'engine.py',lines}),
        byLine:()=>true,value:e=>result(e,t),
        paint(e,config){
          if(!config)return;
          const moves=current=e?.moves||config.moves, outcome=e?.outcome, rows=rank(e).slice(0,4);
          const sideToPlay=moves.length%2;
          canMove=!!(e?.last&&!outcome&&sideToPlay===config.human);
          undo.hidden=config.human<0;
          undo.disabled=!e?.last||moves.length<=config.human;
          const last=moves.at(-1);
          number.textContent=moves.length?'#'+moves.length+' · '+nameOf(last):'15 × 15';
          turn.textContent=outcome?outcome.side===-1?t('Draw','和棋'):name(outcome.side)+t(' wins','胜'):
            canMove?t('Your turn','请落子'):name(sideToPlay)+t(' to play','走棋');
          stage.textContent=outcome&&e.pos===893?t('Game over','对局结束'):canMove?name(sideToPlay)+t(' · Tap a point',' · 点击交叉点'):
            e?.pos===901?name(1-sideToPlay)+' · '+result(e,t):e?titles.get(e.pos):t('Reading the board…','读取局面…');
          candidates(rows,e,moves);
          draw(moves,rows,e?.point,outcome?.line,canMove);
          a.bench.dataset.ply=moves.length;
          a.bench.dataset.player=canMove?'human':outcome?'finished':'engine';
        }
      };
    }
  });
}
