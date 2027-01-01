// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {grid,square,label,notation} from './board.js?v=mc1';

export const versions=['E0','H1','E2a','ChessSense'];
export const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0';
export const score=x=>x==null?'—':Math.abs(x)>=500000?(x<0?'−':'')+'#'+Math.ceil((1000000-Math.abs(x))/2):signed(x)+' cp';
export const keyOf=v=>['base','king','eval'][v];
export const number=x=>x.toLocaleString('en-US');
export function add(p,file,line,what,out,call,why,attrs={}){
  const op={file,line,what,out,call,why,...attrs};
  p.rows.push(op);return op;
}
const at=(a,v)=>a[v];

// The board here is the actual evaluation input. A search leaf is only
// sampled if the upstream evaluator actually ran under that candidate.
function evaluation(p,leaf,v,t,stack,root=false){
  const fen=leaf.fen,file=keyOf(v),pieces=grid(fen);
  const call=stack.concat('BasicEval::evaluate');
  const put=(line,what,out,why,glow=-1,sub=[])=>add(p,file,line,what,out,call.concat(sub),why,{glow,fen,leaf:!root});
  put(v===2?21:20,t('Start at zero','从零开始'),'0 cp',root?
    t('This extra evaluation shows the starting board before the search. Scores here are always from White’s point of view.','搜索前单独算一次初始局面分。这里的正分始终有利于白方。'):
    t('This is the first actual static evaluation inside this candidate. Later leaves contribute to the return value but are not expanded.','这是这手棋下面第一次实际执行的静态估值，后续叶节点也参与回传，但不在这里展开。'));
  p.rows.at(-1).total=0;
  if(v!==0)put(v===2?22:21,t('Non-pawn material','双方剩余子力'),leaf.phase+' / 2,400',t('Add the values of all knights, bishops, rooks and queens. Above 2,400 the king uses the middlegame table. With only kings and pawns it uses the endgame table.','把双方马、象、车、后的子力相加。大于等于 2,400 时用中局王表，只剩王和兵时用残局王表。'),-1,['game_phase']);
  let subtotal=0;
  for(const [s,m,pos,total] of leaf.pieces){
    const name=label(pieces[s],t)+' · '+square(s);
    if(pieces[s].toLowerCase()==='k'){
      const isMg=leaf.phase>=2400;
      const index=v===0?65:v===1?(isMg?107:110):(isMg?137:140);
      put(index,name,score(pos),v===0?
        t('This version uses a single table for the king, even after the heavy pieces have gone.','这一版始终用同一张表给王打位置分，即使重子都已退场。'):
        t('The king’s square gets a weighted average of two table values, rounded toward zero. The middlegame weight here is ','王的位置分由两张表加权，向零取整。此处的中局权重为 ')+Math.min(leaf.phase,2400)+' / 2,400.',
        s,v===0?['piece_square_value']:['piece_square_value','tapered_king_value']);
    }
    const white=pieces[s]===pieces[s].toUpperCase();
    put(at([25,26,29],v),name,(white?'+':'−')+'('+m+' '+signed(pos)+')',t('Material plus the square bonus. Add White’s pieces, subtract Black’s. Running total ','子力加位置分。白子相加，黑子相减。当前累计 ')+score(total)+'.',s);
    subtotal=total;
    p.rows.at(-1).total=total;
  }
  put(at([31,32,41],v),v===2?t('Bishop pairs','双象奖励'):t('Static score','静态分'),score(leaf.cp),
    (v===2?t('Two or more bishops earn a side 40 cp once. Net bonus for White ','一方有两只或更多象，只奖励一次 40 厘兵。白方净奖励 ')+score(leaf.cp-subtotal)+'. ':'')+
    t('A pawn is worth 100 centipawns (cp). A static evaluation does not include future moves.','一个兵的子力为 100 厘兵（cp）。静态估值只看当前局面。'));
  p.rows.at(-1).total=leaf.cp;
  for(let i=1;i<p.rows.length;i++){
    const op=p.rows[i];
    if(op.file===file&&op.total==null)op.total=p.rows[i-1].total;
  }
}

