// The engine runs synchronously inside a dedicated worker. No filesystem,
// sockets, clock, random-device input, or process environment are available.
export const revision='e474aa969ba603e232554e2f2ac97b1f5824fb5d';
export const slug='Trinkle23897/beating-neural-nets';
export const github='https://github.com/'+slug+'/blob/'+revision+'/go/';
export const policyURL='https://media.githubusercontent.com/media/'+slug+'/'+revision+'/go/6.3/selected/policy.bin';
export const policySize=36548684;
export const policyHash='ea883da4839bded3da23e964e229970afcbc8655b65bc8b75e21fef4a2d73bec';
export const seed=789692860; // example from the author's reproduction guide
export const cap=3072, pass=361;
export const columns='ABCDEFGHJKLMNOPQRST';
export const vertex=i=>i===pass?'pass':columns[i%19]+(19-Math.floor(i/19));

export async function sha256(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),i=>i.toString(16).padStart(2,'0')).join('');
}

export async function openEngine(binary,policy) {
  if(policy.byteLength!==policySize||await sha256(policy)!==policyHash)throw Error('policy-hash');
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
  const ptr=api.allocate();
  new Uint8Array(api.memory.buffer,ptr,policySize).set(new Uint8Array(policy));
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
      side:api.turn(),fresh:api.simulations(),branches:api.branches(),budget};
  }
  reset();
  return {play,state,reset,search,trees};
}
