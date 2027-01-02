import {start} from '../nero/chrome.mjs';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const fixture=JSON.parse(await readFile(process.argv[2], 'utf8'));
const root=process.env.KS_URL||'http://127.0.0.1:4325/';
const n=fixture.runs.length;
assert.equal(n,984);
assert.equal(fixture.differences.length,0);
const browser=await start();
const path=name=>new URL('../../docs/lab/kori-shop/'+name, import.meta.url);
const hashes={};
for(const name of ['shop.cpp.txt','shop.csv','instances.json','engine.mjs','engine.wasm','kernel.js'])
  hashes[name]=createHash('sha256').update(await readFile(path(name))).digest('hex');
try{
  const page=await browser.newPage();
  page.on('console',m=>console.log(m.text()));
  await page.goto(root+'lab/kori-shop/LICENSE.txt');
  const results=await page.evaluate(async runs=>{
    const {solver}=await import('./kernel.js');
    const engine=await solver();
    const data=await fetch('./instances.json').then(r=>r.json());
    const csv=await fetch('./shop.csv').then(r=>r.text());
    const refs=csv.trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
    const out={runs:0,evaluations:0,improvements:0,starts:0,intermediateSchedules:0,inspectedOperations:0,recordedLineVisits:0,splitCases:[],modes:{},defaultExample:{},differences:[]};
    for(let [index,[name,seed,mode,summary,starts,saves]] of runs.entries()){
      const input=data[name], [jobs,M]=input,N=jobs*M;
      const e=engine.solve(input,mode,seed), last=engine.stage(e.best);
      const check=(v,k)=>{if(!v)throw Error([name,seed,mode,k].join(' '))};
      const eq=(a,b,k)=>{if(JSON.stringify(a)!==JSON.stringify(b))out.differences.push([name,seed,mode,k])};
      eq(e.summary,summary,'summary');
      eq(e.starts,starts,'start times');
      eq(e.saves,saves,'improvements');
      eq(last.cost,summary[2],'best');
      check(last.best&&last.i===saves.at(-1)[0],'best id');
      const stages=[...new Set([1,2,e.best,16384,...saves.map(r=>r[0])])];
      for(const id of stages){
        const s=id===e.best?last:engine.stage(id),seen=new Set(),degree=[];
        let max=0,visit=0;
        const point=(line,x)=>check(s.visits[visit++]===line*1000+x,'evaluator trace');
        for(let x=0;x<N;x++)degree.push(+(x%M>0)+ +(s.prev[x]>=0));
        check(s.i===id,'id');
        for(let x=0;x<N;x++){point(43,x);if(!degree[x])point(44,x)}
        for(const x of s.order){
          const a=s.prev[x],b=s.next[x],p=input[2*x+3],m=input[2*x+2];
          check(!seen.has(x)&&degree[x]===0&&x>=0&&x<N,'topological order');
          seen.add(x);point(48,x);point(49,x);point(50,x);if(b>=0)point(51,x);if(x%M!==M-1)point(52,x);
          if(a>=0)check(s.next[a]===x&&input[2*a+2]===m&&seen.has(a),'machine predecessor');
          if(x%M)check(seen.has(x-1),'job predecessor');
          const first=Math.max(a<0?0:s.end[a],x%M?s.end[x-1]:0);
          check(first+p===s.end[x],'duration or conflict');
          if(id===e.best)check(e.starts[x]===first,'start');
          max=Math.max(max,first+p);
          check(s.info[3*x]===max,'partial makespan');
          check(s.info[3*x+1]===(b<0?-1:--degree[b]),'release machine');
          check(s.info[3*x+2]===(x%M===M-1?-1:--degree[x+1]),'release job');
        }
        check(max===s.cost,'makespan');check(visit===s.visits.length,'extra visits');out.recordedLineVisits+=visit;
        if(s.parent){
          check(s.next[s.b]===s.a&&s.prev[s.a]===s.b&&s.path.includes(s.a)&&s.path.includes(s.b),'critical move');
        }else{
          check(s.dispatch.length===4*N,'dispatch');
          for(let i=0;i<4*N;i+=4)check(s.end[s.dispatch[i]]>=s.dispatch[i+2],'earliest finish');
        }
        out.intermediateSchedules++;out.inspectedOperations+=N;
      }
      out.runs++;out.evaluations+=summary[0];out.improvements+=saves.length;out.starts+=N;
      const ref=refs[index];
      check(name===ref[0]&&seed===+ref[1]&&mode===+ref[2],'CSV id');
      eq(e.summary,[3,6,7,10,11,12,13,14].map(i=>+ref[i]),'published counters');
      const stat=out.modes[mode]??={runs:0,meanPercentOverReference:0,matchReference:0};
      stat.runs++;stat.meanPercentOverReference+=100*(e.summary[2]/Number(ref[5])-1);
      if(e.summary[2]===+ref[5])stat.matchReference++;
      if(e.split&&!out.splitCases.includes(name))out.splitCases.push(name);
      if(name==='orb03'&&seed===8191)out.defaultExample[mode]={summary,split:e.split,best:e.best,saves:e.saves.length};
      if(out.runs%120===0)console.log(out.runs+' runs');
    }
    for(const stat of Object.values(out.modes))
      stat.meanPercentOverReference=+(stat.meanPercentOverReference/stat.runs).toFixed(6);
    return out;
  },fixture.runs);
  const record={revision:'1eee18e784b768a96a762386da5f245502f4fa72',
    input:'https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/jobshop1.txt',
    jobshop1:'7f36d103332f94cfdeb76358e40927a57cfa7a426ebeaabd4de666350c69f028',
    native:fixture.compiler,chrome:browser.version(),sha256:hashes,
    comparison:'OR-Library 82 instances × modes 1, 2, 3, 6 × seeds 8191, 16381, 32771. Native and Chrome Wasm vs published deterministic counters. Native vs Chrome for every improvement record and final start time. Independent order and timing checks on the first two, every incumbent and final evaluation. No timing comparison.',...results};
  console.log(JSON.stringify(results));
  assert.deepEqual(results.differences,[]);
  assert.equal(results.runs,984);
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify(record,null,2)+'\n');
}finally{await browser.close()}
