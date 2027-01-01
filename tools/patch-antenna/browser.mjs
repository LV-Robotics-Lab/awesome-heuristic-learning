// Compare traced and untraced inference in a dedicated browser worker.
// Keep the private arrays next to the user-supplied upstream files.
import {local} from '../dyno/local.mjs';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

if(!process.env.ANT)throw Error('Set ANT to the verified source directory');
const base=resolve(process.env.ANT);
const {page,origin,close,errors,version}=await local([base]);
try{
  const count=Number(process.env.COUNT||128);
  if(!Number.isInteger(count)||count<1||count>128)throw Error('Invalid count');
  const result=await page.evaluate(async({count,live})=>{
    const script=`import {engine} from '${location.origin}/lab/patch-antenna/engine.js';
    import {meta} from '${location.origin}/lab/patch-antenna/manifest.js';
    try{
      const files=${live}?undefined:await Promise.all(Object.keys(meta.files).map(async n=>
        new File([await (await fetch('${location.origin}/private/'+n)).blob()],n.split('/').at(-1))));
      const runner=await engine(files,status=>postMessage({note:status}));
      const {versions,labels,digest,decoded}=runner.info;
      postMessage({note:JSON.stringify({versions,digest,decoded})});
      const rows=[],outputs=[],traces=[];
      const start=performance.now();
      for(let i=0;i<${count};i++){
        for(const v of [9,10]){
          const [rmse,rel,phase,field]=runner.evaluate(i,v);
          const branch=runner.run(i,v);
          const {metrics,events,calls,marks}=branch;
          const a=[rmse,rel,phase];
          if(metrics.some((x,k)=>x!==a[k]))throw Error('Trace changed metrics '+i);
          if(calls.some(([p,file,name,f,l],id)=>p>=id||events[f][2]!=='in'||events[f][0]!==id||
              events[l][0]!==id||!['out','yield'].includes(events[l][2])))throw Error('Bad call ancestry');
          if(!marks.every(([at],k)=>k===0||at>marks[k-1][0]))throw Error('Milestones out of order');
          const solved=marks.find(([at,tag])=>tag==='power')[3];
          if([...solved.field.flat(),...solved.pred].some((x,k)=>Math.abs(x-field[k])>5.1e-9))
            throw Error('Trace field drift '+i);
          if(marks.at(-1)[1]!=='result'||marks[0][1]!=='mask')throw Error('Missing endpoints');
          if(i===0)postMessage({note:JSON.stringify([v,calls.length,events.length,marks.map(m=>m[1])])});
          rows.push([v,...labels[i],...a]);
          outputs.push(field);
          traces.push([calls.length,events.length,marks.length]);
        }
        if(i%8===7)postMessage({note:[i+1,Math.round(performance.now()-start)+' ms'].join(' ')});
      }
      postMessage({result:{versions,digest,decoded,rows,traces,outputs}});
    }catch(err){postMessage({error:String(err)+'\\n'+err.stack})}`;
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    try{
      return await new Promise((resolve,reject)=>{
        worker.onmessage=({data:d})=>{
          if(d.error)reject(new Error(d.error));
          else if(d.note)console.log(d.note);
          else resolve(d.result);
        };
        worker.onerror=e=>reject(new Error(e.message||'Worker failed'));
      });
    }finally{worker.terminate();URL.revokeObjectURL(url)}
  },{count,live:!!process.env.LIVE});
  assert.deepEqual(errors,[]);
  assert.equal(result.rows.length,count*2);
  console.log('Completed',result.rows.length,version,result.versions);
  if(count===128){
    writeFileSync(resolve(base,'browser.json'),JSON.stringify({version,...result}));
  }
}finally{await close()}
