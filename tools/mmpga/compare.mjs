
// node compare.mjs http://127.0.0.1:4331 /verified/york1to/mmpga /local/evidence
// Only compare completed runs. The browser cannot read the native evidence.
import {context} from './context.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [site,root,dir]=process.argv.slice(2);
const {page,origin,browser,errors}=await context(site,root);
const source=JSON.parse(readFileSync(join(dir,'native.json'))), stride=source.dimensions.nState;
const rows=Float64Array.from({length:40000*stride});
const raw=new Uint8Array(rows.buffer); let written=0;
const json=x=>JSON.stringify(x,null,2)+'\n';
function maxDiff(a,b,from,to,n){
  let max=0,step=0,index=0;
  for(let i=0;i<n;i++){
    for(let j=from;j<to;j++){
      const k=i*stride+j,d=Math.abs(a[k]-b[k]);
      assert(Number.isFinite(d));
      if(d>max){max=d;step=i+1;index=j-from}
    }
  }
  return {max,step,index};
}
const max=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
function summarize(j,obj,was,ref){
  const raw=readFileSync(join(dir,'local-'+j+'.f64'));
  const native=new Float64Array(raw.buffer,raw.byteOffset,raw.byteLength/8);
  const n=Math.min(obj.steps,ref.steps),k=stride-37;
  assert.equal(native.length,ref.steps*stride);
  assert.equal(written,obj.steps*stride*8);
  const head={};
  for(const [name,a,b] of [['robotQ',0,k],['ctrl',k,k+31],['object',k+31,k+34],['palm',k+34,k+37]]){
    head[name]=maxDiff(native,rows,a,b,n);
  }
  const records=was.map((s,i)=>{
    const q=ref.boundaries.at(s.index);
    return {id:s.index,timeDeltaMs:(s.n-q.n)*2,object:max(s.object,q.object),hand:max(s.hand,q.hand),
      xy:max(s.at.slice(0,2),q.at),yaw:Math.abs(s.at[2]-q.at[2]),jaw:Math.abs(s.gap-q.gap),
      contactMatch:s.contact===q.contact,supportMatch:s.support===q.support,
      nconDelta:s.ncon-q.ncon};
  });
  const shift=records.filter((v,i)=>i===0||v.timeDeltaMs!==records[i-1].timeDeltaMs);
  const delta={};
  for(const k of ['timeDeltaMs','object','hand','xy','yaw','jaw','nconDelta'])delta[k]=Math.max(...records.map(x=>Math.abs(x[k])));
  const release=ref.boundaries.findIndex(x=>'sensor' in x);
  const beforeRelease=records.filter(r=>r.id>=0&&r.id<=release+1);
  const maxHandThroughRelease=Math.max(...beforeRelease.map(r=>r.hand));
  const actions=JSON.parse(readFileSync(join(dir,'plans.json'))).cases[j];
  for(const r of shift)if(r.id>0)r.after=actions[r.id-1].path;
  const test={maxHandThroughRelease,way:j+1,comparedSteps:n,elapsedDifferenceMs:(obj.steps-ref.steps)*2,
    equalTimeMax:head,boundaryCount:records.length,expectedCount:ref.boundaries.length,boundaryAbsMax:delta,
    boundaryContactMatch:records.filter(x=>x.contactMatch).length,
    boundarySupportMatch:records.filter(x=>x.supportMatch).length,
    timingChanges:shift,result:obj};
  console.log(JSON.stringify(test));
  assert.equal(obj.ok,ref.ok);
  assert.equal(obj.support,ref.support);
  assert.equal(obj.disturbed,ref.disturbance);
  assert.equal(obj.score.fell,false);
  // These are engineering checks, separate from the original task pass/fail.
  // After release yaw and the free wrist diverge during the retreat.
  assert(delta.object<.002&&maxHandThroughRelease<.003&&Math.abs(obj.steps-ref.steps)<25);
  assert(delta.hand<.01&&Number.isFinite(head.ctrl.max));
  return test;
}
try{
  await page.route(origin+'/mmpga-measure',async route=>{
    const body=route.request().postDataBuffer();
    assert(body.length<=2*1024*1024);
    raw.set(body,written);written+=body.length;
    await route.fulfill({body:''});
  });
  await page.goto(origin+'/mmpga-test');
  const digest={sha:source.sha,chrome:browser.version(),runtime:'MuJoCo WASM 4.2.0',cases:[]};
  for(const j of [0,1]){
    written=0;
    const data=await page.evaluate(async j=>{
      const {prepare}=await import('/lab/mmpga/world.js');
      const {Execution}=await import('/lab/mmpga/controller.js');
      const world=await prepare(), w=world.open(),r=new Execution(w,j), {d,m}=r;
      const width=m.nq-r.free+m.nu+6,blob=new Float64Array(width*2000);
      const boundaries=[],tests=[];
      let count=0,armed=false,place=null;
      const flush=async()=>{
        if(count){
          const res=await fetch('/mmpga-measure',{method:'POST',body:blob.subarray(0,count)});
          if(!res.ok)throw Error('Data capture failed');
          count=0;
        }
      };
      try{
        for(const op of r.play()){
          if(op==='ready')armed=true;
          if(!armed)continue;
          if(op==='begin'||op==='score'){
            boundaries.push({index:op==='score'?-1:r.cursor,n:r.time(),at:r.at(),hand:r.hand(),object:r.object(),
              contact:r.has(),support:r.stands(),gap:r.left.wide(d),ncon:d.ncon});
          }
          if(op==='physics'){
            for(const part of [d.qpos.subarray(r.free),d.ctrl,d.xpos.subarray(3*r.hp,3*r.hp+3),d.site_xpos.subarray(3*r.site,3*r.site+3)]){
              blob.set(part,count);count+=part.length;
            }
            if(count===blob.length)await flush();
          }
          if(op==='probe'||op==='support'){
            tests.push({op,step:r.time()-250,met:r.stands(),contacts:r.objectContacts().filter(c=>!c.hand).map(c=>[c.distance,c.normal[2],c.force])});
          }
        }
        await flush();
        return {boundaries,result:r.result,tests};
      }finally{w.dispose()}
    },j);
    digest.cases.push({...summarize(j,data.result,data.boundaries,source.cases[j]),tests:data.tests});
  }
  assert.equal(errors.length,0);
  writeFileSync(join(dir,'browser.json'),json(digest));
}finally{await browser.close()}
