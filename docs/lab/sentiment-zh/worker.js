import {inspect,dictionary} from './engine.mjs';

let events=[],cursor=0;
async function read(path){
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok)throw Error('Source HTTP '+response.status);
  return response.text();
}
onmessage=async({data:{type,payload,seq,count}})=>{
  try{
    if(type==='boot'){
      const [source,table]=await Promise.all([read('./classifier.js.txt'),read('./table.mjs')]);
      postMessage({type:'ready',info:{source,raw:table.replace(/\nexport \{HL_RAW_RULES\};\s*$/,'\n'),table:dictionary}});
      return;
    }
    if(type==='start'){
      cursor=0;
      events=inspect(payload.text,payload.abstain).events;
      // A frame can only see evidence already added at this program counter.
      let n=0;
      for(const e of events){
        if(e.ordinal)n=e.ordinal;
        e.n=n;
      }
    }
    const batch=events.slice(cursor,cursor+count);
    cursor+=batch.length;
    postMessage({type:'batch',seq,batch});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
