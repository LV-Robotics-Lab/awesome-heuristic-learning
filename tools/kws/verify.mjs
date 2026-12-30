// Compare actual Web Worker output with unsuspended native CPython in memory.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {launch} from './harness.mjs';
import {plain} from './plain.mjs';
import {digests,tree} from '../../docs/lab/kws/manifest.js';

const native=JSON.parse(execFileSync(process.env.PYTHON||'python3',
  ['-B',fileURLToPath(new URL('./native.py',import.meta.url)),'--wire'],{maxBuffer:32*1024*1024}));
const extract=v=>({python:v.python,numpy:v.numpy});
const maxError={},fixtures=[],clips=[];
const {page,origin,browser,close,errors}=await launch();
try{
  await page.goto(origin+'/__kws__.html');
  const available=await page.evaluate(async code=>{
    const {decode}=await import('/lab/commands/index.js');
    window.decode=decode;
    window.binary=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
    const url=URL.createObjectURL(new Blob(['('+code+')('+JSON.stringify(location.origin)+')'],{type:'text/javascript'}));
    const baseline=new Worker(url,{type:'module'});
    window.original=[];
    window.plain=(r)=>new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('Original worker timeout')),30000);
      baseline.onerror=e=>{clearTimeout(timer);fail(Error(e.message))};
      baseline.onmessage=({data})=>{
        clearTimeout(timer);
        if(r)original.push(data);
        ok(r?null:data);
      };
      if(r){
        const samples=r.pcm?binary(r.pcm,Int16Array):null;
        if(samples)baseline.postMessage(new Uint8Array(samples.buffer));
        else fetch('/lab/commands/'+r.name).then(x=>x.arrayBuffer()).then(wav=>{
          const input=decode(wav,Infinity);
          baseline.postMessage(new Uint8Array(input.buffer,input.byteOffset,input.byteLength));
        }).catch(fail);
      }
    });
    window.unloadPlain=()=>{baseline.terminate();URL.revokeObjectURL(url)};
    return plain(null);
  },plain.toString());
  assert.equal(available,'ready');
  for(const {name,pcm} of native.cases)await page.evaluate(r=>plain(r),{name,pcm});
  await page.evaluate(()=>unloadPlain());
  const info=await page.evaluate(async()=>{
    const worker=new Worker('/lab/kws/worker.js',{type:'module'});
    window.query=(q,type)=>new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('No '+type+' reply')),30000);
      worker.onerror=e=>{clearTimeout(timer);fail(Error(e.message))};
      worker.onmessage=({data})=>{
        clearTimeout(timer);
        if(data.type!==type)fail(Error(data.message||'Unexpected '+data.type));
        else ok(data);
      };
      if(q)worker.postMessage(q);
    });
    return (await query(null,'ready')).info;
  });
  assert.deepEqual(info.labels,native.info.labels);
  for(const name of ['scale','swing','mean'])assert.deepEqual(info[name],native.info[name]);
  for(const [name,indices] of Object.entries(native.weights))for(const [index,expected] of Object.entries(indices)){
    const check=await page.evaluate(async({name,index,expected})=>{
      const {row,pair}=await query({action:'weight',name,index:+index},'weight');
      const truth=binary(expected,Float32Array);
      return {equal:row.length===truth.length&&row.every((x,i)=>x===truth[i]),pair};
    },{name,index,expected});
    assert.ok(check.equal);
    if(name==='weights')assert.deepEqual(check.pair,index==='0'?[]:index==='341'?[0,0]:[339,339]);
  }
  for(const [session,r] of native.cases.entries()){
    const value=await page.evaluate(async({r,session})=>{
      const samples=r.pcm?binary(r.pcm,Int16Array):decode(
        await (await fetch('/lab/commands/'+r.name)).arrayBuffer(),Infinity);
      await query({action:'reset',session,samples},'start');
      const events=[];
      let done=false;
      while(!done){
        const action=session%2===0||events.length<3?'step':'finish';
        const reply=await query({action,session},'events');
        if(reply.session!==session||action==='step'&&reply.events.length!==1)
          throw Error('Worker order');
        done=reply.done;events.push(...reply.events);
        if((events.at(-1).kind==='pick')!==done||events.length>28)throw Error('Premature verdict');
      }
      const m=Object.fromEntries(events.map(e=>[e.kind,e]));
      for(const [index,key] of ['bonus','heard','aligned','flat'].entries()){
        const reference=original[session][index], observed=m[key].data;
        if(observed.length!==reference.length||!observed.every((v,i)=>Object.is(v,reference[i])))
          throw Error(r.name+' browser debug probe changed '+key);
      }
      const errors={};
      for(const [key,expected] of Object.entries(r.arrays)){
        const f=binary(expected,Float32Array);
        const measured=m[key].data;
        if(measured.length!==f.length)throw Error('Wrong shape '+key);
        let err=0;
        for(let i=0;i<f.length;i++)err=Math.max(err,Math.abs(measured[i]-f[i]));
        errors[key]=err;
      }
      return {samples:samples.length,errors,order:Array.from(m.pick.data),
        start:events[0].fields[0],flat:!!m.flat.data[0],
        score:m.bonus.data[m.pick.data[0]],silenceDelta:m.bonus.data[10]-m.scores.data[10],
        sequence:events.map(e=>[e.kind,e.source,e.owner.split(' › ')]),
        called:events.flatMap(e=>e.calls.map(c=>c.path))};
    },{r,session});
    assert.equal(value.samples,r.samples);
    assert.equal(value.order[0],r.prediction,r.name);
    assert.deepEqual(value.order,r.order,r.name+' ranking');
    assert.equal(value.flat,r.flat);
    assert.ok(Math.abs(value.silenceDelta-(r.flat?.3:0))<2e-7);
    assert.equal(value.start,r.start);
    assert.deepEqual(value.sequence,r.sequence);
    assert.equal(value.called.filter(p=>p.endsWith(' › Features.gradients')).length,3);
    assert.ok(value.called.some(p=>p.endsWith(' › Features.logmel › rfft')));
    for(const [key,err] of Object.entries(value.errors)){
      assert.ok(Number.isFinite(err));
      maxError[key]=Math.max(maxError[key]||0,err);
    }
    (r.target==null?fixtures:clips).push({file:r.name,samples:r.samples,
      expected:r.target==null?null:info.labels[r.target],prediction:r.label,flat:r.flat,
      start:r.start,score:value.score,nativeScore:r.winner_score,
      order:value.order.map(i=>info.labels[i]).join(' '),maxError:value.errors.bonus});
  }
  assert.deepEqual(errors,[]);
  assert.equal(clips.length,24);
  assert.equal(fixtures.length,4);
  const passed=clips.filter(x=>x.prediction===x.expected).length;
  const report={tree,digests,native:extract(native.info),browser:{chrome:browser.version(),...extract(info)},
    sameTop1:clips.length+fixtures.length,sameRanking:clips.length+fixtures.length,
    plainBrowserExact:clips.length+fixtures.length,correctShared:passed,eventsPerClip:28,
    maxError,clips,fixtures};
  console.log('All top classes match. Correct shared labels',passed,'/',clips.length);
  console.log(JSON.stringify(maxError));
  for(const [k,v] of Object.entries(maxError)){
    assert.ok(v<=({pad:0,trim:0,flat:0,pick:0,scores:5e-5,bonus:5e-5,z:2e-4,basis:2e-4}[k]??1e-4),k+' '+v);
  }
  if(process.argv.includes('--write'))writeFileSync(new URL('./verification.json',import.meta.url),
    JSON.stringify(report,null,2)+'\n');
}finally{await close()}
