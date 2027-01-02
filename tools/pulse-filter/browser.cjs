const {chromium}=require('playwright');
const {readFileSync,writeFileSync}=require('fs');
const assert=require('node:assert/strict');
const base64=readFileSync(process.argv[2]).toString('base64');
const native=JSON.parse(readFileSync(__dirname+'/verified.json'));
const url=new URL('lab/pulse-filter/',process.env.BASE||'http://localhost:4322/');

async function test(){
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
  try{
    const p=await browser.newPage();const errs=[];
    p.on('console',m=>{if(m.type()==='log')console.log(m.text())});
    p.on('pageerror',e=>errs.push(e.message));
    await p.goto(new URL('trace.py.txt',url).href);
    const observed=await p.evaluate(async ([expected,data])=>{
      const ref=new DataView(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
      let offset=0;
      const worker=new Worker('./worker.js',{type:'module'});
      const request=msg=>new Promise((ok,bad)=>{
        worker.onmessage=({data})=>data.type==='error'?bad(Error(data.why)):ok(data);
        worker.onerror=e=>bad(Error(e.message));
        worker.postMessage(msg);
      });
      const {info}=await request({type:'boot'});
      const results={};
      let seq=0;
      for(const [name,stats] of Object.entries(expected)){
        const [file,split]=name.split('#'),detect=file.startsWith('sensor/');
        const group=(detect?'detect/':'clean/')+split;
        const lines=new Set(info.lines[file].map(([pos])=>pos));
        const bin=new DataView(new ArrayBuffer(stats.samples*12));
        let tp=0,fp=0,fn=0,mae=0,frames=0,stops=0,malformed=0,maxError=0;
        for(let index=0;index<info.names[group].length;index++){
          let d={type:'start',seq:++seq,payload:{file,group,index},count:2200};
          let final=false;
          while(!final){
            const {batch}=await request(d);
            if(!batch.length)throw Error('Expected next sample');
            d={type:'next',seq,count:2200};
            for(const e of batch){
              stops++;
              if(!lines.has(e.pos)||!e.owner.startsWith('step'))malformed++;
              if(!e.cycleEnd)continue;
              bin.setInt32(frames*12,e.x,true);
              bin.setFloat64(frames*12+4,Number(e.y),true);
              frames++;
              if(!detect){
                if(e.x!==ref.getInt32(offset,true)||e.target!==ref.getFloat64(offset+4,true))throw Error('Signal differs '+name);
                maxError=Math.max(maxError,Math.abs(e.y-ref.getFloat64(offset+12,true)));
                offset+=20;
                mae+=Math.abs(e.target-e.y);
              }
              if(e.last){
                if(detect){tp+=e.tp;fp+=e.fp;fn+=e.fn}
                final=true;
              }
            }
          }
        }
        const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bin.buffer)),n=>n.toString(16).padStart(2,'0')).join('');
        const common={samples:frames,stops,malformed,sha256};
        results[name]=detect?{...common,tp,fp,fn}:{...common,mae:mae/frames,maxError};
        console.log(name,frames,malformed,sha256===stats.sha256?'exact':'different',detect?tp:mae/frames);
      }
      if(offset!==ref.byteLength)throw Error('Reference length');
      worker.terminate();
      return results;
    },[native.scores,base64]);
    const report={browser:browser.version(),revision:native.revision,scores:observed};
    writeFileSync(__dirname+'/browser.json',JSON.stringify(report,null,2)+'\n');
    assert.deepEqual(errs,[]);
    for(const [k,row] of Object.entries(observed)){
      const n=native.scores[k];
      assert.equal(row.samples,n.samples);assert.equal(row.malformed,0);
      if(n.mae!=null)assert(Math.abs(n.mae-row.mae)<1e-8&&row.maxError<1e-8,k);
      else for(const v of ['tp','fp','fn','sha256'])assert.equal(row[v],n[v]);
    }
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
