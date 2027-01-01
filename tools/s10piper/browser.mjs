// Read the complete numerical output in clean Chrome, then run pristine Python
// from the same package. Save vectors outside the gallery for analysis.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder,...filter]=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!folder)throw Error('browser.mjs http://127.0.0.1:4294/ OUT [lessons]');
fs.mkdirSync(folder,{recursive:true});
const plain=fs.readFileSync(new URL('./plain.py',import.meta.url),'utf8');
const browser=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'jiayi/',{waitUntil:'domcontentloaded'});
  await page.exposeFunction('writeRun',(id,r,bytes)=>{
    if(!/^[a-z_-]+$/.test(id))throw Error('unexpected name');
    fs.writeFileSync(path.join(folder,id+'.json'),JSON.stringify(r)+'\n');
    fs.writeFileSync(path.join(folder,id+'.f64'),Buffer.from(bytes,'base64'));
    console.log(id,r.ticks,r.events,r.guard?.tick,r.x,Math.round(r.duration));
  });
  const summary=await page.evaluate(async({base,filter,plain})=>{
    const module=await import(base+'lab/s10piper/engine.js');
    let py;
    const driver=await module.init(new AbortController().signal,'ascent',p=>py=p);
    const lessons=['ascent','descent','short','ramp_up','ramp_down','forward','backward','left','right','cw','ccw','reach','carry'];
    const done={};
    for(const name of filter.length?filter:lessons)for(const version of ['selected','initial']){
      const id=name+'-'+version,lesson=name==='short'?'descent':name,short=name==='short';
      const now=performance.now(),terrain=driver.start({lesson,version,short});
      const lines={},edges={},checks=[],values=[];
      let e,steps=0,events=0,guard=null,lastpos,result;
      do{
        e=driver.advance();events++;
        lines[e.pos]=(lines[e.pos]||0)+1;
        for(const {path,n} of e.calls)edges[path]=(edges[path]||0)+n;
        if(e.pos===56)result=e.raw;
        if(e.pos===2154)lastpos=e.raw;
        if(e.cycleEnd){
          if(++steps!==e.cycle||Math.abs(e.stage.time-e.cycle*.005)>1e-8)throw Error('Time mismatch');
          if(!guard&&e.stage.protection)guard={tick:steps,kind:e.stage.protection,pitch:e.stage.pitch*180/Math.PI};
          if(lastpos){checks.push([steps,lastpos,e.stage.pitch*180/Math.PI]);lastpos=null}
          values.push(...driver.state());
        }
      }while(!e.last);
      if(edges['rollout.run › World.step › mj.mj_step']!==steps)throw Error('Wrong step count');
      const a=Float64Array.from(values);
      const r={...result,loss:e.raw,name,version,versions:driver.info.versions,guard,checks,ticks:steps,events,lines,edges,
        floor:terrain.length,duration:performance.now()-now};
      done[id]={r,a};
      const b=new Uint8Array(a.buffer);
      let s='';
      for(let k=0;k<b.length;k+=32768)s+=String.fromCharCode(...b.subarray(k,k+32768));
      await window.writeRun(id,r,btoa(s));
    }
    py.runPython(plain);
    const pristine=py.globals.get('baseline'),compared=[];
    for(const [id,{r,a}] of Object.entries(done)){
      const row=JSON.parse(pristine(r.lesson,r.version,r.name==='short'));
      for(const k of Object.keys(row))if(JSON.stringify(row[k])!==JSON.stringify(r[k]))throw Error(id+' '+k+' output differs');
      const dump=py.globals.get('dump'),view=dump.getBuffer('f64');
      try{
        const other=view.data;
        for(let i=0;i<a.length;i++)if(!Object.is(a[i],other[i]))throw Error(id+' mismatch at '+i);
      }finally{view.release();dump.destroy()}
      compared.push([id,r.ticks,a.length]);
    }
    return {versions:driver.info.versions,agent:navigator.userAgent,compared};
  },{base,filter,plain});
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(folder,'plain.json'),JSON.stringify(summary,null,2)+'\n');
  console.log('Pristine comparison',summary.compared.length,summary.compared.reduce((s,x)=>s+x[1],0));
}finally{await browser.close()}
