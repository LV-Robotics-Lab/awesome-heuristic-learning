// JavaScript adaptation of the two published rules. See NOTICE.txt.
import {funsearch, eoh, stream} from './source.js';
export {stream};
export const capacity = 150;
export const rules = {
  funsearch: {
    raw: funsearch,
    source: 'https://github.com/google-deepmind/funsearch/blob/cc53f274237d7ab05c19df939edbc1f9616a7c19/bin_packing/bin_packing.ipynb',
    lines: [
      'x = items[i]',
      'ids = flatnonzero(free >= x)',
      'gap = free[ids] - x',
      'cut = [2,3,5,7,9,12,15,21]',
      'pts = [4,3,2,1,.90,.95,.97,.98,.99]',
      'score = take(pts, searchsorted(cut, gap))',
      'j = ids[argmax(score)]',
      'free[j] -= x',
    ],
  },
  eoh: {
    raw: eoh,
    source: 'https://github.com/FeiLiu36/EoH/blob/472545785c936dcfc863d2bc0d6109cf23c7ce62/examples/bp_online/evaluation/heuristic_original_EoH_paper.py',
    lines: [
      'x = items[i]',
      'ids = flatnonzero(free >= x)',
      'b = free[ids]',
      'gap = b - x',
      'e = exp(gap)',
      'comb = (1 - gap/b) * sqrt(gap)',
      'bonus = where(gap > 3*x, .8, .3)',
      'score = b / ((e + .7)*e) + (comb + bonus)',
      'j = ids[argmax(score)]',
      'free[j] -= x',
    ],
  },
};

export function start(id) {
  if (!Object.hasOwn(rules,id)) throw new Error('Unknown bin scoring rule');
  return {
    id, count:0, bins:0, total:0, revision:0,
    free: new Array(stream.length).fill(capacity),
    items: Array.from({length:stream.length}, () => []),
    input:0, selected:null, ranked:null, placed:false,
  };
}

// In the notebook all 500 bins exist from the start. Ties are resolved in
// the original index order, including ties involving unused bins.
export function* step(s) {
  if (s.count === stream.length) return true;
  const trace = (line,value) => { s.revision++; return {line,value:String(value)}; };
  const x = stream[s.count];
  s.input=s.count; s.selected=null; s.ranked=null; s.placed=false;
  yield trace(0,x);
  const ids=[];
  for (let j=0;j<s.free.length;j++) if (s.free[j]>=x) ids.push(j);
  yield trace(1,ids.length);
  let score, line;
  if (s.id==='funsearch') {
    const gap=ids.map(j=>s.free[j]-x);
    yield trace(2,'min '+Math.min(...gap));
    // The notebook returns 0.98 in all three bands ending at 18, 20 and 21.
    const cut=[2,3,5,7,9,12,15,21];
    yield trace(3,cut.length);
    const pts=[4,3,2,1,.9,.95,.97,.98,.99];
    yield trace(4,pts.length);
    score=gap.map(d=>{
      const k=cut.findIndex(limit=>d<=limit);
      return pts[k<0 ? cut.length : k];
    });
    line=5;
  } else {
    const b=ids.map(j=>s.free[j]);
    yield trace(2,'b[0] = '+b[0]);
    const gap=b.map(n=>n-x);
    yield trace(3,'min '+Math.min(...gap));
    const e=gap.map(Math.exp);
    yield trace(4,'e[0] '+e[0].toExponential(2));
    const comb=gap.map((d,i)=>(1-d/b[i])*Math.sqrt(d));
    yield trace(5,'max '+Math.max(...comb).toFixed(3));
    const bonus=gap.map(d=>d>3*x?.8:.3);
    yield trace(6,'[0] '+bonus[0]);
    score=b.map((n,i)=>n/((e[i]+.7)*e[i])+(comb[i]+bonus[i]));
    line=7;
  }
  s.ranked=[];
  ids.forEach((j,k)=>{s.ranked[j]=score[k]});
  const peak=Math.max(...score);
  yield trace(line,'max '+peak.toFixed(3));
  const j=ids[score.indexOf(peak)];
  s.selected=j;
  yield trace(line+1,'j = '+j);
  if (s.free[j]===capacity) s.bins++;
  s.free[j]-=x;
  s.items[j].push(x);
  s.total+=x; s.count++; s.placed=true;
  yield trace(line+2,'free['+j+'] = '+s.free[j]);
  return s.count===stream.length;
}

export function seek(id,n) {
  const state=start(id);
  const end=Math.min(stream.length,Math.max(0,Math.floor(n)));
  while (state.count<end) for (const _ of step(state)) { /* recompute in order */ }
  return state;
}
