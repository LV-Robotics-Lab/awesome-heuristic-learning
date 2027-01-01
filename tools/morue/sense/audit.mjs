// SPDX-License-Identifier: GPL-3.0-only
// Compare identical FENs in either a Node.js worker or a Chromium module worker.
import {tableProbe} from './weights.mjs';

export function audit(search, reference, progress = () => {}, collect = true, table) {
  const probe = collect && tableProbe(table);
  const check = (condition, text) => { if (!condition) throw Error(text); };
  const summary = {positions:reference.positions, fenSHA:reference.fenSHA, count:reference.rows.length,
    trace:collect, limits:{}, mismatches:[], samples:[]};
  let index = 0;
  const coverage = new Set();
  for (const [fen, raw, ...targets] of reference.rows) {
    ++index;
    for (const [j, limit] of reference.limits.entries()) {
      const stats = summary.limits[limit] ??= {matched:0, nodes:0, evals:0, choices:0, leaves:0,
        noLeaf:0, split:0, lazy:0, mate:0, root:0, upper:0, lower:0, exact:0, interrupted:0,
        incomplete:0, stages:{1248:0,1264:0,1286:0}, lines:{}, maxPath:0, tableChecks:0};
      const tag = index + '/' + limit;
      const got = search(fen,limit,collect);
      const actual = [got.best,got.depth,got.nodes,got.kind,got.score];
      const expected = targets[j];
      if (actual.every((x,k) => x === expected[k])) ++stats.matched;
      else if (summary.mismatches.length < 20) summary.mismatches.push({index,limit,expected,actual});
      stats.nodes += got.nodes;
      stats.mate += Number(got.kind === 'mate');
      if (!collect) {
        check(!got.calls.length && !got.root && !got.interrupted, tag + ' disabled');
        continue;
      }
      stats.evals += got.evals;
      stats.choices += got.calls.length;
      if (got.completedDepth !== got.depth) ++stats.incomplete;
      if (got.interrupted) ++stats.interrupted;
      const inspect = e => {
        // Check every traced opening. For leaf samples also cover one whole search per 100 FENs.
        if (!e.path.length || index%100===1 || reference.rows.length<100) {
          const v = probe(e.fen);
          check(v.base===e.base && v.phase===e.phase && v.square.every((q,j)=>e.square[j]===q),tag+' weights');
          ++stats.tableChecks;
        }
        if (e.lazy) ++stats.lazy;
        stats.maxPath = Math.max(e.path.length,stats.maxPath);
        stats.lines[e.line] = (stats.lines[e.line] || 0) + 1;
        check([629,786,799,1452,1488,1497].includes(e.line), tag + ' source');
        const point = (mg,eg) => e.base + Math.trunc((mg*e.phase + eg*(24-e.phase))/384);
        const m = e.square[0]+e.material[0]+e.pawn[0], g = e.square[1]+e.material[1]+e.pawn[1];
        check(e.fast===point(m,g) && e.lazy===(Math.abs(e.fast)>1200),tag + ' early exit');
        check(e.mg===m+e.piece[0] && e.eg===g+e.piece[1],tag + ' sum');
        check(!e.lazy || e.piece.every(c => c===0),tag + ' skipped piece');
        check(e.phase>=0 && e.phase<=24 && e.v===point(e.mg,e.eg),tag + ' blend');
        check(e.raw===Math.max(-9000,Math.min(9000,e.v*(e.stm==='w'?2:-2))), tag+' side');
        check(e.scaled===Math.trunc((e.raw+28)*(100-e.rule50)/100),tag + ' clock');
        check(e.cp===Math.trunc(e.scaled*100/208),tag + ' score');
        check(e.i>=1 && e.i<=got.evals && e.n<=got.nodes,tag + ' sample index');
      };
      if (got.root) {
        check(got.root.raw===raw && !got.root.path.length,tag+' root');
        inspect(got.root);
        ++stats.root;
      } else check(raw===null,tag + ' missing root');
      let n = 0, previous;
      for (const c of got.interrupted ? [...got.calls,got.interrupted] : got.calls) {
        check(c.n === n+c.nodes && c.n<=got.nodes, tag + ' nodes');
        if (c.order>1) check(previous.d===c.d && previous.order+1===c.order,tag+' order');
        if (c.raw!=null) {
          check(c.tests.at(-1)?.raw===c.raw,tag + ' return value');
          check(c.better===(c.order===1 || c.raw>c.alphaRaw),tag + ' accepted');
          check(c.best===(c.better?c.move:previous.best),tag+' best');
          ++stats[c.bound];
        }
        if (c.tests.length > 1) ++stats.split;
        for (const t of c.tests) {
          check(t.n>n && t.n<=c.n && t.evals<=got.evals && t.line in stats.stages,tag + ' stage');
          ++stats.stages[t.line];
        }
        if (c.leaf) {
          check(c.evals>=1 && c.leaf.path[0]===c.move && c.leaf.n>n && c.leaf.n<=c.n,tag + ' path');
          inspect(c.leaf);
          ++stats.leaves;
          const marker = [limit,c.leaf.line,c.leaf.lazy,c.leaf.path.length>1].join('/');
          if (!coverage.has(marker)) {
            coverage.add(marker);
            summary.samples.push({index,limit,move:c.move,leaf:c.leaf});
          }
        } else {
          ++stats.noLeaf;
          check(!c.evals,tag + ' unobserved eval');
        }
        n = c.n;
        previous = c;
      }
      check(n===got.nodes,tag+' final nodes');
      if (limit<20000) {
        check(got.calls.at(-1)?.best===got.best && got.calls.at(-1).highRaw===got.raw,tag+' final decision');
      }
    }
    if (index%100===0 || index===summary.count) progress(index,summary.mismatches.length);
  }
  return summary;
}
