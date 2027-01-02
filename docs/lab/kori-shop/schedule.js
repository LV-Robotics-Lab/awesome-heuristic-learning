// A schedule is an order on each machine. No targets or video frames enter this view.
export function schedule(input, stage, parent) {
  const [J,M]=input, n=J*M, {prev,next,end,order,cost,dispatch}=stage;
  const ops=Array.from({length:n},(_,x)=>{
    const a=prev[x],b=x%M?x-1:-1;
    const machine=input[2*x+2], p=input[2*x+3], ready=b<0?0:end[b], free=a<0?0:end[a];
    const start=end[x]-p;
    return {x,machine,p,job:Math.floor(x/M),seq:x%M,ready,free,start,end:end[x],wait:start-ready,
      change:parent?end[x]-parent.end[x]:0};
  });
  // The reverse pass gives slack for all critical chains, including ties.
  for(let i=n-1;i>=0;i--){
    const x=order[i],o=ops[x],mx=next[x],jx=o.seq<M-1?x+1:-1;
    o.rank=i+1;
    o.latest=Math.min(mx<0?cost:ops[mx].latest,jx<0?cost:ops[jx].latest)-o.p;
    o.slack=o.latest-o.start;
  }
  for(let k=0;k<dispatch.length;k+=4) {
    const o=ops[dispatch[k]];
    o.build={pick:k/4+1,score:dispatch[k+1],first:dispatch[k+2],rank:dispatch[k+3]};
  }
  const chronological=ops.slice().sort((a,b)=>a.start-b.start||a.rank-b.rank);
  const machines=Array.from({length:M},(_,m)=>ops.filter(o=>o.machine===m).sort((a,b)=>a.rank-b.rank));
  const delta=ops.filter(o=>o.change!==0).length;
  const pivot=stage.parent?ops[stage.b]:chronological.find(o=>o.slack===0&&o.wait>0)||chronological[0];
  return {J,M,n,cost,ops,chronological,machines,pivot,delta,stage,parent};
}

export function atTime(plan, time, focus='auto', pin=-1) {
  const {machines,chronological,ops,M,J}=plan;
  const stations=machines.map((row,m)=>{
    const current=row.find(o=>o.start<=time&&time<o.end);
    const queued=row.filter(o=>o.ready<=time&&time<o.start);
    return {m,current,queued,done:row.filter(o=>o.end<=time).length,
      next:row.find(o=>o.start>time),last:row.findLast(o=>o.end<=time)};
  });
  const active=stations.filter(s=>s.current).length;
  const waiting=stations.reduce((n,s)=>n+s.queued.length,0);
  const finished=ops.filter(o=>o.seq===M-1&&o.end<=time).length;
  let selected=ops[pin];
  if(!selected&&focus.startsWith('m')){
    const s=stations[Number(focus.slice(1))];
    selected=s.current||s.next||s.last;
  }
  if(!selected&&focus.startsWith('j')){
    const first=Number(focus.slice(1))*M;
    selected=ops.slice(first,first+M).find(o=>o.end>time)||ops[first+M-1];
  }
  if(!selected)selected=time>=plan.cost?chronological.findLast(o=>o.end===plan.cost)
    :chronological.findLast(o=>o.start<=time&&o.end>time)||chronological.find(o=>o.start>=time)||chronological[0];
  return {time,stations,active,waiting,finished,selected,M,J};
}

export const job=x=>'J'+(x.job+1);
export const machine=x=>'M'+(x.machine+1);
export const operation=x=>job(x)+'·'+(x.seq+1);
export const signed=n=>(n>0?'+':'')+n;