export function morueTrace(state,v,t){
  const s=state.current,r=state.runs[v],out=[];
  const intro={fen:s.fen,rows:[],d:0,n:0,title:t('Position','局面')};
  evaluation(intro,r?.static||s.static,v,t,[],true);
  out.push(intro);
  if(!r)return out;
  const call=['search','search_with_tt','root'];
  let prev=0;
  for(const [i,c] of r.calls.entries()){
    const p={...c,fen:s.fen,rows:[],count:i+1,title:notation(c.move)};
    const put=(n,l,x,w,extra={})=>add(p,'search',n,l,x,call,w,extra);
    if(c.d!==prev){
      add(p,'search',115,t('Start a deeper search','开始下一层'),c.d+' / '+r.depth,['search','search_with_tt'],t('Every depth restarts at the same position. The previous winner is tried early.','每增加一层都从同一局面重新搜，上一层的首选会被优先考虑。'));
      put(176,t('Legal moves','合法着法'),Object.keys(r.legal).length,t('Reject moves that leave our king in check.','剔除走完后己方王仍然被将军的走法。'));
      prev=c.d;
    }
    put(188,t('Try a move','试走一手'),notation(c.move),t('This is a temporary board inside the search. The played position stays unchanged.','搜索只在临时棋盘上试走，此时实战局面没有改变。'),{fen:r.legal[c.move],after:true});
    let chain=call;
    if(c.leaf){
      for(const [ply,q,remain,a,b,n,line,m,fen] of c.leaf.stack){
        chain=chain.concat(q?'quiescence':'negamax');
        const title=q?t('Resolve exchanges','延伸吃子搜索'):line===269?t('Test a null move','试空着'):t('Enter search','进入搜索');
        add(p,'search',line,title,(m?notation(m)+' · ':'')+'#'+number(n),chain,
          (q?t('At the horizon, continue through captures and replies to check.','达到深度后继续检查吃子和应将。'):
            line===269?t('Temporarily skip a turn to test whether this branch can be pruned.','在搜索中暂时跳过一手，判断这一分支能否提前剪掉。'):
            t('Search from the other side, then negate the returned score.','轮到对方行棋，从对方角度搜索，再把回传分数取反。'))+
          t(' Ply ',' 距起点 ')+ply+t(' · remaining depth ',' 手，剩余深度 ')+remain+t(' · window ','，窗口 ')+
          '['+(a===-1e9?'−∞':a)+', '+(b===1e9?'∞':b)+']',{fen,leaf:true,last:m,atNode:n});
      }
      const ev=chain.concat('evaluate_side_to_move');
      add(p,'search',450,t('Evaluate this board','给当前局面打分'),t('First leaf','首个估值点'),ev,
        t('The first evaluated board need not be the line that finally sets the score.','第一处估值不一定决定最终分数。'),{fen:c.leaf.fen,leaf:true});
      evaluation(p,c.leaf,v,t,ev);
      const white=c.leaf.fen.split(' ')[1]==='w';
      add(p,'search',white?452:453,t('Side to move','行棋方视角'),score(c.leaf.cp*(white?1:-1)),ev,
        t('White keeps the sign. Black reverses it. The recursive search compares values for the player about to move.','白方沿用原符号，黑方取反，递归搜索按当前行棋方的视角比较分值。'),{fen:c.leaf.fen,leaf:true});
    }
    put(191,t('Return to root','回到根局面'),number(c.nodes)+t(' nodes',' 个节点'),t('Static evaluations in this branch · ','该分支内实际调用静态估值 ')+number(c.evals)+t('. Only the first is expanded.',' 次，只展开第一次。'));
    put(195,t('Compare with the leader','比较当前首选'),(c.better?'':'≤ ')+score(c.score),
      c.better?t('The returned value sets a new best. It is measured from the root player’s side.','回传结果刷新了当前最佳分数。它以起始行棋方为准。'):
      t('This move could not beat the incumbent. Pruning may give only an upper bound.','这一手未能超过当前首选。发生剪枝时，回传分数可能只是上界。'));
    if(c.better)put(200,t('Update the best move','更新首选'),notation(c.best),t('Replace the leader only on a strict improvement. Equal returns keep the first move.','严格改善才会替换首选，平分时保留先搜到的一手。'));
    if(r.calls[i+1]?.d!==c.d){
      put(207,t('Cache the winner','缓存这一层的首选'),score(c.high),t('The next depth can try this move first.','下一层可以先试这手棋。'));
      add(p,'search',117,t('Complete this depth','完成这一层'),notation(c.best),['search','search_with_tt'],t('Only a complete depth can replace the previous result.','只有搜完一整层，才会替换上一层的结果。'));
    }
    for(const op of p.rows){
      if(op.file==='search'&&!op.fen&&(op.line>=191||op.line===117))op.returned=true;
    }
    out.push(p);
  }
  const end={d:r.depth,n:r.nodes,best:r.best,high:r.score,fen:s.fen,rows:[],title:t('Decision','决策'),end:true};
  const why=t('The side to move gets the winner from the deepest completed search. The comparison uses a fresh table and the same position for every version.','轮到行棋的一方采用最深完整搜索的首选。每版都从同一局面和空缓存开始。');
  add(end,'search',151,t('Return the move','返回着法'),notation(r.best),['search','search_with_tt'],why);
  add(end,'search',152,t('Search score','搜索分'),score(r.score),['search','search_with_tt'],t('Score for the side that is about to move. “#” indicates a forced mate.','从行棋方看搜索结果。“#”表示可强制将死。'));
  add(end,'search',154,t('Nodes visited','访问节点'),number(r.nodes),['search','search_with_tt'],t('Nodes include quiescence and all completed depths. Each node records a search visit.','节点数包括延伸搜索及所有已完成的深度，用于描述实际计算量。'));
  out.push(end);
  return out;
}
