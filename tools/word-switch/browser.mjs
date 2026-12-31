// Run the site's real module worker. Native data stays in Node for comparison.
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isDeepStrictEqual as equal} from 'node:util';
import assert from 'node:assert/strict';

const [url,input,output]=process.argv.slice(2);
if(!output)throw Error('Usage: node browser.mjs http://127.0.0.1:8000/ native.json.gz report.json');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const {suite,...report}=JSON.parse(gunzipSync(readFileSync(input)));
const pins=JSON.parse(readFileSync(new URL('../../docs/lab/word-switch/pins.json',import.meta.url)));
assert.equal(pins.sha,report.upstream);
assert.deepEqual(suite.map(t=>t.input),JSON.parse(readFileSync(new URL('trials.json',import.meta.url))));
const app=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-software-rasterizer','--disable-sync','--no-first-run',
  '--disable-background-networking','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const page=await app.newPage({serviceWorkers:'block'});
  await page.goto(new URL('lab/word-switch/pins.json',url).href);
  const versions=await page.evaluate(async()=>{
    const worker=new Worker(new URL('../program-view/worker.js',location.href),{type:'module'});
    const next=msg=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Worker timeout')),60000);
      worker.onmessage=({data})=>{
        clearTimeout(timer);
        if(data.type==='error')reject(Error(data.why));
        else resolve(data);
      };
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage(msg);
    });
    const {info}=await next({type:'boot',id:'word-switch'});
    const {src,...versions}=info;
    if(!info.jspi)throw Error('This comparison expects a JSPI-capable Chrome build');
    let seq=0;
    window.episode=async payload=>{
      ++seq;
      const rgb=[],q=[],stops=[];
      for(let i=0;i<40;i++){
        const {batch}=await next({type:i?'next':'start',seq,payload,count:48});
        for(const e of batch){
          if(!src[e.file]?.split('\n')[e.pos-1]?.trim())throw Error('Bad source location');
          if(e.rgb){
            const bytes=await crypto.subtle.digest('SHA-256',e.rgb);
            const digest=[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);
            if(e.rgb.length!==624000||digest!==e.digest)throw Error('Damaged sensor transfer');
            rgb.push(digest);
          }
          q.push(e.q);
          stops.push([e.file,e.pos,e.kind,e.owner,e.tick]);
          if(e.last)return {q,stops,rgb,history:e.history,result:e.result};
        }
      }
      throw Error('Unfinished episode');
    };
    return versions;
  });
  report.browser={chrome:app.version(),...versions};
  report.comparisons=[];
  for(const native of suite){
    const web=await page.evaluate(c=>window.episode(c),native.input);
    const sameStops=equal(native.stops,web.stops);
    const deltas=sameStops?{translation_mm:0,quaternion_component:0}:null;
    if(sameStops)web.q.forEach((q,i)=>{
      assert.equal(q.length,117);
      q.forEach((n,j)=>{
        const d=Math.abs(n-native.q[i][j]);
        assert(Number.isFinite(d));
        if(j<5||(j-5)%7<3)deltas.translation_mm=Math.max(deltas.translation_mm,d*1000);
        else deltas.quaternion_component=Math.max(deltas.quaternion_component,d);
      });
    });
    const row={input:native.input,native:native.result,browser:web.result,
      archive_differences:native.archive_differences,observations:native.rgb.length,
      equal_rgb_digests:equal(web.rgb,native.rgb),equal_actions_and_history:equal(web.history,native.history),
      equal_results:equal(web.result,native.result),stops:web.stops.length,
      equal_stops:sameStops,max_abs_difference:deltas};
    report.comparisons.push(row);
    console.log(row.native.policy,row.native.mode,row.native.seed,row.browser.final,row.stops,
      row.equal_rgb_digests,row.equal_actions_and_history,row.equal_results,sameStops,deltas?.translation_mm);
    if(!sameStops){
      const i=native.stops.findIndex((s,i)=>!equal(s,web.stops[i]));
      console.log('first stop mismatch',i,native.stops[i],web.stops[i]);
    }
  }
  writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  assert(report.comparisons.every(x=>x.equal_rgb_digests&&x.equal_actions_and_history&&x.equal_results&&x.equal_stops&&
    !x.archive_differences?.length&&x.max_abs_difference.translation_mm<=1e-4&&x.max_abs_difference.quaternion_component<=1e-6));
}finally{await app.close()}
