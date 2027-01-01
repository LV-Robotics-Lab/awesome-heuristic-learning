// Simulation calls use driver.cpp. The optional wind experiment adds gust.hpp.
// All state (including the rotor response) comes from the compiled program.
export const sha='778e819caa50bb8fb56bb23ba7173f47ce0d7226';
export const sources=['racing.cpp','procedural_racing/hl_racing_perf.hpp',
  'procedural_racing/hl_racing_compact.hpp','drone_racing/interface.hpp',
  'core/physics/racing/dynamics.hpp','drone_racing/race.hpp','procedural_racing/race.hpp','random_course.hpp','gust.hpp'];
export const families=['oval_sweep','slalom_loop','hairpin_circuit','figure8_3d','split_s_stack','random_polygon_3d'];
export const root='https://github.com/xinjiu612/hl-flying-robotics/blob/'+sha+'/python/cpp/';

export function connect(api){
  const f=api.HEAPF32,u=api.HEAPU8;
  const result=api._raceState()/4,gate=api._raceGates()/4,events=api._raceTrace()/4;
  const now=()=>f.slice(result,result+65);
  const raw=()=>f.subarray(result,result+65);
  const rows=n=>f.subarray(events,events+6*n);
  const payload=api._raceInput(),pathIndex=api._racePath()/4;
  const path=n=>f.subarray(pathIndex,pathIndex+3*n);
  function begin(course,kind){
    if(!['perf','compact'].includes(kind))throw Error('Choose a racing policy');
    const json=new TextEncoder().encode(JSON.stringify({...course,policy:kind==='compact'?1:0}));
    if(json.byteLength>=65536)throw Error('Course too large');
    u.set(json,payload);
    if(api._raceOpen(json.byteLength))throw Error('Course rejected');
    const state=now(),gates=Array.from({length:state[4]},(_,i)=>f.slice(gate+i*4,gate+(i+1)*4));
    return {state,gates};
  }
  function tick(){
    const status=api._raceStep();
    if(status<0)throw Error('Race step failed');
    return status;
  }
  function step(){
    tick();
    const state=now();
    return {state,trace:rows(state[61]).slice(),path:state[63]?path(state[63]).slice():null};
  }
  function wind(x,y){
    if(api._raceAir(x,y)!==0)throw Error('Invalid wind');
  }
  function replay(a){
    const status=api._racePlay(a[0],a[1],a[2],a[3]);
    if(status<0)throw Error('Invalid recorded input');
    return status;
  }
  function play(a){
    replay(a);
    const state=now();
    return {state,trace:rows(state[61]).slice(),path:null};
  }
  return {begin,step,tick,now,raw,rows,path,wind,replay,play};
}

export async function load(signal){
  const get=async(path)=>{
    const r=await fetch(new URL(path,import.meta.url),{signal});
    if(!r.ok)throw Error('Missing flight data · '+r.status);
    return r;
  };
  const {commit,files}=await (await get('hashes.json?v=gust1')).json();
  if(commit!==sha)throw Error('Unexpected source revision');
  async function read(file,json=true){
    const b=await (await get(file+'?v='+files[file].slice(0,12))).arrayBuffer();
    const h=new Uint8Array(await crypto.subtle.digest('SHA-256',b));
    if(Array.from(h,x=>x.toString(16).padStart(2,'0')).join('')!==files[file])throw Error('Checksum mismatch · '+file);
    return json?JSON.parse(new TextDecoder().decode(b)):b;
  }
  const [factory,bytes,tracks,code]=await Promise.all([import('./race.mjs?v='+files['race.mjs'].slice(0,12)),
    read('race.bin',false),read('tracks.json'),read('code.json')]);
  const api=await factory.default({wasmBinary:bytes});
  const fork=async()=>connect(await factory.default({wasmBinary:bytes}));
  return {rig:connect(api),tracks,code,fork};
}
