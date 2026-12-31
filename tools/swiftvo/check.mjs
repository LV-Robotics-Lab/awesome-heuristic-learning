import {arg,base,launch} from './tools.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const file=fileURLToPath(new URL('./native.py',import.meta.url));
assert.ok(arg('--source'),'Pass --source /path/to/original/swiftvo.py');
const native=spawnSync(process.env.PYTHON||'python3',['-B',file,arg('--source'),'--pipe'],{
  maxBuffer:32*1024**2,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1',MKL_NUM_THREADS:'1'}});
assert.equal(native.status,0,String(native.stderr));
const ref=JSON.parse(native.stdout);
const browser=await launch();
const result={browser:browser.version(),native:ref.native,frames:ref.frames,live:0,review:0,detail:0,
  stops:0,fields:{},framesCompared:0,poses:0,terms:0,inputs:0,paths:0,maxPoseAbs:0};
function compare(a,b,key,location){
  if(typeof a==='number'){
    if(typeof b!=='number')throw Error(location+' missing numeric field');
    const item=result.fields[key]??={n:0,peak:0,scaled:0};
    const delta=Math.abs(a-b);
    const rel=delta/Math.max(1,Math.abs(a));
    item.n++;item.peak=Math.max(item.peak,delta);item.scaled=Math.max(item.scaled,rel);
    if(key==='pose'||key==='matrix')result.maxPoseAbs=Math.max(result.maxPoseAbs,delta);
    if(!(rel<1e-9))throw Error(location+' numeric mismatch '+a+' / '+b);
  }else if(Array.isArray(a)){
    if(!Array.isArray(b)||a.length!==b.length)throw Error(location+' length '+a.length+' / '+b?.length);
    for(let i=0;i<a.length;i++)compare(a[i],b[i],key,location+'.'+i);
  }else if(a&&typeof a==='object'){
    assert.deepEqual(Object.keys(b).sort(),Object.keys(a).sort(),location);
    for(const k of Object.keys(a))compare(a[k],b[k],key,location+'.'+k);
  }else if(a!==b)throw Error(location+' differs: '+String(a).slice(0,72)+' / '+String(b).slice(0,72));
}
try{
  const page=await browser.newPage();
  await page.route(new URL('vo-check.html',base).href,r=>r.fulfill({
    body:'<!doctype html><title>SwiftVO</title>',contentType:'text/html'}));
  await page.goto(new URL('vo-check.html',base).href);
  result.wasm=await page.evaluate(async()=>{
    const {init}=await import('./lab/swiftvo/engine.js');
    const {campus}=await import('./lab/swiftvo/input.js');
    const signal=new AbortController().signal;
    const [agent,frames]=await Promise.all([init(signal),campus(signal)]);
    window.audit=async(target,live)=>{
      const iterator=(live?agent.run:agent.review)({pixels:frames.pixels,target});
      const out=[];
      for(;;){
        const e=(await iterator.next()).value;
        out.push(e);if(e.last)break;
      }
      iterator.return();
      return JSON.stringify(out);
    };
    const {python,numpy,live}=agent.info;
    return {python,numpy,live};
  });
  assert.ok(result.wasm.live);
  for(let target=-1;target<ref.frames;target++){
    const [a,b]=await page.evaluate(async t=>{
      const a=await window.audit(t,true);
      const b=await window.audit(t,false);
      return [a,a===b];
    },target);
    assert.ok(b,'Buffered mode '+target);
    const arr=JSON.parse(a),plain=ref.events[target+1];
    assert.equal(arr.length,plain.length,'Target '+target);
    result.stops+=arr.length;
    if(target<0){result.live=arr.length;result.review=arr.length}
    else result.detail+=arr.length;
    for(let j=0;j<arr.length;j++){
      const x=arr[j],y=plain[j],where='target '+target+' event '+j+' L'+y.pos;
      assert.equal(x.pos,y.pos,where);
      assert.equal(x.owner,y.owner,where);
      assert.deepEqual(Object.keys(x).sort(),Object.keys(y).sort(),where);
      for(const k of Object.keys(x))compare(y[k],x[k],k,where+'.'+k);
      result.paths+=x.calls.reduce((s,p)=>s+p.n,0);
      if(x.kind==='input')result.inputs++;
      if(x.kind==='correct'&&target<0){
        assert.deepEqual(x.heads.map(h=>h.terms.length),[465,354,246]);
        result.terms+=1065;
      }
      if(x.kind==='pose'){
        result.poses++;
        if(target<0){
          result.framesCompared++;
          result.final={x:x.pose[0],z:x.pose[1],yawRad:x.pose[2],yawDeg:x.pose[2]*180/Math.PI};
        }
      }
    }
    console.log(target,arr.length,'stops, pose abs max',result.maxPoseAbs);
  }
  assert.equal(result.framesCompared,25);
  assert.equal(result.poses,50);
}finally{await browser.close()}
if(process.argv.includes('--save'))writeFileSync(new URL('./checks.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
