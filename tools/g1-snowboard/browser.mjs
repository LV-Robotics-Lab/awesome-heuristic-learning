// Compare the real gallery worker with a native run. Only test inputs cross
// into the page. The native trajectory and author CSV stay in Node.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';

const [site,checkout,nativeFile,output]=process.argv.slice(2);
if(!output)throw Error('Expected site URL, original checkout, native.json.gz and output report');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const origin=new URL(site).origin;
assert(['localhost','127.0.0.1'].includes(new URL(site).hostname));
const pins=JSON.parse(readFileSync(new URL('../../docs/lab/g1-snowboard/pins.json',import.meta.url)));
const native=JSON.parse(gunzipSync(readFileSync(nativeFile)));
assert.equal(native.revision,pins.sha);
const app=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-sync','--disable-extensions','--disable-software-rasterizer',
  '--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1']});

const tolerance={takeoff:.004,land:.004,heading:.2,final:.2,flip_deg:.2,ride_y:.1};
function allowed(a,b){
  if(a.passed!==b.passed)return false;
  if(!a.passed)return true;
  return Object.entries(tolerance).every(([k,v])=>a[k]===b[k]||
    a[k]!=null&&b[k]!=null&&Math.abs(a[k]-b[k])<=v);
}
function compare(a,b,before){
  let n=0,q=0,ctrl=0,force=0;
  const byStop=new Map(a.stops.map((s,i)=>[s.join('/'),i]));
  const delta=(x,y)=>Math.max(...x.map((v,i)=>Math.abs(v-y[i])));
  b.stops.forEach((s,j)=>{
    const i=byStop.get(s.join('/'));
    if(i==null||before&&s[4]/500>Math.min(a.result.land,b.result.land))return;
    // The combo calls target recursively. The state is identical at both returns.
    q=Math.max(q,delta(a.q[i],b.q[j]));
    ctrl=Math.max(ctrl,delta(a.ctrl[i],b.ctrl[j]));
    force=Math.max(force,delta(a.force[i],b.force[j]));
    n++;
  });
  return {matched_stops:n,qpos:q,requested_torque_Nm:ctrl,force_N:force};
}

try{
  const page=await app.newPage({serviceWorkers:'block'});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    const path=u.pathname.split('/media/sources/g1-snowboard/')[1];
    if(path&&Object.hasOwn(pins.files,path))return route.fulfill({path:join(checkout,path)});
    return route.continue();
  });
  await page.goto(new URL('lab/g1-snowboard/pins.json',site).href);
  const metadata=await page.evaluate(async()=>{
    const worker=new Worker(new URL('../program-view/worker.js',location.href),{type:'module'});
    function ask(packet){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Worker timeout')),95000);
        worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
        worker.onmessage=e=>{
          clearTimeout(timer);
          if(e.data.type==='error')reject(Error(e.data.why));
          else resolve(e.data);
        };
        worker.postMessage(packet);
      });
    }
    const {info}=await ask({type:'boot',id:'g1-snowboard'});
    if(!info.jspi)throw Error('Use a JSPI-capable Chrome build for the full comparison');
    const {src,geometry,...versions}=info;
    const meshes=geometry.entries.filter(x=>x.vertices);
    versions.meshes=meshes.length;
    versions.triangles=meshes.reduce((a,m)=>a+m.faces.length/3,0);
    const board=geometry.bodies.indexOf('board');
    let seq=0;
    window.trial=async payload=>{
      ++seq;
      const q=[],stops=[],ctrl=[],force=[],calls={};
      let boardError=0;
      for(let i=0;i<24;i++){
        const {batch}=await ask({type:i?'next':'start',seq,count:48,payload});
        for(const e of batch){
          if(!src[e.file]?.split('\n')[e.pos-1]?.trim())throw Error('Missing source location');
          if(e.bodies.length!==61*7||!e.bodies.every(Number.isFinite))throw Error('Invalid poses');
          for(let axis=0;axis<3;axis++)boardError=Math.max(boardError,Math.abs(e.bodies[3*board+axis]-e.q[36+axis]));
          q.push(e.q);ctrl.push(e.ctrl);force.push(e.force);
          stops.push([e.file,e.pos,e.kind,e.owner,e.tick]);
          for(const c of e.calls){
            const key=c.path.split(' › ').at(-1);
            calls[key]=(calls[key]||0)+c.n;
          }
          if(e.last)return {q,ctrl,force,stops,calls,boardError,result:e.result};
        }
      }
      throw Error('Unfinished run');
    };
    return versions;
  });
  const report={revision:pins.sha,native:native.native,browser:{chrome:app.version(),...metadata},
    native_matmul_warnings:[...new Set(native.rows.flatMap(r=>r.warnings))],tolerance,rows:[]};
  for(const a of native.rows){
    const b=await page.evaluate(c=>window.trial(c),a.config);
    const nominal=a.result.group==='nominal';
    const r={input:a.config,native:a.result,browser:b.result,
      same_classification:a.result.passed===b.result.passed&&a.result.errors===b.result.errors,
      within_nominal_limits:nominal?allowed(a.result,b.result)&&b.result.long_exit!==false:null,
      physics_steps:b.calls.mj_step,torque_updates:b.calls.control||b.calls.policy,
      contact_queries:b.calls.mj_contactForce,stops:b.stops.length,same_stops:same(a.stops,b.stops),
      max_abs_difference:compare(a,b,false),through_landing:compare(a,b,true),
      displayed_board_max_abs_error_m:b.boardError};
    assert(b.boardError<1e-5);
    assert.equal(r.physics_steps,2*r.torque_updates);
    report.rows.push(r);
    console.log(r.input.trick,r.input.method,r.input.slope,b.result.passed,r.same_classification,
      r.within_nominal_limits,r.same_stops,r.max_abs_difference.qpos,r.stops);
  }
  writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  assert.equal(report.rows.filter(x=>x.within_nominal_limits).length,14);
  assert(report.rows.every(r=>r.same_classification));
  assert(report.rows.every(r=>r.same_stops),'Source location or time differs');
}finally{await app.close()}
