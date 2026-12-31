// Run the actual module in one Chrome worker. Feed reference rows only to the
// verifier, after the controller and simulator have supplied their own output.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder,output,limit]=process.argv.slice(2);
if(!output)throw Error('Usage: node compare.mjs http://127.0.0.1:4292/ ./native ./comparison.json [limit]');
const csv=(await readFile(resolve(folder,'trials.csv'),'utf8')).trim().split('\n');
const cases=csv.slice(1).map(line=>line.split(','));
assert.equal(cases.length,289);
const all=cases.map((_,i)=>i);
const ids=limit?Array.from(new Set([0,123,259,266,267,...all.slice(0,+limit)])):all;
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--renderer-process-limit=1','--num-raster-threads=1']});
const results=[];
try{
  const page=await browser.newPage();
  await page.route('**/__reference/*',async route=>{
    const id=Number(new URL(route.request().url()).pathname.split('/').pop());
    assert(ids.includes(id));
    await route.fulfill({body:await readFile(resolve(folder,id+'.bin')),contentType:'application/octet-stream'});
  });
  await page.goto(new URL('lab/g1-996/policy.py.txt',base).href,{waitUntil:'domcontentloaded'});
  const script=String.raw`
    import {load} from './lab/g1-996/index.js';
    import {Runner} from './lab/runner.js';
    const controller=new AbortController();
    let task,runner,options;
    const gap=(max,a,from,b)=>{
      for(let j=0;j<b.length;j++)max=Math.max(max,Math.abs(a[from+j]-b[j]));
      return max;
    };
    self.onmessage=async function({data:{url,id,force,degrees,phase}}){
      try{
        let i=0,errInput=0,errCtrl=0,errQpos=0,exactTicks=0;
        const values=new Float64Array(await (await fetch(url)).arrayBuffer());
        const check=(args,ctrl,pos)=>{
          if(i*75<values.length){
            errInput=gap(errInput,values,i*75,args);
            errCtrl=gap(errCtrl,values,i*75+10,ctrl);
            errQpos=gap(errQpos,values,i*75+39,pos);
            if(errInput===0&&errCtrl===0&&errQpos===0)exactTicks++;
          }
          i++;
        };
        // Share the engine and interpreter between trials. Each reset clears
        // simulator state and the t=0 branch of f resets all policy memory.
        if(!task){
          options={force,degrees,phase,debug:check};
          task=await load({zh:false,signal:controller.signal,options});
          runner=new Runner(task);
        }else{
          options.debug=check;
          task.configure({force,degrees,phase});
          runner.reset();
        }
        while(!runner.done&&runner.count<3600)runner.advance(.18,1);
        const info=task.detail().pulse;
        const ticks=values.length/75;
        const trace=runner.state().trace;
        if(!runner.done||!trace.complete||trace.ops.length!==33||
            trace.ops.filter(o=>o.line===12).length!==2||
            !trace.ops.some(o=>o.calls?.some(c=>c.path==='tick › f › sin')))throw Error('Incomplete execution trace');
        postMessage({id,nativeTicks:ticks,ticks:i,exactTicks,errInput,errCtrl,errQpos,
          end:info.status,low:info.low,v:info.last,position:info.hip,applied:info.applied,start:info.start});
      }catch(e){postMessage({error:String(e.stack)})}
    }`.replaceAll("from './lab/","from '"+new URL('lab/',base).href);
  await page.evaluate(src=>{
    window.testWorker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});
  },script);
  for(const id of ids){
    const [force,degrees,phase,start,nativeTicks,nativeEnd]=cases[id];
    const result=await page.evaluate(data=>new Promise((yes,no)=>{
      const timeout=setTimeout(()=>no(Error('Worker timed out')),60000);
      window.testWorker.onmessage=({data})=>{clearTimeout(timeout);data.error?no(Error(data.error)):yes(data)};
      window.testWorker.onerror=e=>{clearTimeout(timeout);no(Error(e.message))};
      window.testWorker.postMessage(data);
    }),{id,url:new URL('__reference/'+id,base).href,force:+force,degrees:+degrees,phase:+phase});
    assert.equal(result.start,+start);assert.equal(result.nativeTicks,+nativeTicks);
    assert.ok(Number.isFinite(result.errQpos+result.errCtrl+result.errInput));
    const row={...result,nativeEnd};
    results.push(row);
    if(result.end!==nativeEnd||id%24===0){
      console.log(id,force,result.end,nativeEnd,result.errQpos);
      await writeFile(output,JSON.stringify(results));
    }
  }
  const summary={chrome:browser.version(),trials:results.length,
    verdicts:results.filter(x=>x.nativeEnd===x.end).length,
    tickCounts:results.filter(x=>x.nativeTicks===x.ticks).length,
    ticks:results.reduce((n,x)=>n+x.ticks,0),
    errors:['errInput','errCtrl','errQpos'].map(key=>Math.max(...results.map(x=>x[key]))),
    detail:results};
  console.log(JSON.stringify({...summary,detail:undefined}));
  await writeFile(output,JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
