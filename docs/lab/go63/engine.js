// The engine runs synchronously inside a dedicated worker. No filesystem,
// sockets, clock, random-device input, or process environment are available.
export const revision='e474aa969ba603e232554e2f2ac97b1f5824fb5d';
export const slug='Trinkle23897/beating-neural-nets';
export const github='https://github.com/'+slug+'/blob/'+revision+'/go/';
export const policyURL='https://media.githubusercontent.com/media/'+slug+'/'+revision+'/go/6.3/selected/policy.bin';
export const policySize=36548684;
export const policyHash='ea883da4839bded3da23e964e229970afcbc8655b65bc8b75e21fef4a2d73bec';
export const players={
  '63-selected':{
    version:'6.3',source:'6.3/selected',wasm:'player.wasm',pachi:384,gnu:279,kata:64,
    sourceHash:'aa9800673b0643fc1445d5a0c08f0c16034bdacd94a379f6cbc08d6b27244aa6',
    records:'6.3/endpoint.csv.gz',recordHash:'b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a',
    wasmHash:'88766e2e0386d67d21606d5ba838a034d06f2d05e228671b135a5028d8bc3eda',
    policySize,policyHash
  },
  '62-selected':{
    version:'6.2',source:'6.2/selected',wasm:'62-selected.wasm',pachi:80,gnu:81,kata:3,
    sourceHash:'81d1ca6352ce902e6d617371443c579c75ac33074b0ded8ff4840ce197d84c56',
    records:'6.2/endpoint.csv.gz',recordHash:'63991af476099ca6a3e51e2a3c5297bd3c2cee94239a0b627a1834ee132513a6',
    wasmHash:'cc90786da1619f9832ff217aa8bce27e7742ed1398e6c693c13e8cb4c80a1a39',
    policySize:44283920,policyHash:'cd8ffe04aa6165b9856feb3a7873e7c004c30e346067b033725f89eb4bb7ec78'
  },
  '63-start':{
    version:'6.3',source:'6.3/start',wasm:'63-start.wasm',pachi:1,gnu:3,kata:1,
    sourceHash:'87b718e2041659c98430845bca3aaf0439430f03725097b5b18d21fc69709f00',
    records:'6.3/cold.csv.gz',recordHash:'59e6c66169983c60f1de19ebe0eb0a2079a6f9c3768d4b6c2981924aa34b6449',
    wasmHash:'c3453d03057feb756220b083d76b08ddae523696c3853d742cd1754cb0f2d5f5',
    policySize:0,policyHash:''
  },
  '62-start':{
    version:'6.2',source:'6.2/start',wasm:'62-start.wasm',pachi:0,gnu:0,kata:0,
    sourceHash:'eb70e2a2ac2599a58f9c10673f3f24351460935428ea19ce958f71651979ebca',
    records:'6.2/cold.csv.gz',recordHash:'460b02fa6506f575b7cc8fe6363c674c8f396cce545e76946635f07d62cef07c',
    wasmHash:'04e1cabc20a31d65fa5f0309927d705a519373b798e3e9a21effc590bd3c608b',
    policySize:0,policyHash:''
  }
};
for(const [id,p] of Object.entries(players)){
  p.id=id;
  p.local='go'+id.slice(0,2)+(p.policySize?'':'-start');
  p.max=id==='62-start'?0:id==='63-start'?1650:3072;
  p.policyURL=p.policySize?policyURL.replace('6.3/selected',p.source):'';
}
export const seed=789692860; // example from the author's reproduction guide
export const cap=3072, pass=361;
export const columns='ABCDEFGHJKLMNOPQRST';
export const vertex=i=>i===pass?'pass':columns[i%19]+(19-Math.floor(i/19));

export async function sha256(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),i=>i.toString(16).padStart(2,'0')).join('');
}

export async function openEngine(binary,policy,id='63-selected') {
  const config=typeof id==='string'?players[id]:id;
  const {policySize,policyHash,wasmHash}=config;
  if(await sha256(binary)!==wasmHash)throw Error('wasm-hash');
  if(policySize&&(policy?.byteLength!==policySize||await sha256(policy)!==policyHash))throw Error('policy-hash');
  let api;
  const unsupported=()=>8; // WASI EBADF
  const wasi={
    proc_exit(code){throw Error('WASI exit '+code)},
    fd_close:unsupported,fd_seek:unsupported,fd_write:unsupported,
    fd_prestat_get:unsupported,fd_prestat_dir_name:unsupported,poll_oneoff:()=>52,
    environ_get:()=>0,
    environ_sizes_get(n,bytes){
      const data=new DataView(api.memory.buffer);
      data.setUint32(n,0,true); data.setUint32(bytes,0,true);
      return 0;
    }
  };
  const {instance}=await WebAssembly.instantiate(binary,{wasi_snapshot_preview1:wasi});
  api=instance.exports;
  api._initialize();
  if(policySize){
    const ptr=api.allocate(policySize);
    if(!ptr)throw Error('allocation');
    new Uint8Array(api.memory.buffer,ptr,policySize).set(new Uint8Array(policy));
  }
  const trees=api.load();
  if(!trees)throw Error('policy-format');
  let moves=[],captures=[0,0];
  const read=(Type,ptr,n)=>new Type(api.memory.buffer,ptr,n).slice();
  const state=()=>({
    board:read(Uint8Array,api.stones(),361),legal:read(Uint8Array,api.legal(),362),
    ply:api.ply(),side:api.turn(),finished:!!api.finished(),passes:api.passes(),
    area:api.area(),komi:api.komi(),moves:[...moves],captures:[...captures]
  });
  function play(i){
    if(!Number.isInteger(i)||i<0||i>pass)throw Error('invalid-vertex');
    const side=api.turn();
    const n=api.play(i);
    if(n<0)throw Error('illegal');
    moves.push(i);
    captures[side-1]+=n;
  }
  function reset(history=[],gameSeed=seed){
    if(!api.reset(gameSeed))throw Error('reset');
    moves=[];captures=[0,0];
    for(const move of history)play(move);
  }
  function search(budget=cap) {
    const start=performance.now();
    const choice=api.search(budget);
    if(choice<0)throw Error('search');
    const counts=read(Int32Array,api.counts(),362);
    const priors=read(Float32Array,api.priors(),362);
    return {choice,counts,priors,elapsed:performance.now()-start,ply:api.ply()+1,
      side:api.turn(),fresh:api.simulations(),branches:api.branches(),budget:Math.min(budget,config.max)};
  }
  reset();
  // Copy after the call completes. Subsequent searches reuse the WASM buffer.
  function trace(){
    const n=api.trace_rows();
    if(n<3||n>4096)throw Error('trace-size');
    return {rows:n,notes:read(Int32Array,api.trace_meta(),n*4),values:read(Float32Array,api.trace_data(),n*362)};
  }
  return {play,state,reset,search,trees,trace:api.trace_rows?trace:null};
}
