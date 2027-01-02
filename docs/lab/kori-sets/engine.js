import {verified} from '../upstream.js';

export const revision='1eee18e784b768a96a762386da5f245502f4fa72';
export const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+revision+'/extensions/optimization/';
export const dataURL={cover:'https://people.brunel.ac.uk/~mastjjb/jeb/orlib/scpinfo.html',cut:'https://web.stanford.edu/~yyye/yyye/Gset/'};
export const methods={cover:[0,1,2,5],cut:[1,2,3,4]};
export const seeds={cover:[431,553,677],cut:[401,503,607,709,811]};
export const pins={
  'cover.cpp.txt':'0f3d8852b43101ee6f3da9da2db870915e5e45a5578d9044ef9e1cb4f2336134',
  'cover.csv':'79e20f37bc0d536547d93770cc052ef5628699eaae72b2bb1f5a184c75bea3be',
  'cover.wasm':'37333e9101a48e67315b5b79df2c6f0b8de18ef07e34c375a3814bbe66fa8884',
  'cut.cpp.txt':'49dbf780eef7aacaadcef77d0390d076eb79f948ce039e2a56ba925aa65cd958',
  'cut.csv':'73def934126be0be1862042b99b858c9711cb74b6d7e005de85cc283b73f3719',
  'cut.wasm':'9508f3fb1f2b49be088e75fdf4780ab1bb5c4e437a263ec7b03db6aac45b2ff1',
  'problems.json':'1c40aac2f4fe936261af9d2ffa0626d2db610afc265dd2352b0f32cc7ce1f36f'
};
async function read(name,hash=pins[name]){
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error(name+' '+response.status);
  const bytes=await verified(await response.arrayBuffer(),hash);
  if(name.endsWith('.wasm'))return WebAssembly.compile(bytes);
  if(name.endsWith('.bin')){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint16Array(await new Response(stream).arrayBuffer());
  }
  return new TextDecoder().decode(bytes);
}
// The switchboard uses database IDs. The native solver permutes Gset internally.
function expand(task,v){
  const [n,m]=v;
  if(task==='cover'){
    const fees=v.slice(2,m+2),cols=Array.from({length:m},()=>[]),rows=[];
    let p=2+m;
    for(let i=0;i<n;i++){
      const k=v[p++];
      for(let j=p;j<p+k;j++){
        if(j>p)v[j]+=v[j-1];
        cols[v[j]-1].push(i);
      }
      rows.push(v.slice(p,p+k).map(j=>j-1));
      p+=k;
    }
    if(p!==v.length)throw Error('Row count');
    return {info:{n,m,fees,cols,rows},payload:v.join(' ')};
  }
  if(m*3+2!==v.length)throw Error('Edge count');
  const adj=Array.from({length:n},()=>[]),edges=Int32Array.from(v.subarray(2));
  for(let k=0;k<edges.length;k+=3){
    const i=--edges[k],j=--edges[k+1],w=edges[k+2]=edges[k+2]===65535?-1:1;
    adj[i].push([j,w]);adj[j].push([i,w]);
  }
  return {info:{n,m,edges,adj},payload:v.join(' ').replaceAll(' 65535',' -1')};
}
export function inspect(info,state){
  const {n,m,fees,cols,edges}=info;
  if(fees){
    let score=0,lit=0;
    const lamps=new Uint16Array(n),switches=new Uint8Array(m);
    for(const s of state){
      if(s>=m||switches[s])throw Error('Invalid switch');
      switches[s]=1;score+=fees[s];
      for(const i of cols[s])if(!lamps[i]++)lit++;
    }
    return {score,lamps,switches,lit};
  }
  if(state.length!==n)throw Error('Vertex count');
  let positive=0,negative=0;
  for(let i=0;i<edges.length;i+=3)if(state[edges[i]]!==state[edges[i+1]]){
    if(edges[i+2]>0)positive++;else negative++;
  }
  return {score:positive-negative,positive,negative,switches:state};
}
function stackFor(task,line,phase){
  const f=['main'];
  if(task==='cover'){
    if(line===86)f.push('prepare');
    else if(line===25&&phase===3||line===65||line===69)f.push('destroy');
    else if(line<62)f.push('repair');
    if(line===25&&phase===1||line===34)f.push('prune');
    if(line===20)f.push('add');
    if(line===25)f.push('removeAt');
  }else if(line<145){
    f.push('trial');
    if(line===86)f.push('relax');
    if(line===55)f.push('bestmove');
    if(line===46||line===47)f.push('flip');
    if([93,103,105].includes(line))f.push('fuse');
    if(line===23){
      if(!phase)f.push('init');
      else if(phase===1)f.push('flip');
      f.push('save');
    }
  }
  return f;
}
function solve(kernel,input,task,mode,seed){
  const events=[];
  function pass(threshold=-1,winner=0,run=0){
    let api;
    const bad=()=>8;
    const wasi={
      environ_get:()=>0,environ_sizes_get:(n,sz)=>{
        const m=new DataView(api.memory.buffer);m.setUint32(n,0,true);m.setUint32(sz,0,true);return 0;
      },
      fd_close:bad,fd_fdstat_get:bad,fd_prestat_get:bad,fd_prestat_dir_name:bad,fd_read:bad,fd_seek:bad,
      fd_write:bad,poll_oneoff:bad,proc_exit:code=>{throw Error('WASI exit '+code)}
    };
    function receive(line,step,score,record,focus,x,y,z,phase,pointer,length){
      const raw=new Int32Array(api.memory.buffer,pointer,length);
      const state=task==='cover'?Uint16Array.from(raw):Uint8Array.from(raw,a=>a>0);
      events.push({line,step,score,record:record===(1<<29)?null:record,focus,args:[x,y,z],phase,
                   stack:stackFor(task,line,phase),state});
    }
    api=new WebAssembly.Instance(kernel,{wasi_snapshot_preview1:wasi,gallery:{receive,now:()=>performance.now()}}).exports;
    api._initialize();
    new Uint8Array(api.memory.buffer,api.address(),input.length).set(input);
    const ptr=api.dispatch(mode,seed,threshold,winner,run),out=new Uint8Array(api.memory.buffer,ptr);
    const [line,solution]=new TextDecoder().decode(out.subarray(0,out.indexOf(0))).trim().split('\n');
    const metrics=line.split(' ').map(Number),ms=metrics.splice(task==='cover'?1:3,1)[0];
    return {metrics,solution:solution.trim(),ms,threshold:api.threshold(),winner:api.winning(),run:api.roundId()};
  }
  const a=pass(),b=pass(a.threshold,a.winner,a.run);
  const answer=events.at(-1);
  if(a.solution!==b.solution||a.metrics.join()!==b.metrics.join()||answer.score!==a.metrics[0]||
    answer.state.join(task==='cover'?' ':'')!==a.solution)throw Error('Trace mismatch');
  return {...a,events};
}
export async function boot(){
  const [raw,c1,c2]=await Promise.all(['problems.json','cover.cpp.txt','cut.cpp.txt'].map(k=>read(k)));
  const problems=JSON.parse(raw),kernels={};
  const choices={cover:Object.keys(problems.cover),cut:Object.keys(problems.cut)};
  let loaded;
  async function run(task,id,mode,seed){
    if(!methods[task]?.includes(mode)||!seeds[task].includes(seed)||!choices[task].includes(id))throw Error('Configuration');
    const problem=problems[task][id];
    kernels[task]??=read(task+'.wasm');
    if(loaded?.id!==id){
      const {info,payload}=expand(task,await read('input/'+id+'.bin',problem.sha256));
      const input=new TextEncoder().encode(payload+'\n\0');
      if(input.length>4194304)throw Error('Input length');
      loaded={id,info,input};
    }
    const {info,input}=loaded;
    const result=solve(await kernels[task],input,task,mode,seed);
    const view=inspect(info,result.events.at(-1).state);
    if(view.score!==result.metrics[0]||task==='cover'&&view.lit!==info.n)throw Error('Invalid final state');
    return {task,mode,id,seed,info,reference:problem.reference,archive:problem.archive,...result};
  }
  return {choices,text:{'cover.cpp':c1,'cut.cpp':c2},run};
}
