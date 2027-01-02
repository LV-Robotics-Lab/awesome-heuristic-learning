export const tasks={color:[0,1,6],clique:[0,1,4,3]};
export const seeds=[137,353,701];
export const labels=['','DSATUR','Shift','Orbit','TabuCol','PartialCol','GRASP','Local','Spectral','Answer','Reduce'];

export function graph(info,bytes) {
  const {n,m,offset,length}=info;
  const bits=bytes.subarray(offset,offset+length),adj=Array.from({length:n},()=>[]),matrix=new Uint8Array(n*n);
  let start=0,edges=0;
  for(let i=0;i<n;i++){
    for(let j=0;j<i;j++)if(bits[start+(j>>3)]&(128>>(j&7))){
      edges++;adj[i].push(j);adj[j].push(i);matrix[i*n+j]=matrix[j*n+i]=1;
    }
    start+=1+(i>>3);
  }
  if(edges!==m||start!==length||bits.length!==length)throw Error('Invalid graph');
  return {n,m,bits,adj,matrix,has:(u,v)=>matrix[u*n+v]===1};
}

function read(raw){
  let p=0;
  const take=n=>{const data=raw.subarray(p,p+n);p+=n;return data};
  const [initial,score,steps,starts,lower,spectral,us,checks,warm,orbit,stop,size]=take(12);
  const solution=take(size),clips=[];
  while(p<raw.length){
    const [kind,begin,run,k,n,count]=take(6);
    if(!labels[kind]||count<=0||n<0)throw Error('Invalid graph trace');
    clips.push({kind,begin,run,k,base:take(n),count,records:take(count*12)});
  }
  if(p!==raw.length||!clips.length)throw Error('Incomplete graph trace');
  return {initial,score,steps,starts,lower,spectral,us,checks,warm,orbit,stop,solution,clips};
}
export async function kernel(task) {
  const loader=task==='color'?await import('./color.mjs'):await import('./clique.mjs');
  const mod=await loader.default();
  return (graph,mode,seed)=>{
    const {n,m,bits}=graph;
    if(!tasks[task]?.includes(mode)||!seeds.includes(seed)||n<1||n>1500||bits.length>150000)throw Error('Unknown graph configuration');
    mod.HEAPU8.set(bits,mod._graphInput());
    const size=mod._runGraph(n,m,mode,seed);
    if(!size)throw Error('Search and its clock-matched trace disagree');
    const base=mod._graphData()>>>2;
    const run=read(mod.HEAP32.slice(base,base+size));
    return {...run,task,mode,seed};
  };
}

export function legal(g,run) {
  const x=run.solution;
  if(run.task==='color')return x.length===g.n&&Math.max(...x)+1===run.score&&
    x.every((c,i)=>c>=0&&g.adj[i].every(j=>x[j]!==c));
  return x.length===run.score&&new Set(x).size===x.length&&
    x.every((i,a)=>i>=0&&i<g.n&&x.every((j,b)=>a===b||g.has(i,j)));
}

export function record(clip,i){
  return clip.records.subarray(12*i,12*i+12);
}
export function blank(n,clip){
  return clip.base.length?Int16Array.from(clip.base):new Int16Array(n).fill(-1);
}
// Vertex colors are zero-based. A clique uses membership (0 or -1).
export function apply(g,state,kind,row) {
  const [u,v,a,b,c]=row;
  if(kind===10){if(u>=0)state[u]=v;return}
  if(kind===3){
    [u,a,b,c].forEach((id,i)=>{if(id>=0)state[id]=v+i});
  }else if(kind>=6){
    if(v>=0)state[v]=-1;
    state[u]=0;
  }else{
    if(kind===5)for(const w of g.adj[u])if(state[w]===v)state[w]=-1;
    state[u]=v;
  }
}
export function stateAt(g,clip,i){
  const stride=256,index=Math.floor(i/stride);
  clip.cache??=[blank(g.n,clip)];
  while(clip.cache.length<=index){
    const begin=(clip.cache.length-1)*stride,state=clip.cache.at(-1).slice();
    for(let j=begin;j<begin+stride;j++)apply(g,state,clip.kind,record(clip,j));
    clip.cache.push(state);
  }
  const v=clip.cache[index].slice();
  for(let j=index*stride;j<i;j++)apply(g,v,clip.kind,record(clip,j));
  return v;
}
