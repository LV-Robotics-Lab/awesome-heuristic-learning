// Negative controls. Deliberately corrupt local responses without editing any
// input files. No network request leaves the loopback test server.
import {launch} from './serve.mjs';

const file=process.argv[2];
if(!file)throw Error('node integrity.mjs /path/to/365b.py');
await launch(file,async(page,origin,chrome)=>{
  await page.goto(origin+'/empty');
  const report=await page.evaluate(async()=>{
    const [{inputs,controller},{settings,first,total}]=await Promise.all([
      import('./lab/pen/ws/source.js'),import('./lab/pen/ws/options.js')
    ]);
    const check=(b,s)=>{if(!b)throw Error(s)};
    const signal=new AbortController().signal;
    const lookup=await inputs(signal);
    const valid=[first,first+713,first+total-1];
    for(const seed of valid)check(lookup(seed).q.length===7,'Bad release');
    const invalid=[first-1,first+total,first+0.5,first>>>0,NaN,Infinity,null];
    for(const seed of invalid){
      let rejected=false;
      try{lookup(seed)}catch(e){rejected=e instanceof RangeError}
      check(rejected,'Accepted invalid seed');
    }
    const fetchOK=window.fetch;
    const copy=new Uint8Array(await (await fetchOK('/media/sources/365b.py.txt')).arrayBuffer());
    const tested=[];
    let access=0;
    const interpreter=()=>({get FS(){access++;throw Error('Unchecked source')}});
    for(const file of ['draws.bin','policy.py.txt','bridge.py.txt','motion_oracle.py.txt','365b.py.txt']){
      const urls=[];
      window.fetch=async (path,opts)=>{
        const u=new URL(path,location.href);
        if(u.origin===location.origin&&!u.pathname.endsWith('/'+file))return fetchOK(path,opts);
        check(file==='365b.py.txt'||u.origin===location.origin,'Unexpected public request');
        urls.push(u.hostname);
        const bytes=u.origin===location.origin?new Uint8Array(await (await fetchOK(path,opts)).arrayBuffer()):copy.slice();
        bytes[bytes.length-1]^=1;
        return new Response(bytes);
      };
      let rejected=false;
      try{
        if(file==='draws.bin')await inputs(signal);
        else await controller(settings(file==='365b.py.txt'?'whole-base':'whole'),signal,interpreter);
      }catch(e){rejected=e.message==='Source digest mismatch'}
      finally{window.fetch=fetchOK}
      check(rejected&&access===0,'Changed input accepted '+file);
      tested.push({file,hostsSimulated:urls});
    }
    return {valid,invalidCount:invalid.length,tested,interpreterWrites:access};
  });
  console.log(JSON.stringify({chrome,...report},null,2));
});
