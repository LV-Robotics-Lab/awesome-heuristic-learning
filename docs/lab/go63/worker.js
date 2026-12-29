import {openEngine, policyURL, policySize, policyHash, sha256} from './engine.js';

// Load only on opening the match. A cache failure (e.g. private mode) never
// prevents a game. The same digest check applies to files picked by hand.
const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const address = path=>new URL(path,import.meta.url).href;
const key = address('./cache/'+policyHash);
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
async function weights(file){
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
    try{return await read(address('../../media/sources/go63-policy.bin'))}catch{/* A source-only checkout can use the upstream copy. */}
  }
  const data=await read(policyURL);
  try{await store?.put(key,new Response(data))}catch{/* Storage is optional. */}
  return data;
}
let player;
onmessage=async ({data})=>{
  const {type,id}=data;
  const send=(type,details={})=>postMessage({type,id,...details});
  try {
    if(type==='load'){
      const [binary,model]=await Promise.all([
        fetch(address('./player.wasm')).then(r=>{if(!r.ok)throw Error('wasm');return r.arrayBuffer()}),
        weights(data.file)
      ]);
      progress(policySize);
      player=await openEngine(binary,model);
      send('ready',{trees:player.trees});
      return;
    }
    if(type==='reset'){
      try{player.reset(data.moves)}
      catch{player.reset();send('invalid-save')}
    }else if(type==='play'){
      player.play(data.move);
    }else throw Error('command');
    const state=player.state();
    const reply=!data.over&&!state.finished&&state.side!==data.human;
    send('board',{state,reply});
    if(reply){
      const decision=player.search();
      player.play(decision.choice);
      send('move',{state:player.state(),decision});
    }
  }catch(err){send('error',{message:err.message})}
};
