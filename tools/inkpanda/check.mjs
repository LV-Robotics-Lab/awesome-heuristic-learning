import {local} from '../dyno/local.mjs';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const [archive,native,output,mode,...args]=process.argv.slice(2);
assert.ok(['physics','compare','full'].includes(mode));
const out=resolve(output);
mkdirSync(out,{recursive:true});
copyFileSync(archive,join(native,'session.zip'));
copyFileSync(new URL('bench.js',import.meta.url),join(native,'bench.js'));
const test=await local([resolve(native)]);
const {page}=test;
try{
  const version=await page.evaluate(async()=>{
    const worker=new Worker('/private/bench.js',{type:'module'});
    window.call=payload=>new Promise((resolve,reject)=>{
      worker.onmessage=({data:d})=>d.error?reject(Error(d.error)):resolve(d);
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage(payload);
    });
    return window.call({boot:true});
  });
  console.log(version);
  writeFileSync(join(out,'version.json'),JSON.stringify({...version,chrome:test.version}));
  for(const seed of args.map(Number)){
    const record=await page.evaluate(p=>window.call(p),{seed,mode,name:process.env.PANDA_REV});
    if(record.paired_commands){
      assert.equal(record.paired_commands.length,record.tick);
      writeFileSync(join(out,seed+'.commands'),Float64Array.from(record.paired_commands.flat()));
      delete record.paired_commands;
    }
    writeFileSync(join(out,seed+'.'+mode+'.json'),JSON.stringify(record));
    assert.equal(record.seed,seed);
    if(mode!=='full')assert.equal(record.name,JSON.parse(readFileSync(join(native,seed+'.json'),'utf8')).name);
    assert.ok(record.steps<=100+5*record.tick&&record.steps>95+5*record.tick);
    console.log(seed,record.name,record.result.reason,record.result.score,record.steps,record.ink,record.wallMs,JSON.stringify(record.diagnostics||{}));
  }
  assert.deepEqual(test.errors,[]);
}finally{await test.close()}
