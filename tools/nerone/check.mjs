// Drive the public load() + Runner, without loading any expected actions.
// One page at a time. Reuse the engines between tests in short batches.
import {start,physics} from '../nero/chrome.mjs';
import {mkdirSync,existsSync,writeFileSync} from 'node:fs';
import {fixtures} from '../../docs/lab/nerone/fixtures.js';
import {fixtures as previous} from '../../docs/lab/nero/fixtures.js';
const [base='http://127.0.0.1:4314/',out='browser-one',...requested]=process.argv.slice(2);
const published=Object.keys(fixtures.scenes),earlier=Object.keys(previous.scenes);
const all=[...published,...earlier];
const defaultList=['handle-8','count.handle-8','film','fresh-98','fresh-63','fresh-104',...all,
  ...published.filter(k=>!k.startsWith('fresh-')).map(k=>'count.'+k)];
const keys=requested[0]==='--current'?defaultList.filter(k=>!earlier.includes(k)):
   requested[0]==='--earlier'?earlier:requested.length?requested:defaultList;
const tests=[...new Set(keys)];
mkdirSync(out,{recursive:true});
const browser=await start();
let page,n=0;
async function open(){
  if(page)await page.close();
  page=await browser.newPage();
  page.on('pageerror',e=>console.error(String(e).slice(-1536)));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-800))});
  await page.route('**/one-check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('one-check.html',base).href);
  await page.evaluate(async loader=>{
    const {runtime}=await import('./lab/jepa2265/source.js');
    const {load}=await import('./lab/nerone/index.js');
    const {Runner}=await import('./lab/runner.js');
    const {project}=await import('./lab/nerone/projection.js');
    const mj=await (0,eval)('('+loader+')')();
    const py=await runtime(['numpy','scipy']);
    window.modules={load,Runner,project,mj,py};
  },physics.toString());
}

