// Freelestyle Gomoku. The player numbers empty intersections row by row.
export const nameOf=cell=>cell==null||cell<0?'—':String.fromCharCode(65+cell%15)+(15-Math.floor(cell/15));
export function ending(moves){
  const last=moves.at(-1);
  if(last==null)return null;
  const side=(moves.length-1)%2, mine=new Set(moves.filter((_,i)=>i%2===side));
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
    const line=[last];
    for(const dir of [-1,1]){
      let x=last%15,y=Math.floor(last/15);
      while(true){
        x+=dx*dir;y+=dy*dir;
        if(x<0||x>=15||y<0||y>=15||!mine.has(y*15+x))break;
        if(dir<0)line.unshift(y*15+x);else line.push(y*15+x);
      }
    }
    if(line.length>=5)return {side,line};
  }
  return moves.length===225?{side:-1,line:[]}:null;
}

export function rank(event){
  // Visit ties use Q then original prior order, exactly as engine.py L937.
  // A refuted move remains visible, but never outranks a viable alternative.
  const rows=(event?.rows||[]).map(([cell,prior,n,q,lost])=>({cell,prior,n,q,lost}));
  if(rows.length){
    const tried=rows.filter(r=>r.n);
    return tried.length?tried.sort((a,b)=>a.lost-b.lost||b.n-a.n||b.q-a.q):rows;
  }
  const cells=event?.hits?.length?event.hits:event?.point>=0&&event.point!=null?[event.point]:[];
  return cells.map(cell=>({cell}));
}
