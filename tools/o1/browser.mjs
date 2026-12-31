// Node tools/o1/browser.mjs <directory containing node.json>
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {launch,site} from './context.mjs';
const out=resolve(process.argv[2]), ref=JSON.parse(readFileSync(resolve(out,'node.json')));
const {page,browser,ctx,errors}=await launch();
const base=new URL('lab/o1/',site).href,provenance=new Set();
page.on('response',r=>{
  const url=new URL(r.url());
  if(url.hostname!==site.hostname&&r.ok())provenance.add(url.hostname);
});
try{
  const py=process.env.O1_PYTHON||'python3',sources=process.env.O1_SOURCE;
  if(sources){
    await page.exposeFunction('compareO1',payload=>{
      const input=Buffer.from(payload,'base64');
      if(input.length>1250*2365*4)throw Error('Unexpected request');
      return new Promise((resolve,reject)=>{
        const peer=spawn(py,['-IB',fileURLToPath(new URL('./inputs.py',import.meta.url)),sources],{timeout:90000});
        let out='',err='';
        peer.once('error',reject);peer.stdin.on('error',reject);
        peer.stdout.on('data',buf=>{out+=buf});peer.stderr.on('data',buf=>{err+=buf});
        peer.once('close',(code,signal)=>{
          if(code!==0)return reject(Error('Python '+code+' '+signal+' '+err));
          try{resolve(JSON.parse(out))}catch(e){reject(e)}
        });
        peer.stdin.end(input);
      });
    });
  }
  await ctx.route('**/__o1-stats.mjs',r=>r.fulfill({
    path:fileURLToPath(new URL('./stats.mjs',import.meta.url)),contentType:'text/javascript'}));
  await ctx.route('**/__o1-check.mjs',r=>r.fulfill({contentType:'text/javascript',body:`
    import {createRuntime,verify} from '`+base+`runtime.js';
    import {windowTicks} from '`+base+`courses.js';
    import {pins} from '`+base+`pins.js';
    import {record,series,drive} from './__o1-stats.mjs';
    async function main(){
      if(`+Boolean(process.env.O1_NO_JSPI)+`)Object.defineProperty(WebAssembly,'Suspending',{value:undefined});
      const runtime=await createRuntime({graphics:true}),s=runtime.simulation;
      const results=[],plain=[],compare=`+Boolean(sources)+`;
      const blob=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));
      const a=blob(runtime.sources['docs/actuators.js']);
      const b=blob(runtime.sources['docs/simulation.js'].replace('./actuators.js',a));
      const c=blob(runtime.sources['docs/control.js']);
      const {Simulation}=await import(b),{controller}=await import(c);
      const key='docs/feedback.wasm';
      const wasm=await verify(key,await (await fetch('https://raw.githubusercontent.com/'+pins.source+'/'+pins.revision+'/'+key,{credentials:'omit',referrerPolicy:'no-referrer'})).arrayBuffer());
      let refused=false;
      const fake=wasm.slice(0);new Uint8Array(fake)[0]^=1;
      try{await verify(key,fake)}catch(e){refused=/SHA-256/.test(e.message)}
      if(!refused)throw Error('A changed controller was not rejected');
      const bare=new Simulation(s.mj,await controller(wasm,runtime.coefficients),s.xml,runtime.robot);
      for(const item of series(runtime.courses,windowTicks)){
        bare.load(runtime.courses[item.course],item.mu);
        const recordBare=record(bare,item);
        for(let i=0;i<item.horizon&&!bare.fell;i++){
          recordBare.before();
          bare.tick(drive(item.name,i));
          recordBare.after();
        }
        plain.push(await recordBare.finish());
      }
      bare.data.delete();bare.model.delete();
      for(const url of [a,b,c])URL.revokeObjectURL(url);
      for(const item of series(runtime.courses,windowTicks)){
        runtime.reset(item.course,item.mu);
        const stats=record(s,item),samples=compare?new Float32Array(item.horizon*2365):null;
        let pauses=0,jacobian=0,limit=0,substeps=0,expectedLatched=false;
        let entered=0,f0=0;
        for(let i=0;i<item.horizon&&!s.fell;i++){
          stats.before();if(samples)samples.set(s.obs,i*2365);
          const cmd=drive(item.name,i);
          let last,seq=[];
          await runtime.tick(cmd,e=>{
            if(e.hits.jacobian)jacobian+=e.hits.jacobian;
            if(e.hits.limit)limit+=e.hits.limit;
            if(e.tag==='physics')substeps++;
            if(e.tag==='action'){
              if(e.latched)entered++;
              const x=e.feature,o=e.obs,W=new Float32Array(runtime.coefficients);
              if(e.latched!==Boolean(expectedLatched||o[284]>Math.fround(1.38)||o[285]>Math.fround(1.38)))throw Error('Latch');
              expectedLatched=e.latched;
              if(x[0]!==1)throw Error('Feature pointer');
              // Check all 108 affine blocks at the start and at the full scheduled horizon if reached.
              // The actual gate weights also come from WASM in every interactive tick.
              if(i===0||i===item.horizon-1){
                for(let j=0;j<108;j++){
                  for(let k=1;k<=96;k++){
                    if(x[572+j*97+k]!==Math.fround(e.gates[j]*e.xy[k-1]))throw Error('Projection');
                  }
                }
                for(let j=0;j<29;j++){
                  let val=0;
                  for(let k=0;k<x.length;k++)val=Math.fround(val+Math.fround(x[k]*W[48819+29*k+j]));
                  const y=Math.min(W[369240+j],Math.max(W[369211+j],val));
                  if(!Number.isFinite(y))throw Error('Weights');
                  if(![0,1,9,10,13,14].includes(j)&&y!==e.action[j])throw Error('Unexpected output '+[j,y,e.action[j]]);
                  f0++;
                }
              }
            }
            last=e;seq.push(e.tag);
            if(e.pausable&&i===0){
              pauses++;
              return new Promise(r=>queueMicrotask(r));
            }
          });
          if(last.cycle!==s.count||last.tag!==(s.fell?'ground':'sense')||
             seq.join()!==('input,project,exp,action,targets,'+'pd,pla,physics,'.repeat(4)+'ground'+(s.fell?'':',sense')))throw Error('Timeline '+seq);
          if(last.body.time!==s.data.time)throw Error('Time');
          stats.after();if(samples)samples.set(s.last,i*2365+2336);
        }
        if(jacobian!==s.count*12||limit!==s.count*24||substeps!==s.count*4)throw Error('Missing calls');
        const result=await stats.finish();
        results.push({...result,pauses,latchedTicks:entered,checkedActions:f0});
        if(samples){
          const array=new Uint8Array(samples.buffer,0,s.count*2365*4);
          const base64=typeof array.toBase64==='function'?array.toBase64():btoa(Array.from(array,v=>String.fromCharCode(v)).join(''));
          results.at(-1).sameInput=await new Promise(resolve=>{
            self.onmessage=({data})=>resolve(data);
            postMessage({samples:base64});
          });
        }
        postMessage({log:[item.name,result.ticks,result.xyz[0].toFixed(3),result.fall,pauses]});
      }
      postMessage({done:{revision:pins.revision,jspi:runtime.jspi,results,plain}});
    }
    main().catch(e=>postMessage({error:String(e)+' '+e.stack}));
  `}));
  const harness=new URL('__o1-empty',site);
  await ctx.route(harness.href,r=>r.fulfill({contentType:'text/html',body:'<title>O1 tests</title>'}));
  await page.goto(harness.href);
  page.on('console',m=>{if(m.type()==='info')console.error(m.text())});
  const data=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const w=new Worker('./__o1-check.mjs',{type:'module'});
    const stop=setTimeout(()=>reject(Error('Timeout')),240000);
    w.onmessage=e=>{
      if(e.data.samples)return window.compareO1(e.data.samples).then(x=>w.postMessage(x),reject);
      if(e.data.log)return console.info(e.data.log.join(' '));
      clearTimeout(stop);w.terminate();
      if(e.data.error)reject(Error(e.data.error));else resolve(e.data.done);
    };
    w.onerror=e=>{clearTimeout(stop);reject(Error(e.message))};
  }));
  assert.equal(data.revision,ref.revision);
  data.chromium=browser.version();
  data.origins=[...provenance].sort();
  const plain=data.plain;
  delete data.plain;
  writeFileSync(resolve(out,'bare.json'),JSON.stringify({revision:data.revision,chromium:data.chromium,results:plain},null,2)+'\n');
  assert.equal(data.results.length,ref.results.length);
  for(const [i,r] of data.results.entries()){
    const base=plain[i];
    if(sources)assert.equal(r.sameInput.inputs,r.ticks);
    assert.equal(r.pauses,data.jspi?19:17);
    for(const key of Object.keys(base))assert.deepEqual(r[key],base[key],r.name+' · '+key);
  }
  assert.equal(errors.length,0);
  data.exactVsBare=plain.length;
  data.exactVsNode=ref.results.filter((r,i)=>Object.keys(r.hashes).every(k=>r.hashes[k]===data.results[i].hashes[k])).length;
  writeFileSync(resolve(out,'chrome.json'),JSON.stringify(data,null,2)+'\n');
  console.log('Confirmed '+data.results.length+' full loops against the browser original, including sensor inputs, targets, controls, link poses and each MuJoCo substep.',data.chromium,data.jspi);
}finally{await browser.close()}