try{
  for(const tag of tests){
    const key=tag.replace(/^count\./,''),rule=tag.startsWith('count.')?2:13;
    if(!all.includes(key)||rule===2&&(earlier.includes(key)||key.startsWith('fresh-')))throw Error('Unknown scene '+tag);
    const dest=out+'/'+tag+'.json';
    if(existsSync(dest))continue;
    if(n++%10===0)await open();
    const result=await page.evaluate(async({key,rule})=>{
      const {load,Runner,project,mj,py}=window.modules;
      const t0=performance.now();
      const task=await load({mj,zh:false,options:{task:key,rule},python:py,signal:new AbortController().signal});
      const runner=new Runner(task);
      const assert=(cond,label)=>{if(!cond)throw Error(key+' '+label)};
      const counts={},hits={},raw=task.raw.split('\n'),audits=[];
      let n=0,cloud,lastTime=0,scored=0,points=0,lastTicks=0,traceSteps=0;
      const captures=[],inspections=[];
      try{
        assert(task.raw.length===(rule===2?8712:8717),'Unexpected source size');
        while(!runner.done){
          runner.step();
          if(runner.done)break;
          const line=runner.event.line,stmt=task.lines[line];
          counts[line]=(counts[line]||0)+1;
          if(++n>1200000)throw Error('Step budget exceeded');
          const op=runner.ops.at(-1);
          const remotes=op.calls||[];
          assert(op.line===line,'Missing operation');
          if(stmt.startsWith('ctrl ='))continue;
          if(stmt.startsWith('state =')){
            assert(remotes.at(-1)?.path.endsWith(' › mj_step'),'Missing physics trace');
            const dt=Math.round((task.data.time-lastTime)*1000);
            assert(dt>0&&dt<=20,'Unexpected physics increment');
            lastTicks+=dt;traceSteps++;
            lastTime=task.data.time;continue;
          }
          const a=task.detail().nero;
          if(a.cloud)cloud=a.cloud;
          if(a.recheck){
            const {at,ids,residuals,quantile,observed,predicted,near,visible}=a.recheck;
            assert(at===Math.round(task.data.time*1000)&&at===Math.round(a.photo.time*1000),'Camera time mismatch');
            assert(a.at.line===93&&a.photo.detail&&residuals.length>40&&ids.length===residuals.length,'Missing samples');
            assert(near>=visible&&visible>=ids.length,'Impossible sample counts');
            let above=0;
            for(let i=0;i<ids.length;i++){
              assert(ids[i]<960*540&&residuals[i]>-.006,'Invalid retained projection');
              assert(observed[i]-predicted[i]===residuals[i],'Incorrect projected depth');
              if(residuals[i]>.006)above++;
            }
            const sorted=Array.from(residuals).sort((a,b)=>a-b),u=.55*(sorted.length-1),lo=Math.floor(u);
            const calculated=sorted[lo]+(u-lo)*(sorted[lo+1]-sorted[lo]);
            assert(Math.abs(quantile-calculated)<1e-14,'Quantile mismatch');
            inspections.push({at,near,visible,retained:ids.length,above,p55_mm:1000*quantile});
          }
          if(a.at){
            const {line:l,span}=a.at;
            const text=span?raw[l-1].slice(...span):raw[l-1];
            assert(!!text?.length,'Invalid source highlight');
            hits[l]=(hits[l]||0)+1;
            if(!captures.some(x=>x.line===line))captures.push({line,stmt,loc:l,text:text.slice(0,100),
              tail:remotes.slice(-3).map(x=>[x.path,x.n]),t:Math.round(task.data.time*1000)});
          }
          if(stmt.startsWith('s=lambda')||stmt.startsWith('for grip')){
            const q=a.offer;
            const view=project(cloud,q),cost=rule===2?-Math.min(...q.n):Math.max(...q.r.map((v,j)=>v*v/(1+q.n[j])));
            assert(view.support.every((v,j)=>v===q.n[j]),'Incorrect points in the diagram');
            assert(view.r.every((v,j)=>Math.abs(v-q.r[j])<=1e-9)&&Math.abs(cost-q.cost)<1e-9,'Wrong score');
            if(q.index===0){
              const calls=remotes.filter(c=>c.path.endsWith(' › w › s')).reduce((n,c)=>n+c.n,0);
              assert(a.at.line===149&&calls===q.candidates,'Score calls '+calls+' vs '+q.candidates);
              scored+=calls;
            }else assert(a.at.line===108,'Proposal cursor');
            points+=cloud.length/3;
          }
          if(stmt.startsWith('result = audit'))audits.push(a.score);
        }
        const result=task.result(),history=task.history();
        const final=task.detail().nero;
        assert(final.closureIds.length===result.closures,'Missing closure link');
        assert(final.closureIds.every((k,i)=>history[k-1].event.close===result.attempts[i].closure),'Closure link mismatch');
        assert(inspections.filter(e=>e.p55_mm>6).length===result.replans,'Wrong replan count');
        for(const e of inspections){
          const control=history.find(h=>Math.round(h.event.start*1000)<=e.at&&Math.round(h.event.end*1000)>=e.at);
          assert(control&&!!control.event.cancel===(e.p55_mm>6),'Replan does not match the observed comparison');
        }
        assert(result&&result===audits[0]&&audits.length===1,'Final audit missing');
        assert(Math.abs(task.data.time-result.seconds)<1e-6,'Clock mismatch');
        assert(result.seconds*1000-lastTicks>=2499.999&&result.seconds*1000-lastTicks<2520,'Settle window');
        for(const {event,proposal:q} of history){
          if(event.rule==='sweep')continue;
          assert(event.rank===q.index&&q.xy.every((v,i)=>v===event.xy[i]),'Registered a different proposal');
        }
        const collision=final.impact;
        if(key==='impact'){
          assert(collision.valid&&collision.applied===final.pulse.ticks,'Incorrect applied pulse');
          assert(collision.first<collision.at&&collision.at===inspections[0].at,'Wrong impact interval');
          assert(collision.peak_N>0&&collision.shift_mm>0&&collision.touch>0,'No physical collision');
        }
        return {key,rule,result,history,inspections,collision,n,scored,points,traceSteps,hits,counts,captures,
          elapsed:(performance.now()-t0)/1e3,numpy:py.runPython('__import__("numpy").__version__'),
          scipy:py.runPython('__import__("scipy").__version__'),mujoco:mj.mj_versionString()};
      }finally{task.destroy()}
    },{key,rule});
    const a=result.result;
    writeFileSync(dest,JSON.stringify({...result,browser:browser.version()},null,2)+'\n');
    console.log(tag,a.first,a.inside,a.closures,a.seconds,a.blade?.blade_steps??'-',result.elapsed.toFixed(1));
  }
}finally{await browser.close()}
