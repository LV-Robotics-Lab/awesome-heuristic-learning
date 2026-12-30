// Browser and Node both run the JS vision, controller and 3.3.7 reactor.
import {World,getRuntime,scenarios,download} from '../../docs/lab/gaofive/world.js';
import {evaluate} from '../../docs/lab/gaofive/gao.js';

const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),v=>v.toString(16).padStart(2,'0')).join('');
export async function sweep({read=download(),write,tasks=['jepa','cube','marker','airpods','tracking'],indices=Array.from({length:100},(_,i)=>i)}){
  const rt=await getRuntime(read);
  for(const task of tasks){
    const samples=await scenarios(read,task);
    for(const index of indices){
      const tr=new World(rt,samples(index));
      const reads=[];
      try{
        for(const key of evaluate(tr,key=>key)){
          if(key==='see')reads.push([tr.at,await digest(tr.pixels)]);
        }
        await write({task,index,seed:tr.seed,...tr.result,frames:tr.clock,reads});
      }catch(error){await write({task,index,seed:tr.seed,error:String(error),frames:tr.clock,reads})}
    }
  }
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('benchmark.mjs')){
  const {readFileSync}=await import('node:fs');
  const read=async key=>new Uint8Array(readFileSync(new URL('../../docs/lab/gaofive/'+key,import.meta.url))).buffer;
  await sweep({read,write:record=>console.log(JSON.stringify(record))});
}
