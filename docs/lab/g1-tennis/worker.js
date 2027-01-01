import {prepare} from './core.js';
let api,frame,session=-1,ended=false;
const send=(type,fields)=>postMessage({type,session,...fields},fields.frames?.map(f=>f.pose.buffer)||[]);
function tick(move){
  const f=JSON.parse(frame(move));
  f.pose=api.pose();
  ended=!!f.result;
  return f;
}
let queue=Promise.resolve();
async function handle({type,seq,config,count}){
  if(type==='start'){
    session=seq;
    frame?.destroy();
    frame=null;
    api??=await prepare();
    const info=await api.reset({...config,trace:true});
    frame=api.py.globals.get('frame');
    send('init',{core:api.core,info,frames:[tick(false)]});
  }else if(type==='pull'&&seq===session){
    const frames=[];
    for(let i=0;i<count&&!ended;++i)frames.push(tick(true));
    send('batch',{frames});
  }
}
onmessage=({data})=>{
  queue=queue.then(()=>handle(data)).catch(e=>{
    send('error',{message:String(e.stack||e).slice(0,1350)});
  });
};
