// Launch headless Chrome and compare each live call stream with CPython.
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {readFile,appendFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {open} from './server.mjs';

const [src,dest,...flags]=process.argv.slice(2);
const instrumented=flags.includes('--instrumented'),small=flags.includes('--small');
const inputs=resolve(src);
const native=JSON.parse(await readFile(join(inputs,'index.json')));
const examples=['3088134597945439696','8288083644044454022','1964250563522369224',
 '7731492949263645730','7696683490340433806','4172764758649103331','6985472685318386486',
 '4942314535217790134','4031476163120155714','4485765877839678930','1338609855491315944','2481471060792779460'];
const all=Object.values(native.results).flat();
const rows=all.filter(r=>!small||examples.includes(r.seed)).map(r=>({...r,instrumented}));
if(flags.includes('--pilot'))rows.splice(0,rows.length,...Object.values(native.results).map(a=>({...a.find(r=>r.seed===examples[0]),instrumented})));
const folder=resolve(dest);
await mkdir(folder,{recursive:true});
const lines=join(folder,'checked.jsonl');
const run=await open({inputs});
const {page,site,version,errors}=run;
const start=Date.now();
try{
  await page.goto(site+'/empty.html');
  await page.evaluate(()=>{
    const worker=new Worker('/test-worker.js',{type:'module'});
    globalThis.ask=msg=>new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage(msg);
    });
  });
  const context=await page.evaluate(instrumented=>ask({init:true,instrumented}),instrumented);
  console.log('browser',version,'runtime',context.versions, 'sources',Object.values(context.origins).map(x=>new URL(x).host));
  const files=['release.json','runtime.js','core.py',...(instrumented?['bridge.py']:[])];
  const root=resolve(process.env.DOCS||fileURLToPath(new URL('../../docs/',import.meta.url)));
  const hash=createHash('sha256');
  for(const name of files)hash.update(await readFile(join(root,'lab/classic/gauges',name)));
  for(const name of ['test-worker.js','check_episodes.py'])hash.update(await readFile(new URL(name,import.meta.url)));
  const meta={version,versions:context.versions,native:native.meta,instrumented,hash:hash.digest('hex')};
  const prior=flags.includes('--resume')?await readFile(lines,'utf8').catch(()=> ''):'';
  const done=new Map();
  for(const line of prior.split('\n').filter(Boolean)){
    const record=JSON.parse(line);
    assert.deepEqual(record.meta,meta);
    done.set(record.id,record);
  }
  const key=r=>r.name+'-'+r.seed;
  const missing=rows.filter(r=>!done.has(key(r)));
  if(!prior)await writeFile(lines,'');
  const batch=Number(process.env.BATCH||10);
  for(let i=0;i<missing.length;i+=batch){
    const group=missing.slice(i,i+batch);
    const {replies}=await page.evaluate(rows=>ask({rows}),group);
    assert.equal(group.length,replies.length);
    let chunk='';
    for(const [j,browser] of replies.entries()){
      const r=group[j],id=key(r);
      const test={id,meta,native:r,browser};
      done.set(id,test);
      chunk+=JSON.stringify(test)+'\n';
    }
    await appendFile(lines,chunk);
    console.log(done.size,group.at(-1).name,Math.round((Date.now()-start)/100)/10,'seconds');
  }
  assert.deepEqual(errors,[]);
  const full=rows.map(r=>done.get(key(r)));
  for(const row of full)assert.equal(row.native.sha,rows.find(r=>key(r)===row.id).sha);
  const sum=(fn)=>full.reduce((z,r)=>z+Number(fn(r.browser,r.native)),0);
  const report={...meta,origins:context.origins,count:full.length,steps:sum(b=>b.steps),
    wins:sum(b=>b.status==='won'),tested:sum(b=>b.tested),sameInputMismatch:sum(b=>b.sameInputMismatch),
    cloneEpisodes:sum(b=>!!b.cloneFrames),cloneFrames:sum(b=>b.cloneFrames),
    authorTraces:sum((b,n)=>b.trace===n.authorTrace),nativeTraces:sum((b,n)=>b.trace===n.trace),
    nativeSteps:sum((b,n)=>b.steps===n.steps),authorSteps:sum((b,n)=>b.steps===n.author),
    nativeActions:sum((b,n)=>b.actions===n.actions),nativeFrames:sum((b,n)=>b.frames===n.frames)};
  await writeFile(join(folder,'summary.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,origins:undefined,native:undefined}));
}finally{await run.close()}
