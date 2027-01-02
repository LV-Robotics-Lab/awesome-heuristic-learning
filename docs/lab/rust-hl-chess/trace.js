// Source locations refer to the unmodified upstream files bundled in source.gz.
import {square,notation} from '../morue/board.js?v=mc1';

export const rev='e369ce772e96e4660c85fe4e06884b119f4f8ee4';
export const repo='https://github.com/realwaynesun/chess-heuristic-bot';
export const presets=t=>[
  ['blockade',t('Stop the pawn','拦截通路兵')],
  ['race',t('Promotion race','兵王赛跑')],
  ['start',t('New game','标准开局')],
  ['active',t('Active king','积极的王')],
  ['passive',t('Distant king','远离的王')],
  ['rooks',t('Two rooks each','双方双车')],
  ['traded',t('After the trade','兑车后')],
  ['knight',t('Distant knight','远离的马')],
  ['split',t('Split passers','分翼通路兵')],
  ['promotion',t('Promote now','立即升变')]
];
export const cp=n=>Math.abs(n)>29800?(n<0?'−':'')+'#'+Math.ceil((30000-Math.abs(n))/2):
   (Math.abs(n)<.005?'0':(n>0?'+':'−')+Number(Math.abs(n).toFixed(2)));
export const score=n=>cp(n)+(Math.abs(n)>29800?'':' cp');
export const side=(t,c)=>c==='w'?t('White','白方'):t('Black','黑方');
export const result=(t,r)=>r.status===1?t('White wins','白胜'):r.status===2?t('Black wins','黑胜'):
  r.repetition?t('Threefold draw','三次重复和棋'):r.status===3?t('Draw','和棋'):'';

function describeRule(t,line,sq,dest){
  const p=sq<64?square(sq):'',target=dest<64?square(dest):'';
  return ({
    621:[t('Uncatchable pawn','无法赶上的兵'),t(`Even with the side to move accounted for, the enemy king cannot reach ${target} before the pawn on ${p}.`,
        `计入先后手后，敌王也赶不上 ${p} 的兵到达 ${target}。`)],
    628:[t('Clear path','前进路线畅通'),t(`${p} can advance to ${target}. A higher rank earns a larger bonus as pieces leave the board.`,
        `${p} 可推进到 ${target}。兵越靠近底线、剩余子力越少，加分越多。`)],
    630:[t('Blockade','封锁'),t(`An opponent occupies ${target} and blocks the pawn on ${p}. The penalty is 35% of its clear-path bonus.`,
        `敌子占住 ${target}，拦下 ${p} 的兵。扣分为畅通奖励的 35%。`)],
    636:[t('King distance','王的距离'),t(`Compare both kings’ distances to ${target}, the square ahead of ${p}. A king can move diagonally.`,
        `比较两王距 ${p} 兵前方 ${target} 的步数。王可以斜走。`)],
    646:[t('Distant knight','远离的马'),t(`The knight on ${target} is at least four king steps from the square in front of ${p}.`,
        `${target} 的马距 ${p} 的兵前格至少四个王步。`)],
    668:[t('Separated passers','分翼通路兵'),t('Two passed pawns stand at least three files apart. The king has a longer trip to cover both.',
        '两枚通路兵相距至少三列，王更难同时看守。')],
    671:[t('Outside passer','远方通路兵'),t('The nearest opposing pawn stands at least three files away from this passed pawn.',
        '这枚通路兵距最近的敌兵至少三列。')],
    682:[t('Material advantage','子力优势'),t('A material lead of at least 80 cp gains weight as pieces are exchanged.',
        '子力领先达到 80 厘兵时，兑子越多，这项奖励越大。')],
    685:[t('Pawnless ending','无兵残局'),t('Without pawns a small material advantage can be hard to convert. The engine discounts that lead.',
        '领先方已无兵，细微子力优势可能难以兑现，程序调低这一优势。')],
    706:[t('Loose pawns','无保护兵'),t('Count pawns under attack without a defender. Equal counts cancel.',
        '统计两边受攻击且无保护的兵，数量相同则抵消。')]
  })[line];
}

