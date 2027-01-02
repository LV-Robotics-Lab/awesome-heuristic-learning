import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {trials,key,describe} from './bench.mjs';
const work=path.resolve(process.argv[2]),out=path.join(work,'native.jsonl');
const hash=s=>createHash('sha256').update(s).digest('hex');
const done=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x).case):[]);
const all=trials(),start=Date.now();
const run=(name,q)=>execFileSync(path.join(work,name,'app'),[JSON.stringify(q)],{maxBuffer:72*1024*1024,encoding:'utf8'});
for (const q of all.slice(0,+process.argv[3]||all.length)){
 if(done.has(key(q)))continue;
 while(fs.existsSync(path.join(work,'pause')))await new Promise(r=>setTimeout(r,1000));
 const raw=run('plain',q);
 const row=describe(q,JSON.parse(raw),null,hash(raw));
 fs.appendFileSync(out,JSON.stringify(row)+'\n');
 done.add(key(q));
 if(done.size%10===0||done.size===all.length)console.log(done.size,all.length,key(q),Math.round((Date.now()-start)/1000));
}
