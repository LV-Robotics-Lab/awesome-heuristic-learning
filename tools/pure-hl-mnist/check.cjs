const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const runs=require('./results.json').runs;
(async()=>{
  const b=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome'});
  try{
    const p=await b.newPage();
    p.on('pageerror',e=>console.log(e.message));
    await p.goto(new URL('lab/pure-hl-mnist/engine.py',process.argv[2]).href);
    const report=await p.evaluate(async()=>{
      const worker=new Worker('worker.js',{type:'module'});
      const ask=(type,payload)=>new Promise((resolve,reject)=>{
        worker.onerror=e=>reject(Error(e.message));
        worker.onmessage=({data})=>data.type==='error'?reject(Error(data.why)):resolve(data);
        worker.postMessage({type,payload,count:48,seq:1});
      });
      await ask('boot');
      const results={};
      for(const size of [577,300,999]){
        const predictions=[];
        for(let i=0;i<100;i++){
          const {batch}=await ask('start',{size,offset:i*784});
          if(!batch.at(-1).last||batch.slice(0,-1).some(x=>x.digit!=null))throw Error('Early or missing digit');
          const path=batch.flatMap(r=>r.calls.map(c=>c.path));
          if(!path.includes('classify › np.argmin')||path.includes('classify › np.fft.irfftn')!==(size===300))throw Error('Call path');
          predictions.push(batch.at(-1).digit);
        }
        results[size]=predictions;
      }
      worker.terminate();
      return results;
    });
    for(const [size,out] of Object.entries(report)){
      assert.deepEqual(out,Object.values(runs[size]).flatMap(x=>x.first20));
      console.log(size,'100/100 agree');
    }
  }finally{await b.close()}
})();