// Static inspections are explicit bridge calls. Search rows come only from
// root returns inside the engine and preserve retries and fail-soft bounds.
export function trace(t,r,candidate){
  const rows=[],post=candidate?.post||r.initial,turn=r.initial.fen.split(' ')[1],
    base='src/eval.rs', search='src/search.rs', call='analyze', inspect=[call,'inspect'],
    detector=inspect.concat('evaluate_hl_detectors_white_pov'),
    path=[call,'search_configured','WorkerCtx::run'];
  const put=(file,line,stack,name,out,why,extra={})=>rows.push({file,line,stack,name,out,why,
    u:candidate?.u||'',post,fen:post.fen,kind:'eval',nodes:null,hl:0,...extra});
  if(candidate)put('bridge.rs',130,[call,'Position::make_move'],t('Try ','尝试 ')+candidate.san,notation(candidate.u),
    t('This temporary move changes the inspection board. It leaves the game history untouched.','在分析棋盘上尝试这一着，对局记录不变。'));
  put(base,541,inspect.concat('evaluate_classical_white_pov'),t('Classical score','古典估值'),score(post.base),
    t('The engine blends middlegame and endgame scores. Open Weights for the active terms of its 824-feature linear model.',
      '按棋局阶段混合中局和残局分数。打开权重可查看 824 维线性模型中生效的各项。'));
  for(const [line,delta,hl,sq,dest] of post.rules){
    const [name,why]=describeRule(t,line,sq,dest);
    put(base,line,detector,name+(sq<64?' · '+square(sq):''),score(delta),why,{glow:sq<64?sq:-1,dest,hl});
  }
  put(base,709,detector,t('Rule total','规则合计'),score(post.hl),
    t('Add the triggered rules to the classical score. Positive values favor White. 100 cp is about one pawn.',
      '把触发规则的加减分并入古典估值。正数对白方有利，100 厘兵约等于一枚兵。'),{hl:post.hl});
  if(candidate||r.status)return rows;
  put('src/position.rs',813,[call,'Position::gen_legal_moves'],t('Legal moves','合法着法'),String(r.legal.length),
    t('The engine tries each move and rejects moves that leave its king in check. Use the move menu to inspect a candidate.',
      '逐一试走，排除让己方王被将军的着法。用候选菜单查看每步的规则分。'),{hl:post.hl});
  if(!r.search)return rows;
  const sign=turn==='w'?1:-1;
  for(const [line,d,u,sc,a,b,nodes,evals] of r.search.steps){
    const done=line===832, low=sc<=a, high=sc>=b;
    const op=(low||high)&&!done?((low===(turn==='w'))?'≤ ':'≥ '):'';
    const p=r.byMove[u];
    const name=done?t('Best at depth ','当前最优 · 深度 ')+d:(({620:'TT',704:'PVS',715:t('Probe','探测'),717:t('Full depth','恢复深度'),720:t('Re-search','重新搜索')})[line])+' · '+p.san;
    const why=done?t(`Depth ${d} favors ${p.san}. The search has called the evaluator ${evals} times.`,
      `深度 ${d} 选择 ${p.san}。搜索已调用估值函数 ${evals} 次。`):line===620?
      t('The transposition table supplied this move first. The returned score reflects the opposing replies.',
        '先尝试置换表中保存的走法。返回的分数考虑了对手应对。'):
      line===715?t('The probe uses a one-centipawn window. A promising result can trigger a deeper or wider search.',
        '先用一厘兵的窄窗口试探，结果有希望时再加深或扩大搜索范围。'):
      line===717?t('The reduced-depth probe improved on the current choice. Try the same narrow window at full depth.',
        '浅层试探优于当前选项，恢复完整深度后以同样的窄窗口再试。'):
      line===720?t('The probe improved the score. Search this move again with a wider window.',
        '试探提高了分数，因此用更宽的窗口重新搜索此着。'):
      (low||high)?t('A bound is enough to prune this branch or widen the search window. This is a limit on the score.',
        '返回上下界即可剪枝或扩大搜索窗口。这里的分数只表示界限。'):
        t('The orange arrow marks the move just searched. The score includes replies and is shown from White’s side.',
          '橙色箭头标记刚搜索的着法。分数考虑了后续应对，以白方视角显示。');
    put(search,line,done?path:path.concat('pvs'),name,op+score(sc*sign),why,
        {u,post:p.post,nodes,evals,d,hl:p.post.hl,kind:done?'depth':'root',bound:op,sc:sc*sign});
  }
  const s=r.search,p=r.byMove[s.best];
  put(search,1054,[call,'search_configured'],t('Selected move','最终选择'),p.san,
    t('The green arrow is the chosen move. Play advances the local game. A new position starts a fresh search.',
      '绿色箭头标记选中的走法。播放会落子，并在新局面重新搜索。'),
    {u:p.u,post:p.post,hl:p.post.hl,kind:'choice',nodes:s.nodes,d:s.depth,sc:s.score*sign});
  return rows;
}
