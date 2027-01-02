// Exercise the same worker used by the gallery. The oracle stays in Node.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const [base,input,output]=process.argv.slice(2);
 const wanted=fs.readFileSync(input,'utf8').trim().split('\n').map(x=>JSON.parse(x));
 assert.equal(wanted.length,2400);
 const b=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
 try{
  const p=await b.newPage();await p.goto(new URL('lab/kori-grid/trace.py',base).href);
  const {tasks,src,...meta}=await p.evaluate(async()=>{
    const worker=window.worker=new Worker('./worker.js',{type:'module'});
    window.job=(m)=>new Promise((resolve,reject)=>{
      worker.onmessage=({data:d})=>d.type==='error'?reject(new Error(d.why)):resolve(d);
      worker.onerror=e=>reject(Error(e.message));worker.postMessage(m);
    });
    return (await job({type:'boot'})).info;
  });
  console.log(meta);
  const recorded=fs.existsSync(output)?fs.readFileSync(output,'utf8').trim().split('\n').filter(Boolean).length:0;
  for(let i=recorded;i<wanted.length;i+=10){
    const payload=wanted.slice(i,i+10).map(([id,seed,version])=>({task:tasks.findIndex(x=>x.id===id),seed,version}));
    const got=await p.evaluate(async payload=>(await job({type:'check',payload})).value,payload);
    for(const [j,v] of got.entries()){
      const [task,seed,version,oracle]=wanted[i+j];
      if(v[3]!==oracle[3]||v[4]!==oracle[4]||v[0]!==oracle[0])console.log('diff',task,seed,version,v[0],oracle[0],v[1],oracle[1]);
      fs.appendFileSync(output,JSON.stringify([task,seed,version,v])+'\n');
    }
    if((i+got.length)%100===0)console.log(i+got.length,wanted[i][0],wanted[i][2]);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
