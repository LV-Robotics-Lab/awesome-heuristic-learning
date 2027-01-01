import {original,verified} from '../upstream.js';
import {execute,expected} from './fit.js';

const repo='troy-writes-code/ethanol-in-7-lines',sha='439c94b1b1b794add5d1607d347da0983bfa5d5f';
const spec={repo,sha,path:'ridge958.py',file:'ethanol-ridge958.py',
  digest:'05cdf14b1ec29c30cf934c041628a93cb5dd973ee3cddac4277a8df6bf9e627d',
  timeout:3500,signal:new AbortController().signal};
async function split(name,count,digest){
  const r=await fetch(new URL(name+'.bin',import.meta.url));
  if(!r.ok)throw Error('Missing '+name+' data');
  const stream=r.body.pipeThrough(new DecompressionStream('deflate-raw'));
  const bytes=await verified(await new Response(stream).arrayBuffer(),digest);
  const records=new TextDecoder().decode(bytes).split('@data')[1].trim().split(/\r?\n/);
  if(records.length!==count)throw Error('Unexpected split size');
  const labels=new Uint8Array(count);
  const rows=records.map((r,i)=>{
    const [x,y]=r.split(':');
    const row=Float64Array.from(x.split(','),Number);
    if(row.length!==1751||row.some(v=>!Number.isFinite(v))||!/^[1-4]$/.test(y))throw Error('Bad spectrum');
    labels[i]=+y-1;
    return row;
  });
  return {rows,labels};
}

let train,test,iterator,seq;
async function boot(){
  const script=new URL('./fit.js',import.meta.url);
  const [a,b,js,py]=await Promise.all([
    split('train',504,'14434896ad4626ca2d13b344da9585787692d84236fa65e65a82fc201fa5f9ab'),
    split('test',500,'6173ff098f9bcccf50b754c3f22258e48b7863722653100c2b1f9ad36affe17e'),
    fetch(script).then(r=>r.text()),
    original(spec).then(b=>new TextDecoder().decode(b)).catch(()=>null)
  ]);
  train=a;test=b;
  const files={'fit.js':{text:js,link:script.href,title:'fit.js · Browser',archive:true}};
  if(py)files['ridge958.py']={text:py,link:'https://github.com/'+repo+'/blob/'+sha+'/ridge958.py',title:'ridge958.py · R05_02'};
  postMessage({type:'ready',info:{files}});
}
onmessage=async({data:d})=>{
  try{
    if(d.type==='boot')return await boot();
    if(d.type==='start'){
      seq=d.seq;
      iterator=execute(train,test,d.payload.i);
    }
    if(d.seq!==seq)return;
    const batch=[];
    for(let n=0;n<d.count;n++){
      const next=iterator.next();
      if(next.done)break;
      const e=next.value;
      if(e.last){
        const ids=e.data.pred.map(i=>i+1);
        await verified(ids,expected);
        e.data.hashMatch=true;
      }
      batch.push(e);
      if(e.last)break;
    }
    postMessage({type:'batch',batch,seq:d.seq});
  }catch(e){postMessage({type:'error',why:e.message,seq:d.seq})}
};
