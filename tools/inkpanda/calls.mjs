import {local} from '../dyno/local.mjs';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const [archive,native,output,...args]=process.argv.slice(2);
const out=resolve(output);
mkdirSync(out,{recursive:true});
copyFileSync(archive,join(native,'session.zip'));
const test=await local([resolve(native)]);
const {page}=test;
try{
  const info=await page.evaluate(async()=>{
    const w=new Worker('/lab/inkpanda/worker.js',{type:'module'});
    window.request=payload=>new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('worker timeout')),120000);
      w.onmessage=({data})=>{
        clearTimeout(timeout);
        if(data.type==='error')reject(Error(data.why));else resolve(data);
      };
      w.onerror=e=>reject(Error(e.message));
      w.postMessage(payload);
    });
    const bytes=new Uint8Array(await(await fetch('/private/session.zip')).arrayBuffer());
    const {info}=await request({type:'boot',payload:{bytes}});
    return {targets:info.targets,version:info.version};
  });
  for(const seed of args.map(Number)){
    const name=process.env.PANDA_REV||Object.keys(info.targets).find(k=>info.targets[k].seeds.includes(seed));
    const record=await page.evaluate(async payload=>{
      const counts={},sample={},changes=[];
      let ink=0,frames=0,idx=0,seq=payload.seed,previous=-1;
      const start=Date.now();
      for(;;){
        const {batch}=await request({type:idx?'next':'start',payload,seq,count:idx?768:1});
        if(!batch.length)throw Error('No events');
        for(const e of batch){
          if(e.idx!==idx++||!e.owner||e.tick<previous)throw Error('Trace sequence');
          counts[e.kind]=(counts[e.kind]||0)+1;
          if(!sample[e.kind])sample[e.kind]=[e.idx,e.tick,e.file,e.raw,e.owner,e.calls.slice(0,5)];
          previous=e.tick;
          if(e.kind==='physics'&&(!(e.frame instanceof Float32Array)||e.frame.length!==217||e.sub!==++frames))throw Error('Frame mismatch');
          if(e.dots)ink+=e.dots.length;
          if(e.yieldFrame)changes.push([e.kind,e.tick]);
          if(e.last)return {counts,sample,changes,idx,ink,frames,duration:Date.now()-start,result:e.result};
        }
      }
    },{name,seed});
    writeFileSync(join(out,seed+'.calls.json'),JSON.stringify(record));
    const ref=JSON.parse(readFileSync(join(out,seed+'.compare.json'),'utf8'));
    assert.deepEqual(record.result,ref.result);
    assert.equal(record.ink,ref.ink);
    assert.equal(record.frames+100,ref.steps);
    console.log(seed,name,record.idx,record.frames,record.ink,record.duration,ref.result.score);
  }
  assert.deepEqual(test.errors,[]);
}finally{await test.close()}
