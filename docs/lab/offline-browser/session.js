import {sources,variants} from './sources.js';
import {workbench} from './frame.js';

const cancelled=()=>new DOMException('Session closed','AbortError');
function program(signal){
  const w=new Worker(new URL('worker.js?v=hcu1',import.meta.url),{type:'module'});
  let seq=0,waiting;
  function reject(e){waiting?.reject(e);waiting=null}
  w.onmessage=({data:{id,data,error}})=>{
    if(id!==waiting?.id)return;
    if(error)reject(Error(error));
    else {waiting.resolve(data);waiting=null}
  };
  w.onerror=e=>reject(Error(e.message||'Python worker error'));
  w.onmessageerror=()=>reject(Error('Unreadable worker message'));
  const close=()=>{reject(cancelled());w.terminate()};
  signal.addEventListener('abort',close,{once:true});
  return {
    send(type,props){
      if(signal.aborted)return Promise.reject(cancelled());
      if(waiting){
        if(type!=='start')return Promise.reject(Error('Overlapping requests'));
        reject(cancelled());
      }
      return new Promise((resolve,reject)=>{
        const id=++seq;
        waiting={id,resolve,reject};
        w.postMessage({type,id,...props});
      });
    },close
  };
}

// One original program and one fresh synthetic page per trial. Nothing from
// the verification reports is imported here. Page snapshots are view-only.
export async function session({host,signal,folder,keep=true,title}){
  const files=await sources(signal,folder);
  const rpc=program(signal);
  let info;
  try{info=await rpc.send('boot',{files})}
  catch(e){rpc.close();throw e}
  let test=0,last=null,page;
  const assertCurrent=n=>{if(n!==test||signal.aborted)throw cancelled()};
  function close(){
    test++;page?.close();rpc.close();
  }
  signal.addEventListener('abort',close,{once:true});
  return {
    files,info,close,get page(){return page},
    async reset(seed,stage,forcePrefix=false){
      if(!info.plan.some(s=>s.seed===seed)||!Object.hasOwn(variants,stage))throw Error('Unknown HCU case');
      const n=++test;
      last=null;page?.close();
      const packet=await rpc.send('start',{seed,stage,forcePrefix});
      assertCurrent(n);
      if(packet.op!=='mount')throw Error('Missing case generator result');
      const {config,...record}=packet;
      page=workbench(host,files['workbench.html'],info.view,config,{keep,title});
      const response=await page.ready;
      assertCurrent(n);
      return last={...record,...response,skin:config.skin,latency:config.delay,pageSize:config.pageSize};
    },
    async next(){
      if(!last||last.last)throw Error('No active HCU step');
      const n=test;
      const packet=await rpc.send('reply',{value:last.result??null});
      assertCurrent(n);
      let response;
      if(packet.last){
        // browser.trial takes a final diagnostic VIEW after a failed grade.
        // It never reaches act and is outside the operation budget.
        if(packet.error){
          const check=await page.run('view');
          response={last_view:check.result,state:check.state};
        }else response={state:last.state};
      }else response=await page.run(packet.op,packet.args);
      assertCurrent(n);
      return last={...packet,...response};
    }
  };
}
