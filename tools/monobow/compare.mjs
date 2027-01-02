import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {start} from '../nero/chrome.mjs';

const root=(process.env.BASE||'http://127.0.0.1:4325/')+'lab/monobow/';
const native=JSON.parse(readFileSync(join(process.argv[2],'native.json')));
const browser=await start();
try{
  const page=await browser.newPage();
  await page.goto(root+'config.js');
  const rows=await page.evaluate(async root=>{
    const {config}=await import(root+'config.js');
    const {listen}=await import(root+'listener.js');
    const {load}=await import(root+'engine.js');
    const sim=await load();
    const rows=[];
    window.samples={};
    for(const key of Object.keys(config.rigs)){
      for(const choice of config.candidates){
        const run=sim.stroke(key,choice),counts={check:0,filter:0,fft:0,peaks:0,listen:0,radiate:0},trace=[];
        for(let i=0;i<2500;i++){
          const s=run.step();
          if(['test05','test01','fresh12','fresh18','fresh31','fresh41','fresh42','fresh43'].includes(key))
            trace.push(...s.q,s.n,s.v,s.dist,s.ft,...s.pos);
        }
        if(trace.length)window.samples[key+'-'+choice.id]=trace;
        const {track,...score}=listen(run.audio(counts),counts);
        rows.push({key,id:choice.id,...score});
        if(score.passed)break;
      }
    }
    return rows;
  },root);
  const evidence={arm:[0,0,0,0],normal:0,speed:0,distance:0,tangential:0,position:[0,0],strokes:0};
  for(const [id,data] of Object.entries(await page.evaluate(()=>window.samples))){
    const file=join(process.argv[2],id+'.f64');
    assert(existsSync(file),file);
    const record=new Float64Array(new Uint8Array(readFileSync(file)).buffer);
    assert.equal(record.length,25000);assert.equal(data.length,record.length);
    const err=Array(10).fill(0);
    data.forEach((x,i)=>err[i%10]=Math.max(err[i%10],Math.abs(x-record[i])));
    const maxima=(a,b)=>a.map((x,i)=>Math.max(x,b[i]));
    evidence.arm=maxima(evidence.arm,err.slice(0,4));
    evidence.position=maxima(evidence.position,err.slice(8));
    for(const [i,k] of ['normal','speed','distance','tangential'].entries())evidence[k]=Math.max(evidence[k],err[i+4]);
    evidence.strokes++;
  }
  const fields=['hits','level','sigma','p95','pitch','stable','peak'];
  const deltas=Object.fromEntries(fields.map(k=>[k,0])),mismatches=[];
  const totals=[0,0,0];
  for(const r of rows){
    const n=native.find(e=>e.key===r.key&&e.id===r.id);
    if(!n||n.passed!==r.passed||n.hits!==r.hits)mismatches.push([r.key,r.id,r.hits,n?.hits]);
    if(!n)continue;
    if(r.passed)totals[[31,36,32].indexOf(r.id)]++;
    for(const k of fields)deltas[k]=Math.max(deltas[k],Math.abs(r[k]-n[k]));
  }
  console.log({totals,deltas,mismatches,evidence});
  const keys=[...new Set(rows.map(r=>r.key))];
  const panels=Object.fromEntries(keys.map(key=>[key,rows.filter(r=>r.key===key).map(r=>[r.id,r.hits,r.passed])]));
  const report={revision:'0a5773319307a4c73debd2081b6f732fec3de8ec',scenarioCount:keys.length,
    nativeStrokes:native.length,browserStrokes:rows.length,passByAttempt:totals,maxAbsoluteError:deltas,
    mismatches,physicsMaxAbsoluteError:evidence,columns:['trial','stableWindows','passed'],panels};
  writeFileSync(new URL('checks.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(mismatches,[]);assert.equal(rows.length,native.length);assert.deepEqual(totals,[185,9,2]);
  assert(Object.values(deltas).every(x=>x<.0001));
  const {strokes,...physics}=evidence;
  assert.equal(strokes,17);
  assert(Object.values(physics).flat().every(x=>x<1e-8));
}finally{await browser.close()}
