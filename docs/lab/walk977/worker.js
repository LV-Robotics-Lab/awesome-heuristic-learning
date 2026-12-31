import {init} from './engine.js';

// The worker owns Python, the physics world and the one live generator.
// Handle one packet at a time. Earlier model loads cannot overtake a reset.
const aborter=new AbortController();
let driver,current,chain=Promise.resolve();
async function handle({type,seq,config,count,one,push}){
  if(type==='boot'){
    driver=await init(aborter.signal);
    postMessage({type,info:driver.info});
  }else if(type==='start'){
    current=seq;
    const init=await driver.start(config);
    postMessage({type,seq,init},[init.body.buffer]);
  }else if(type==='run'&&current===seq){
    const packet=driver.next(count,one,push);
    const transfer=packet.rows.flatMap(r=>r[4]?[r[4].buffer]:[]);
    postMessage({type,seq,packet},transfer);
  }
}
self.onmessage=({data})=>{
  chain=chain.then(()=>handle(data)).catch(e=>postMessage({type:'error',seq:data.seq,message:String(e.message||e).slice(-360)}));
};
