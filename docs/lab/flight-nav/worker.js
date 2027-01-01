import createFlight from './flight.mjs';
import {setup,record} from './setup.mjs';
import {FlightTape,limit} from './tape.mjs';

let engine,source,integrity,pack,hasTrees=false,ready=false;
async function load(key) {
  const reply=await fetch(new URL(key,import.meta.url));
  if(!reply.ok)throw Error(key+' · '+reply.status);
  const a=await reply.arrayBuffer();
  if(integrity&&crypto.subtle){
    const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
    if(h!==integrity[key])throw Error(key+' · stale file');
  }
  return a;
}
const parse=a=>JSON.parse(new TextDecoder().decode(a));
async function start(){
  integrity=parse(await load('integrity.json'));
  const [wasmBinary,original]=await Promise.all([load('flight.bin'),load('code.json')]);
  source=parse(original);
  engine=await createFlight({wasmBinary});
  ready=true;
}
let chain=Promise.resolve();
async function dispatch({id,trial,config,at=0,cue}){
  if(!ready)await start();
  const result={id,trial};
  if(config){
    if(config.map==='forest'&&!hasTrees){
      engine.FS.writeFile('tree.ply',new Uint8Array(await load('forest.ply')));
      hasTrees=true;
    }
    const cfg=setup(config);
    const tape=new FlightTape(engine,source.events,cfg);
    pack={tape,trial};
    result.geometry=record(engine,1);
    result.code=source;
    result.cfg=cfg;
  }
  if(pack?.trial!==trial)return;
  const r=pack.tape.goto(Math.min(limit,Math.max(0,Math.trunc(at))),cue,(tick,time)=>{
    postMessage({id,trial,tick,time,busy:true});
  });
  const transfers=[r.path.buffer,r.seen.buffer];
  if(result.geometry)transfers.push(result.geometry.buffer);
  postMessage(Object.assign(result,r),transfers);
}
self.onmessage=({data})=>{
  chain=chain.then(()=>dispatch(data)).catch(e=>postMessage({id:data.id,trial:data.trial,error:String(e.message||e)}));
};
