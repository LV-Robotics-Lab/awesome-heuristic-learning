import {original} from '../upstream.js';
import {repo,sha,hashes,src,loop,readable} from './pins.js';
import {workerBody} from './trace.js';

// One audited pair of programs, one short-lived classic worker.
// The samples, labels and hidden human endings stay out of this scope.
export async function init(signal,{terminal=false}={}){
  const decoder=new TextDecoder('utf-8',{fatal:true});
  async function file(path){
    const bytes=await original({repo,sha,path,file:'sketch-4kb/'+path,digest:hashes[path],timeout:14000,signal});
    return decoder.decode(bytes);
  }
  const [compact,helper,reference]=await Promise.all([file(src),file(loop),file(readable).catch(()=>null)]);
  const files={[src]:compact,[loop]:helper};
  if(reference)files[readable]=reference;
  signal.throwIfAborted();
  const text=workerBody(compact,helper);
  const url=URL.createObjectURL(new Blob([text],{type:'text/javascript;charset=utf-8'}));
  const child=new Worker(url,{name:'Sketch · 4066 bytes'});
  let rejectActive,timer;
  function release(){clearTimeout(timer);child.terminate();URL.revokeObjectURL(url)}
  signal.addEventListener('abort',()=>{release();rejectActive?.(signal.reason)},{once:true});
  function exchange(message){
    return new Promise((resolve,reject)=>{
      rejectActive=reject;
      const stop=why=>{release();reject(Error(why))};
      timer=setTimeout(()=>stop('Sketch operation timed out'),10000);
      child.onerror=e=>{e.preventDefault();stop(e.message||'Sketch worker failed')};
      child.onmessage=({data})=>{
        clearTimeout(timer);rejectActive=null;
        if(data.problem)reject(Error(data.problem));
        else resolve(data);
      };
      if(message)child.postMessage(message);
    });
  }
  const boot=await exchange();
  URL.revokeObjectURL(url);
  if(!boot.ready)throw Error('Sketch did not start');
  return {
    info:{files},
    run({s,hand}){
      let input={s,hand},request=1,queue=[];
      return {
        requestStops(n){request=n},
        async next(){
          do{
            if(queue.length)return {done:false,value:queue.shift()};
            const packet=await exchange({input,count:terminal?256:request,terminal});
            queue=packet.events;
            input=null;request=1;
          }while(terminal&&!queue.length);
          if(!queue.length)throw Error('Missing trace event');
          return {done:false,value:queue.shift()};
        },
        return(){queue=[];return {done:true}}
      };
    }
  };
}
