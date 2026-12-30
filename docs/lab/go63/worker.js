import {openEngine, players, seed, sha256} from './engine.js?v=pachi';

// Load only on opening the match. A cache failure (e.g. private mode) never
// prevents a game. The same digest check applies to files picked by hand.
const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const address = path=>new URL(path,import.meta.url).href;
let policySize,policyHash;
const progress = size=>postMessage({type:'progress',size});
async function read(url) {
  const request = await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(120000)});
  if(!request.ok)throw Error('download');
  const reader=request.body.getReader();
  const bytes=new Uint8Array(policySize);
  let size=0, mark=0;
  for (;;) {
    const {value,done}=await reader.read();
    if(done)break;
    if(size+value.length>bytes.length){await reader.cancel();throw Error('policy-hash')}
    bytes.set(value,size);
    size+=value.length;
    if(size>=mark){progress(size);mark=size+512*1024}
  }
  if(size!==policySize||await sha256(bytes)!==policyHash)throw Error('policy-hash');
  return bytes.buffer;
}
async function weights(config,file){
  const {policyURL}=config;
  if(!policySize)return null;
  const key=address('./cache/'+policyHash);
  if(file){
    if(file.size!==policySize)throw Error('policy-hash');
    return file.arrayBuffer();
  }
  let store;
  try{
    store=await caches.open('lv-go-63');
    const hit=await store.match(key);
    if(hit){
      const bytes=await hit.arrayBuffer();
      if(bytes.byteLength===policySize&&await sha256(bytes)===policyHash)return bytes;
      await store.delete(key);
    }
  }catch{/* Storage is optional. */}
  if(local){
    try{return await read(address('../../media/sources/'+config.local+'-policy.bin'))}catch{/* A source-only checkout can use the upstream copy. */}
  }
  const data=await read(policyURL);
  try{await store?.put(key,new Response(data))}catch{/* Storage is optional. */}
  return data;
}
let player;
onmessage=async ({data})=>{
  const {type,id}=data;
  // Only record the calls actually made at the browser / engine boundary.
  const calls=[];
  const stateOf=()=>{
    const s=player.state();
    calls.push({fn:'state',ply:s.ply});
    return s;
  };
  const play=point=>{
    player.play(point);
    calls.push({fn:'play',point});
  };
  const search=()=>{
    const r=player.search();
    calls.push({fn:'search',point:r.choice,ply:r.ply,fresh:r.fresh,branches:r.branches});
    return r;
  };
  const send=(type,details={})=>postMessage({type,id,...details});
  try {
    if(type==='load'){
      const config=players[data.player||'63-selected'];
      ({policySize,policyHash}=config);
      const [binary,model]=await Promise.all([
        fetch(address('./'+config.wasm+'?v='+config.wasmHash.slice(0,12))).then(r=>{if(!r.ok)throw Error('wasm');return r.arrayBuffer()}),
        weights(config,data.file)
      ]);
      if(policySize)progress(policySize);
      player=await openEngine(binary,model,config.id);
      send('ready',{trees:player.trees});
      return;
    }
    if(type==='reset'){
      // Recompute previous engine turns to restore the random stream and
      // the retained tree. Replaying stones alone changes subsequent decisions.
      try{
        player.reset([],data.seed??seed);
        calls.push({fn:'reset',seed:data.seed??seed});
        for(const [j,m] of data.moves.entries()){
          if((j%2)+1!==data.human)search();
          play(m);
          if(j%16===15)send('restore',{n:j+1,total:data.moves.length});
        }
      }catch{player.reset();calls.push({fn:'reset',seed});send('invalid-save')}
    }else if(type==='play'){
      play(data.move);
    }else if(type!=='advance')throw Error('command');
    const state=stateOf();
    const reply=!data.over&&!state.finished&&(data.human?state.side!==data.human:type==='advance');
    send('board',{state,reply,calls});
    if(reply){
      const decision=search();
      play(decision.choice);
      send('move',{state:stateOf(),decision,calls});
    }
  }catch(err){send('error',{message:err.message})}
};
