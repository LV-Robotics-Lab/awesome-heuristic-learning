// The only episode data sent from Node to Chrome are seed numbers.
// The gallery worker fetches both public source files and runs independently.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const {chromium}=createRequire(import.meta.url)('playwright');
const [input,out]=process.argv.slice(2);
if(!input||!out)throw Error('compare.mjs reference.json output-directory');
const base=new URL(process.env.SITE||'http://127.0.0.1:4304/');
const native=JSON.parse(await readFile(input,'utf8'));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const errors=[];
const rows=[];
const first=(a,b)=>{
  const n=Math.min(a.length,b.length);
  for(let i=0;i<n;i++)if(JSON.stringify(a[i])!==JSON.stringify(b[i]))return i;
  return a.length===b.length?-1:n;
};
try{
  const page=await browser.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(new URL('lab/pusht/bridge.py',base).href);
  const versions=await page.evaluate(async()=>{
    const w=new Worker(new URL('./worker.js',location.href),{type:'module'});
    function ask(message){
      return new Promise((resolve,reject)=>{
        w.onmessage=({data:d})=>{
          if(d.kind==='progress')return;
          if(d.kind==='failure')reject(Error(d.message));
          else resolve(d);
        };
        w.onerror=e=>reject(Error(e.message));
        w.postMessage(message);
      });
    }
    const load=await ask({kind:'load'});
    const files=Object.fromEntries(load.source.map(s=>[s.file,s.body.split('\n')]));
    const counts={};
    const firstEq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
    const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
      n=>n.toString(16).padStart(2,'0')).join('');
    const check=(good,label)=>{if(!good)throw Error(label)};
    let epoch=0;
    window.counts=counts;
    window.episode=async seed=>{
      epoch++;
      const actions=[],images=[],outcomes=[];
      let ticks=0,visits=0,step=0;
      while(step<=300){
        const response=await ask(visits?{kind:'advance',epoch}:{kind:'start',epoch,seed});
        check(response.epoch===epoch,'worker generation');
        const [e]=response.items;
        for(const op of e.events){
          const line=files[op.file][op.line-1];
          check(op.path[0]==='episode'&&line?.trim(),'source line and root frame');
          if(op.key==='cost'||op.key==='see'){
            check(op.path.join('/')==='episode/play/'+op.key,'nested '+op.key);
            check(line.includes(op.key+'('),'caller line');
            if(op.span)check(line.slice(...op.span).startsWith(op.key+'('),'caller span');
          }
          if(op.key==='mask')check(op.data[0].every(n=>n>=0&&n<9216),'mask');
          if(op.key==='scores')check(op.data[0].length===21&&op.data[1].length===21,'scores');
          counts[op.key]=(counts[op.key]||0)+1;
          visits++;
        }
        if(e.kind==='action'){
          const k=e.events.map(o=>o.key);
          check(k[0]==='wait'&&k.at(-1)==='contains'&&k.at(-2)==='yield'&&k.indexOf('see')<k.indexOf('scores'),'decision order');
          check(!e.state&&!e.pixels&&!e.end,'no future world');
          check(e.events.at(-1).data[0]&&firstEq(e.events.at(-2).data[0],e.target),'action validation');
          actions.push(e.target);
        }else{
          check(e.pixels.length===96*96*3&&e.state.length===11,'world');
          images.push(await digest(e.pixels));
          if(e.kind==='reset'){
            check(e.issued===0&&!e.end&&e.events.length===1,'reset');
          }else{
            ticks+=e.ticks;step++;
            check(e.kind==='step'&&e.issued===step&&ticks===step*10,'physics');
            check(e.events.at(-1).key==='step'&&e.terminated===(e.coverage>.95),'success');
            check(e.events.length===1&&firstEq(e.events[0].data[0],actions.at(-1)),'issued target');
            outcomes.push([e.coverage,e.reward,e.terminated,e.truncated]);
            if(e.end){
              check(e.end.steps===step&&e.end.seed===seed&&!!e.end.success===e.terminated,'episode');
              return {result:e.end,images,actions,outcomes,ticks,visits};
            }
          }
        }
      }
      throw Error('Missing episode end');
    };
    return {...load.versions,commit:load.commit};
  });
  assert.equal(versions.commit,native.pin);
  for(const n of native.episodes){
    const {seed}=n.result;
    const w=await page.evaluate(seed=>window.episode(seed),seed);
    const commands=first(n.actions,w.actions),frames=first(n.images,w.images);
    assert.equal(w.images.length,w.result.steps+1);
    assert.equal(w.actions.length,w.result.steps);
    const delta=i=>Math.max(...w.outcomes.slice(0,n.outcomes.length).map((v,j)=>Math.abs(v[i]-n.outcomes[j][i])));
    const row={seed,group:n.expected?.split||'custom',publishedSteps:n.expected?.steps??'',
      publishedSuccess:n.expected?.success??'',nativeSteps:n.result.steps,chromeSteps:w.result.steps,
      nativeSuccess:n.result.success,chromeSuccess:w.result.success,
      nativeFinal:n.result.final_coverage,chromeFinal:w.result.final_coverage,
      maxCoverageDelta:delta(0),maxRewardDelta:delta(1),firstCommandDifference:commands,
      firstRGBDifference:frames,images:w.images.length,ticks:w.ticks,visits:w.visits};
    console.log(seed,w.result.steps,w.result.success,commands,frames,row.maxCoverageDelta);
    rows.push(row);
  }
  assert.deepEqual(errors,[]);
  const trace=await page.evaluate(()=>window.counts);
  const sum=k=>rows.reduce((v,r)=>v+r[k],0),count=f=>rows.filter(f).length;
  const summary={
    source:native.pin,publishedTables:native.published,
    native:{python:native.python,machine:native.machine,packages:native.packages},
    web:{...versions,chrome:browser.version()},trace,
    sample:{episodes:rows.length,nativeSuccess:sum('nativeSuccess'),chromeSuccess:sum('chromeSuccess'),
      steps:sum('chromeSteps'),images:sum('images'),ticks:sum('ticks'),visits:sum('visits'),
      publishedMatches:count(r=>r.publishedSteps===r.nativeSteps&&r.publishedSuccess===r.nativeSuccess),
      verdictMatches:count(r=>r.nativeSuccess===r.chromeSuccess),
      lengthMatches:count(r=>r.nativeSteps===r.chromeSteps),
      commandMatches:count(r=>r.firstCommandDifference===-1),cameraMatches:count(r=>r.firstRGBDifference===-1),
      maxCoverageDelta:Math.max(...rows.map(r=>r.maxCoverageDelta)),
      maxRewardDelta:Math.max(...rows.map(r=>r.maxRewardDelta))}
  };
  await mkdir(out,{recursive:true});
  await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  await writeFile(join(out,'results.csv'),[Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(a=>a.join(',')).join('\n')+'\n');
  console.log(summary.sample);
  for(const key of ['verdictMatches','lengthMatches','cameraMatches','commandMatches'])
    assert.equal(summary.sample[key],rows.length,key);
  assert.ok(summary.sample.maxCoverageDelta<1e-10&&summary.sample.maxRewardDelta<1e-10,'scores');
}finally{await browser.close()}
