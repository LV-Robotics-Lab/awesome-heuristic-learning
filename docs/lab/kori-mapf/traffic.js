// Validate simultaneous moves in time order, with the same constraints as judge.py.
export function at(path,t){
  return path[Math.min(t,path.length-1)];
}
export function inspect(scene,plan){
  const {w,pairs,rows}=scene,{paths,makespan,cost}=plan;
  const frames=[],waits=[];
  if(paths.length!==pairs.length||Math.max(...paths.map(p=>p.length))-1!==makespan||
    paths.reduce((sum,p)=>sum+p.length-1,0)!==cost)throw Error('Cost mismatch');
  for(const [id,[start,end]] of pairs.entries()){
    if(paths[id][0]!==start||paths[id].at(-1)!==end)throw Error('Wrong endpoint');
  }
  for(let t=0;t<=makespan;t++){
    const occupied=new Map(),moves=new Map(),waiting=[];
    let parked=0,moving=0;
    for(const [id,path] of paths.entries()){
      const cell=at(path,t),from=at(path,Math.max(0,t-1));
      const dx=Math.abs(cell%w-from%w),dy=Math.abs(Math.floor(cell/w)-Math.floor(from/w));
      if(!'.GS'.includes(rows[Math.floor(cell/w)]?.[cell%w])||dx+dy>1)throw Error('Illegal move');
      if(occupied.has(cell)||moves.get(cell)===from)throw Error('Cell conflict or swap');
      occupied.set(cell,id);
      if(cell!==from){moves.set(from,cell);moving++}
      if(t>=path.length-1)parked++;
      else if(t&&cell===from)waiting.push(id);
    }
    // Find waits where taking the next step now would hit an occupied cell.
    for(const id of waiting){
      const path=paths[id];
      let next=t+1;
      while(path[next]===path[t])next++;
      const cell=path[next],other=occupied.get(cell);
      if(other!==undefined)waits.push({t,id,other,cell});
    }
    frames.push({t,parked,moving,waiting:waiting.length});
  }
  return {frames,waits};
}
