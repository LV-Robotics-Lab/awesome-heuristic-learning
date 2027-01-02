import {nameOf} from './game.js';

export function guide(t){
  return [
    [893,t('Read the board','读取局面'),t('Black starts. Each entry in moves is a cell from 0 at A15 to 224 at O1. The player keeps the subtree below matching replies.','黑先。moves 按先后记录落子，从左上 A15 的 0 到右下 O1 的 224。棋手会沿已有棋路复用搜索子树。')],
    [908,t('Look for a finish','寻找胜着'),t('Test for five in a row. An open four also works if the opponent cannot finish first. A line of six or more wins under freestyle rules.','先查能否成五。如果对手下一手无法获胜，活四也足以锁定胜局。自由规则中长连也算赢。')],
    [910,t('Take the first winning point','取第一个胜点'),t('The first set bit determines the move. This branch spends no tree simulations.','选取位掩码中的第一个点。这条分支不消耗树搜索次数。')],
    [911,t('Check their threats','检查对手威胁'),t('Test the same four line directions for a finishing move by the other side.','在横、竖和两条斜线上检查对手是否能一手成五。')],
    [913,t('Block the first threat','堵第一处威胁'),t('Play on the first opponent finish. Multiple threats may make the loss unavoidable.','占住对手第一个成五点。有多处威胁时仍可能输棋。')],
    [915,t('Search forcing fours','连续冲四搜索'),t('VCF looks for a sequence of fours that forces replies. A negative result means the bounded solver did not find one.','VCF 尝试连续冲四，迫使对方逐手防守。负值表示在预算内没找到解。')],
    [917,t('Use the VCF move','按连续冲四落子'),t('A forcing line takes priority over the statistical search.','找到连续冲四杀法后，直接选择其第一手。')],
    [919,t('Search mixed threats','连续威胁搜索'),t('VCT also considers threes to find a forcing combination. This has its own work limit.','VCT 还考虑活三等威胁，在独立的预算内寻找杀法。')],
    [921,t('Use the VCT move','按连续威胁落子'),t('The threat solver has a move, so tree sampling is skipped.','威胁求解器已找到落点，跳过树采样。')],
    [925,t('Evaluate the position','评估局面'),t('The pilot reads learned pattern tables from tables.json. Its initial value estimates the position from the side to move.','棋手读取 tables.json 中学到的棋型表，从当前走棋方视角计算局面初值。')],
    [748,t('Only one defense','唯一防守'),t('When only one reply avoids immediate loss, it receives the entire prior.','若仅一手能避免立即输棋，就把先验权重全部分给它。')],
    [766,t('Weight the candidates','计算先验权重'),t('Normalize pattern weights across candidate points. The percentage is search priority, not win probability.','归一化候选点的棋型权重。百分比表示搜索优先度，不代表胜率。')],
    [800,t('Select a branch','选择搜索分支'),t('The first root choice combines exploitation and exploration. The outlined point is the branch being tried.','记录本轮第一次从根节点选分支，兼顾当前估值与探索。圈线标出正在尝试的棋点。')],
    [868,t('Update the root','回传根节点'),t('Sampled after ordinary backups at 1, 8, 32, 128, 512, 2048 and 8192 simulations. N counts visits and Q is their mean value. The outline marks the latest sampled branch.','在第 1、8、32、128、512、2048、8192 次模拟常规回传后采样。N 是访问次数，Q 是平均估值。圈线标出刚回传的分支。')],
    [873,t('Count simulations','统计本手模拟'),t('The budget is a ceiling. The engine can stop early. Reused visits count toward N but do not count as new simulations.','预算是上限，搜索可提前结束。复用的访问计入 N，不计入本手新增模拟。')],
    [931,t('No child yet','还没有子节点'),t('If no child has been visited, take the first candidate or the first free cell.','尚未访问任何子节点时，取首个候选或首个空点。')],
    [935,t('Use a proven win','取已证实胜着'),t('A solved losing child for the opponent gives the current player a winning move.','若子节点对对手而言必败，当前棋手就找到了胜着。')],
    [937,t('Compare visits','比较访问次数'),t('Among viable moves, prefer the largest N. Break ties by Q and then original order. The player checks the reply before accepting.','排除已证败点，优先取 N 最大的点，同分按 Q、原顺序决定。落子前还会核查对手的应手。')],
    [942,t('Reject a losing move','剔除败着'),t('A counterattack refutes the leader. Its Q becomes the loss sentinel and the engine may search again.','对手有反杀，领先点被标为必败，棋手可能继续搜索。')],
    [949,t('Win after another search','再搜索找到胜着'),t('After rejecting an earlier choice, the resumed search finds a winning continuation.','剔除原候选后，再次搜索找到了制胜后续。')],
    [950,t('Return the candidate','返回候选点'),t('Pass the final root choice to the legal-move guard.','把根节点最终选择交给外层做合法性检查。')],
    [901,t('Place the stone','正式落子'),t('The browser places the returned stone after the player checks legality. The copper dot marks the last move.','棋手检查落点合法后，浏览器按返回值落子。橙点标记最后一手。')]
  ];
}

export function result(e,t){
  if(e.pos===893)return t('Stones ','棋子 ')+e.moves.length;
  if(e.hits)return e.hits.map(nameOf).join(' · ')||t('None','无');
  if(e.score!=null)return 'V = '+e.score.toFixed(3);
  const point=e.point==null?'':e.point<0?t('No line','未找到'):nameOf(e.point);
  if(e.used!=null)return [point,e.used+t(' sims',' 次模拟')].filter(Boolean).join(' · ');
  return point||e.rows.length+t(' candidates',' 个候选');
}
