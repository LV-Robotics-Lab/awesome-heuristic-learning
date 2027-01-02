import {advance,fingerprint,hex,instance,start,unpack,unzip,width} from './codec.mjs';

// The engine receives the world, initial state and controller constants only.
// Route outcomes never enter the worker. Digests flow out after the last step.
let active, running=false, requested=0, loaded=null;
async function get(path){
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error(path+' · HTTP '+r.status);
  return new Uint8Array(await r.arrayBuffer());
}
async function engine(hashes){
  const [moduleData,baseData]=await Promise.all([get('engine.bin').then(unzip),get('tracks/base.bin')]);
  if(await fingerprint(moduleData)!==hashes.engine || await fingerprint(baseData)!==hashes.base)throw Error('Engine input digest');
  return {module:await WebAssembly.compile(moduleData),base:await unzip(baseData)};
}
async function setup(data){
  const token=active={generation:data.generation,parts:[]};
  requested=0;
  if(!/^[ast]\d\d$/.test(data.id))throw Error('Unknown course');
  const [{module,base},raw]=await Promise.all([
    loaded??=engine(data.hashes),get('tracks/'+data.id+'.bin').then(unzip)
  ]);
  if(active!==token)return;
  const {world,setup}=unpack(base,raw);
  const inputs=new Uint8Array(world.length+setup.length);
  inputs.set(world);inputs.set(setup,world.length);
  if(await fingerprint(inputs)!==data.hashes.raw)throw Error('Track input digest');
  if(active!==token)return;
  const e=instance(module,world);
  start(e,world,setup,data.id[0]==='a');
  token.e=e;
  postMessage({type:'open',generation:token.generation,world,setup,module},[world.buffer,setup.buffer]);
  requested=1;
  pump();
}
function fail(reason){
  postMessage({type:'error',generation:active?.generation,message:String(reason)});
}
async function pump(){
  if(running||!active?.e||active.finished)return;
  running=true;
  try{
    const token=active,{e,generation}=token;
    while(active===token && !token.finished && e.count()<requested){
      const {rows,proof,end,state}=advance(e);
      if(!rows.length || rows.length%width)throw Error('Missing control samples');
      const chunk=new Uint8Array(await crypto.subtle.digest('SHA-256',proof));
      if(active!==token)return;
      token.parts.push(chunk);
      const block=rows.slice();
      let digest=null;
      if(state){
        token.finished=true;
        const bytes=new Uint8Array(token.parts.length*32);
        token.parts.forEach((part,i)=>bytes.set(part,i*32));
        digest=hex(await crypto.subtle.digest('SHA-256',bytes));
      }
      postMessage({type:'block',generation,block,end,state,digest},[block.buffer]);
      // Allow pause, reset and jumps between batches, including on cached pages.
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }catch(error){active.finished=true;fail(error)}
  finally{
    running=false;
    if(active?.e&&!active.finished&&active.e.count()<requested)pump();
  }
}
onmessage=({data})=>{
  if(data.type==='open'){
    setup(data).catch(error=>{
      if(active?.generation===data.generation){loaded=null;fail(error)}
    });
  }else if(data.type==='run'&&data.generation===active?.generation){
    requested=data.until;
    pump();
  }
};
