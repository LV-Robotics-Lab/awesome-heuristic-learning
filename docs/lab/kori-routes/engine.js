import {verified} from '../upstream.js';
export const revision='1eee18e784b768a96a762386da5f245502f4fa72';
export const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+revision+'/extensions/routes/';
export const seeds=[509,1301,2707];
export const modes={tsp:[3,1,-1],cvrp:[3,-1]};
export const defaults={cvrp:'B-n45-k6',tsp:'a280'};
export const pins={
  'tsp.cpp.txt':'ab5211609070eca5cb9ec56eb49753338532cec166ec4556034dd7c38b525068',
  'cvrp.cpp.txt':'57a40f1d0efaa45696e0b27a7811a3ea49ba98bef2e21d0a56abd774ebeccb5a',
  'tsp.csv':'e736fc65ae08001ff717914a9614e189ed031388260643ecdf14fa7ac569d839',
  'cvrp.csv':'c6876e84fe8b41e96ee4d785e67cfe7f8ac597c6cd7721e30a67e46d22706aa0',
  'tsp.wasm':'0eaa87a81b007e411e0a6ee33d67b441b59277fff79c7917c5359d5fef24d972',
  'cvrp.wasm':'077e3e2696d99392cde43c536ced279e95affa11035922f37aafa8a08b88fd34',
  'instances.json':'140b5d4e67cc5c3188f350da4c999400a2c0e6a38830b5a85d1a70a458fd80dc'
};
async function read(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error(name+' '+res.status);
  const bytes=await verified(await res.arrayBuffer(),pins[name]);
  return name.endsWith('.wasm')?WebAssembly.compile(bytes):new TextDecoder().decode(bytes);
}
export function sourceLink(scene){
  return scene.capacity?'https://galgos.inf.puc-rio.br/cvrplib/index.php/en/plot/'+scene.source:
    'https://comopt.ifi.uni-heidelberg.de/software/TSPLIB95/tsp/TSP-BEST.html';
}
function audit(scene,routes){
  const {points,fleet,capacity}=scene,tsp=!capacity;
  const seen=new Set();
  if(routes.length!==fleet)throw Error('Fleet size');
  let cost=0;
  const loads=[];
  for(const ids of routes){
    if(!ids.length)throw Error('Empty route');
    let load=0;
    for(const id of ids){
      if(!points[id]||!tsp&&!id||seen.has(id))throw Error('Invalid or repeated stop');
      seen.add(id);
      load+=points[id][2]||0;
    }
    if(load>capacity)throw Error('Overloaded route');
    loads.push(load);
    const path=tsp?[...ids,ids[0]]:[0,...ids,0];
    for(let i=1;i<path.length;i++){
      const [x,y]=points[path[i-1]],[u,v]=points[path[i]];
      cost+=Math.floor(Math.hypot(x-u,y-v)+.5);
    }
  }
  if(seen.size!==points.length-Number(!tsp))throw Error('Missing stop');
  return {cost,loads};
}
export function parseTable(csv){
  const rows=csv.trimEnd().split(/\r?\n/),keys=rows.shift().split(',');
  const results={};
  for(const line of rows){
    const record=Object.fromEntries(line.split(',').map((v,i)=>[keys[i],i?+v:v]));
    const {name,mode,seed}=record;
    results[name+':'+mode+':'+seed]=record;
  }
  return results;
}
export async function init(){
  const [tsp,cvrp,tc,cc,tm,cm,input]=await Promise.all(Object.keys(pins).map(read));
  const text={tsp,cvrp},tables={tsp:parseTable(tc),cvrp:parseTable(cc)},kernels={tsp:tm,cvrp:cm};
  const data=JSON.parse(input);
  function run(task,name,mode,seed){
    if(!Object.hasOwn(modes,task)||!Object.hasOwn(data[task],name)||!modes[task].includes(mode)||!seeds.includes(seed))throw Error('Invalid job');
    const scene=data[task][name],{points,fleet,capacity}=scene,tsp=task==='tsp';
    const n=points.length-Number(!tsp),multiplier=tsp?240:6000;
    const raw=[tsp?String(n):[n,fleet,capacity].join(' '),...points.map(r=>r.join(' '))].join('\n')+'\n\0';
    const bytes=new TextEncoder().encode(raw);
    if(bytes.length>65536||n>(tsp?442:100)||fleet>15)throw Error('Size');
    const events=[];
    let api;
    const bad=()=>8,mem=()=>new DataView(api.memory.buffer);
    const wasi={
      environ_get:()=>0,environ_sizes_get:(len,ptr)=>{
        const m=mem();m.setUint32(len,0,true);m.setUint32(ptr,0,true);return 0;
      },
      clock_time_get:(_,__,addr)=>{mem().setBigUint64(addr,BigInt(Math.round(performance.now()*1e6)),true);return 0},
      fd_close:bad,fd_fdstat_get:bad,fd_prestat_get:bad,fd_prestat_dir_name:bad,fd_read:bad,fd_seek:bad,
      fd_write:bad,poll_oneoff:bad,proc_exit:code=>{throw Error('WASI exit '+code)}
    };
    function receive(line,used,iteration,best,fresh,a,b,c,d,ptr,len){
      const ids=new Int32Array(api.memory.buffer,ptr,len);
      const routes=[];let path=[];
      for(const id of ids){
        if(id!==-1)path.push(id);
        else {if(path.length)routes.push(path);path=[]}
      }
      const output=line===(tsp?112:230);
      events.push({line,used,iteration,best:best>0&&best<1e8?best:null,fresh:!!fresh,args:[a,b,c,d],
        output,routes:output?events.at(-1).routes:routes});
    }
    api=new WebAssembly.Instance(kernels[task],{wasi_snapshot_preview1:wasi,gallery:{receive}}).exports;
    api._initialize();
    new Uint8Array(api.memory.buffer,api.address(),bytes.length).set(bytes);
    const start=api.dispatch(mode,seed,multiplier);
    const buf=new Uint8Array(api.memory.buffer,start);
    const lines=new TextDecoder().decode(buf.subarray(0,buf.indexOf(0))).trim().split('\n').map(row=>row.trim().split(/\s+/).map(Number));
    const fields=lines.shift().slice(0,-1),routes=lines;
    const {cost,loads}=audit(scene,routes);
    if(cost!==fields[0]||fields.at(-1)!==multiplier*n*n||cost<scene.optimum)throw Error('Cost or budget');
    if(JSON.stringify(routes)!==JSON.stringify(events.at(-1).routes))throw Error('Trace differs from solver output');
    const visits=events.filter(e=>e.output);
    const expected=routes.flatMap((r,j)=>[
      ...r.map((id,k)=>[id,j,k+1,0]),[tsp?r[0]:0,j,r.length,1]
    ]);
    if(JSON.stringify(visits.map(e=>e.args))!==JSON.stringify(expected))throw Error('Output order');
    const original=tables[task][name+':'+mode+':'+seed];
    const keys=tsp?['cost','count','used']:['cost','first','attempts','legal','used'];
    const matched=fields.every((v,i)=>original[keys[i]]===v);
    return {task,name,mode,seed,events,fields,routes,loads,cost,original,matched};
  }
  return {run,text,data};
}
