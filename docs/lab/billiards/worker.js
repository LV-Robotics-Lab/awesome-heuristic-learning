import {controller} from './controller.js';

const abort=new AbortController();
let app,session=0,done=true;

async function receive(q){
  if(q.action==='boot'){
    app=await controller(abort.signal);
    postMessage({type:'ready',versions:app.versions,sources:app.sources});
    return;
  }
  if(q.action==='start'){
    session=q.session;done=false;
    const sample=await app.start(q.group,q.seed);
    postMessage({type:'start',session,...sample},[sample.rgb.buffer]);
    return;
  }
  if(q.session!==session||done)return;
  const events=[];
  while(true){
    const e=app.next(q.action==='step'?q.batch:18800);
    events.push(e);
    done=e.kind==='done'||e.kind==='unreachable';
    if(done||q.action==='step')break;
    if(q.action==='strike'&&e.contacts?.some(([a,b])=>a==='tip'&&b==='orb0'))break;
    if(events.length>256)throw Error('Unexpected simulation length');
  }
  postMessage({type:'events',session,events,done});
}
let chain=Promise.resolve();
self.onmessage=({data})=>{
  chain=chain.then(()=>receive(data)).catch(error=>{
    postMessage({type:'error',message:String(error.message||error)});
  });
};
