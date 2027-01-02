import {verified} from '../upstream.js';

export const revision='1eee18e784b768a96a762386da5f245502f4fa72';
export const repo='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+revision+'/';
export const upstream=repo+'methods/packing/';
export const dataURL='https://people.brunel.ac.uk/~mastjjb/jeb/orlib/binpackinfo.html';
export const methods=['bfd','pairs','repair'];
export const pins={
  'pack.cpp.txt':'9e7c2cc705f437a3d0ace499e580d257f2ca2b294220c1c992293e5497005e67',
  'repair.hpp.txt':'6a7ab2be908cf132e03087bb71c9a624da84337a24059ec65eb9efa19f4b947b',
  'packing.csv':'94b613a3dd7fa61e88ba06fe1632b270bbf353c84f15de732d7836525ebd55ec',
  'pack.wasm':'3a4bc4140947e9cdc2077b2a1d86b8c0ddb48eec61fb2730ff5e3ef794720567',
  'instances.json':'ee89631837c9dfd72e09c18f0ded39258a4eaf5b34b9342d7f57a256e90c4fb7'
};
async function read(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error(name+' '+res.status);
  const b=await verified(await res.arrayBuffer(),pins[name]);
  return name.endsWith('wasm')?WebAssembly.compile(b):new TextDecoder().decode(b);
}
export const sum=r=>r.reduce((a,b)=>a+b,0);

// Reconstruct the unboxed inventory from the original item multiset.
export function inspect(rows,items,cap){
  const count=new Int16Array(cap+1),loose=[],loads=[];
  for(const x of items)count[x]++;
  for(const row of rows){
    if(!row.length)throw Error('Empty bin');
    for(const x of row){
      if(x<=0||x>cap||--count[x]<0)throw Error('Unknown item');
    }
    const load=sum(row);
    if(load>cap)throw Error('Capacity');
    loads.push(load);
  }
  for(let i=cap;i>0;i--)for(let k=count[i];k>0;k--)loose.push(i);
  return {loads,loose};
}
export const fileFor=n=>n>100?'repair.hpp':'pack.cpp';
export const numberFor=n=>n>100?n-100:n;
function stackFor(n,mix,depth){
  const f=['main'];
  if(n===17||n===22)f.push('bfd');
  if(mix||n>=154)f.push('mix');
  if(n>=33&&n<=48)f.push('fillbin');
  if(n>=134&&n<154)f.push('Cover::solve × '+(depth+(n===138?0:1)));
  return f;
}

function unpack(text){
  return Object.fromEntries(text.trimEnd().split('\n').map(row=>{
    const [,label,n,k,ms,...values]=row.trim().split(/\s+/);
    const bins=values.map(group=>group.slice(0,-1).split(',').map(Number));
    if(+n!==bins.length)throw Error('Bin count');
    return [label.toLowerCase(),{count:+n,attempts:+k,ms:+ms,bins}];
  }));
}

export async function boot(){
  const [cpp,hpp,csv,kernel,raw]=await Promise.all(Object.keys(pins).map(read));
  const text={'pack.cpp':cpp,'repair.hpp':hpp},data=JSON.parse(raw);
  const choices=Object.keys(data);
  const archive=Object.fromEntries(csv.trim().split(/\r?\n/).slice(1).map(line=>{
    const [name,volume,bfd,pairs,pm,repair,rm]=line.split(',');
    return [name,{volume:+volume,bfd:+bfd,pairs:+pairs,repair:+repair}];
  }));
  function run(id){
    if(!choices.includes(id))throw Error('Unknown case');
    const [capacity,reference,items]=data[id],published=archive[id];
    const lower=Math.ceil(sum(items)/capacity);
    if(lower!==published.volume||items.length>1000)throw Error('Input');
    const input=new TextEncoder().encode([id,capacity,items.length,...items].join(' ')+'\n\0');
    if(input.length>16384)throw Error('Input length');
    let api;
    const bad=()=>8;
    const wasi={
      environ_get:()=>0,environ_sizes_get:(n,sz)=>{
        const m=new DataView(api.memory.buffer);m.setUint32(n,0,true);m.setUint32(sz,0,true);return 0;
      },
      fd_close:bad,fd_fdstat_get:bad,fd_prestat_get:bad,fd_prestat_dir_name:bad,fd_read:bad,fd_seek:bad,
      fd_write:bad,poll_oneoff:bad,proc_exit:code=>{throw Error('WASI exit '+code)}
    };
    const runs={bfd:[],pairs:[],repair:[]};
    function receive(index,line,step,a,b,c,ptr,len,focus,mix){
      const rows=[];
      let current=[];
      for(const x of new Int32Array(api.memory.buffer,ptr,len)){
        if(x===-1){rows.push(current);current=[]}
        else current.push(x);
      }
      const stack=stackFor(line,mix,rows.length);
      runs[methods[index+1]].push({line,stack,step,args:[a,b,c],rows,focus});
    }
    api=new WebAssembly.Instance(kernel,{wasi_snapshot_preview1:wasi,gallery:{receive,now:()=>performance.now()}}).exports;
    api._initialize();
    new Uint8Array(api.memory.buffer,api.address(),input.length).set(input);
    function dispatch(record){
      const p=api.dispatch(record),b=new Uint8Array(api.memory.buffer,p);
      return unpack(new TextDecoder().decode(b.subarray(0,b.indexOf(0))));
    }
    const results=dispatch(0);
    const thresholds=[api.threshold(0),api.threshold(1)];
    const replay=dispatch(1);
    for(const m of methods){
      const {bins,attempts}=results[m];
      const ref=JSON.stringify(bins);
      if(ref!==JSON.stringify(replay[m].bins)||attempts!==replay[m].attempts||
         ref!==JSON.stringify(runs[m].at(-1).rows))throw Error('Trace mismatch · '+m);
      if(inspect(bins,items,capacity).loose.length||bins.length<lower)throw Error('Partial packing');
    }
    // The two searches share one real BFD initialization. Sample its beginning
    // in each search view. The BFD view contains all its logged placements.
    const shared=[...runs.bfd.slice(0,5),runs.bfd.at(-1)];
    for(const m of methods.slice(1))runs[m]=shared.concat(runs[m]);
    return {id,items,capacity,reference,lower,published,results,runs,thresholds};
  }
  return {choices,text,run};
}
