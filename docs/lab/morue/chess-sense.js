// AGPL-3.0-only · LV Robotics Lab, 2027-01-01. Linked engine © ChessSense / Stockfish authors (GPLv3).
import {number,add,signed} from './trace.js?v=mc1';
import {notation} from './board.js?v=mc1';

export const senseScore=(x,k)=>x==null?'—':k==='mate'?(x<0?'−':'')+'#'+Math.abs(x):signed(x)+' cp';
const duo=a=>a.map(signed).join(' / ');
const windowValue=x=>x>=32001?'+∞':x<=-32001?'−∞':signed(x);
const pathName=s=>s==='0000'?'∅':s;
const root=['Thread::search','search<PV>'];

function expand(p,s,t){
  const first=s.path.length>0;
  const l=s.path.at(-1),m=l&&l!=='0000'?l:'';
  const attrs={fen:s.fen,leaf:first,last:m,atNode:s.n,probe:s};
  const call=first?[...root,s.path.map(pathName).join(' → '),s.line>1400?'qsearch':'search']:root;
  const put=(file,line,what,out,stack,why)=>add(p,file,line,what,out,stack,why,attrs);
  put('search.cpp',s.line,t('Static evaluation','静态估值'),first?'#'+number(s.i):t('Start','起点'),call,first?
    t('First position evaluated in this branch. Moves from the root · ','本分支第一次实际估值的局面。从根局面走过 ')+s.path.map(pathName).join(' → ')+(s.path.includes('0000')?t(' · ∅ means a search-only null move.',' · ∅ 表示搜索时暂时跳过一手。'):''):
    t('The search starts from this board. Compare the initial evaluation with the score after the engine tries replies.','从当前棋盘开始。可以比较初始估值与搜索应对后的分数。'));
  const hook=[...call,'Eval::evaluate'],raw=[...hook,'raw_eval'],ev=[...raw,'cs_evaluate'];
  put('hook.cpp',22,t('Piece bitboards','棋子位图'),'2 × 6',raw,t('Each color has six 64-bit masks. A set bit marks a piece on the corresponding square.','每方各有六个 64 位位图，每个置位的比特对应一个棋子所在的格子。'));
  put('hook.cpp',23,t('Player to move','行棋方'),s.stm==='w'?t('White','白'):t('Black','黑'),raw,t('Base material and table sums use White’s point of view. The evaluator switches perspective on return.','子力和查表值都从白方视角累加，返回时再换成行棋方视角。'));
  const part=t('The pair of values gives middlegame and endgame contributions in sixteenths of an internal unit. ','两列依次是中局、残局的贡献，单位是引擎内部分值的十六分之一。');
  put('eval.cpp',151,t('Squares and pairs','棋子位置与组合'),duo(s.square),[...ev,'cache.update'],part+t('Select Weights to inspect the exact table cells active on this board.','点「权重」查看当前局面用到的位置表和组合表。'));
  put('eval.cpp',152,t('Material','子力'),signed(s.base),[...ev,'material_entry'],t('Base values in internal units · pawn 200, knight or bishop 600, rook 1,000 and queen 1,800. The material adjustment is ','引擎内部子力为兵 200、马或象 600、车 1,000、后 1,800。子力调整项为 ')+duo(s.material)+' (× 1/16).');
  put('eval.cpp',153,t('Pawn structure','兵形'),duo(s.pawn),[...ev,'pawn_entry'],part+t('Only the pawn configuration changes this contribution.','这项取决于兵的分布。'));
  put('eval.cpp',155,t('Quick evaluation','快速估值'),signed(s.fast),ev,t('The middlegame fraction is ','中局权重为 ')+s.phase+'/24'+t('. The other fraction weights the endgame table.','，剩余权重分给残局表。'));
  put('eval.cpp',156,t('Skip detail?','跳过细算吗'),s.lazy?t('Yes','是'):t('No','否'),ev,t('Skip the piece activity terms if the magnitude exceeds 1,200.','快速估值的绝对值大于 1,200 时，跳过棋子活动性等细项。'));
  if(!s.lazy){
    put('eval.cpp',157,t('Piece activity','棋子活动性'),duo(s.piece),[...ev,'piece_part'],part+t('The engine adds these terms only when the quick test permits it.','只有通过快速筛选才加入这些细项。'));
    put('eval.cpp',158,t('Blend by phase','按阶段加权'),signed(s.v),ev,t('Truncate the fraction toward zero. ','除法向零取整。')+s.base+' + ('+s.mg+' × '+s.phase+' + '+s.eg+' × '+(24-s.phase)+') / 384');
  }
  put('eval.cpp',147,t('Double and limit','翻倍并限幅'),signed(s.raw),[...ev,'output'],t('Sign for the side to move, scale by 2 and clip at ±9,000.','按行棋方调整符号，乘二后限幅到 ±9,000。'));
  put('hook.cpp',38,t('Move bonus','先手加分'),signed(s.raw+s.tempo),hook,t('Stockfish adds 28 internal units for the player who moves next.','Stockfish 给当前行棋方再加 28 个内部单位。'));
  put('hook.cpp',39,t('Fifty-move clock','五十回合计数'),signed(s.scaled),hook,t('Multiply by ','乘以 ')+(100-s.rule50)+'/100'+t(' for the current half-move count. The resulting score in centipawns is ',' 以计入距上次吃子或兵移动的半回合数。折算为 ')+senseScore(s.cp)+t('.','。'));
  p.rows.at(-1).total=s.cp;
}
export function senseTrace(state,v,t){
  const s=state.current,r=state.runs[v],out=[];
  const intro={fen:s.fen,d:0,n:0,title:t('Position','局面'),rows:[]};
  out.push(intro);
  add(intro,'board/mod.rs',170,t('Legal moves','合法着法'),Object.keys(s.legal).length,['Board::generate_legal_moves'],
    t('The shared Morue board checks moves and enforces game rules. ChessSense uses Stockfish’s own move generator inside its search.','共用棋盘由 Morue 生成合法着法并检查对局规则。ChessSense 搜索内部使用 Stockfish 原生走法生成器。'));
  if(!r)return out;
  if(r.root)expand(intro,r.root,t);
  const rows=r.interrupted?[...r.calls,r.interrupted]:r.calls;
  for(const [i,c] of rows.entries()){
    const p={...c,fen:s.fen,rows:[],count:i+1,title:notation(c.move)};
    const put=(line,what,value,why,attrs={})=>add(p,'search.cpp',line,what,value,root,why,attrs);
    const interrupted=c.bound==='interrupted';
    const window='['+windowValue(c.alphaRaw)+', '+windowValue(c.betaRaw)+']';
    put(998,t('Candidate','候选着法'),'#'+c.order+' · '+window,t('Raw search limits before this move. One centipawn is 2.08 internal units. Integer rounding for display can hide a difference.','这是试走前的原始搜索窗口。1 厘兵等于 2.08 个内部单位，显示为整数时可能掩盖差异。'),{atNode:c.n-c.nodes});
    put(1157,t('Try a move','试走一手'),notation(c.move),
      t('Stockfish makes this temporary move. The board now shows the position after it.','Stockfish 搜索时暂时落下这一手，棋盘显示走完后的局面。'),
      {fen:s.legal[c.move],after:true,atNode:c.n-c.nodes+1});
    if(c.leaf)expand(p,c.leaf,t);
    for(const test of c.tests){
      const [title,why]=test.line===1248?[t('Reduced search','减深试探'),t('Probe a later move at reduced depth. Test whether it can exceed the current bound.','对排序靠后的着法，先减小搜索深度，看它能否超过当前下界。')]:
        test.line===1264?[t('Narrow search','窄窗复搜'),t('Search to the requested depth with a one-unit window.','按要求的深度，用宽度为一个内部单位的窗口复搜。')]:
        [t('Full window','完整窗口'),t('Search the principal variation with the current window.','使用当前完整窗口搜索主变化。')];
      const desc=test.raw==null?t('Stopped inside this call. Its value was discarded.','这次调用中途停止，程序丢弃了返回值。'):
        why+' '+t('Child depth ','子节点深度 ')+test.depth+' · α '+windowValue(c.alphaRaw)+' · β '+windowValue(c.betaRaw)+' · '+number(test.n)+t(' nodes',' 节点');
      put(test.line,title,test.raw==null?'—':signed(test.raw)+' · '+senseScore(test.score,test.kind),desc,
        {fen:s.legal[c.move],after:true,atNode:test.n,attempt:test});
    }
    put(1290,t('Restore the position','回到根局面'),number(c.nodes)+t(' nodes',' 个节点'),
      t('All searches of this move used ','该候选的各次搜索共调用静态估值 ')+number(c.evals)+t(' static evaluations. Only the first is expanded here.',' 次。面板只展开第一次。'),{returned:true});
    if(interrupted){
      put(1298,t('Budget reached','预算耗尽'),t('Interrupted','已中断'),
        t('The engine checks its budget at intervals. It stopped before accepting a value for this candidate. Its partial score is discarded.','引擎间歇检查预算。这一手没算完，部分结果被丢弃。'),{returned:true});
    }else{
      const limits=c.bound==='lower'?'≥ ':c.bound==='upper'?'≤ ':'';
      const title=c.better?t('Keep this move','保留这一手'):t('Keep the leader','保留原首选');
      const why=t('The first move sets a baseline. Later moves must beat α in raw units. ','第一手建立基线。后续各手要用原始分值超过 α。')+
        signed(c.raw)+(c.raw>c.alphaRaw?' > ':c.raw===c.alphaRaw?' = ':' < ')+windowValue(c.alphaRaw)+' · '+(c.best?notation(c.best):'—');
      put(1307,title,limits+senseScore(c.score,c.kind),why,{returned:true});
      if(c.better)put(1309,t('Record score','记录分值'),signed(c.raw),why,{returned:true});
    }
    out.push(p);
  }
  const end={d:r.depth,n:r.nodes,rows:[],best:r.best,fen:s.fen,title:t('Decision','决策'),end:true};
  const scope=t('Last full depth ','最后完整深度 ')+r.completedDepth+t(' · UCI depth ',' · UCI 报告深度 ')+r.depth+' · '+number(r.nodes)+t(' nodes',' 个节点');
  add(end,'search.cpp',484,t('Completed depth','完整深度'),r.completedDepth,['Thread::search'],scope);
  if(r.kind)add(end,'uci.cpp',r.kind==='mate'?301:299,t('Last UCI score','最近一次报告分'),senseScore(r.score,r.kind),['UCI::pv','UCI::value'],
    scope+t('. A centipawn score truncates the reported internal value × 100 / 208 toward zero.','. 厘兵分由引擎原值乘以 100 再除以 208，向零取整。'));
  add(end,'search.cpp',278,t('Return the move','返回着法'),notation(r.best),['MainThread::search'],scope);
  out.push(end);return out;
}
