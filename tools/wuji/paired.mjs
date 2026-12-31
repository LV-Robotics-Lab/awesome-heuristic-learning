// Run all 256 paired releases, in both modes and on both controllers. The
// browser receives no reference outputs. Each worker derives its own inputs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [origin='http://127.0.0.1:4304/',output='.']=process.argv.slice(2);

async function experiment(name,wide,lab,probe){
  const {load}=await import(lab+'wuji/index.js');
  const {Runner}=await import(lab+'runner.js');
  const task=await load({options:{wuji:name,wide}}),runner=new Runner(task);
  const {model,data}=task;
  const seeds=task.seeds.slice(-256);
  if(task.seeds.length!==(wide?256:513)||task.dt!==.02)throw Error('Unexpected split or rate');
  async function digest(buffer){
    const bytes=await crypto.subtle.digest('SHA-256',buffer);
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  try{
    const controls=new Float64Array(3000*model.nu);
    const states=new Float64Array(3000*(model.nq+model.nv));
    const contacts=new Float64Array(3000*2);
    const cases=[];
    for(const seed of probe?[probe]:seeds){
      runner.reset(seed);
      const reset=[...data.qpos.slice(-7)];
      if(data.time||task.detail().result||task.detail().drop.wide!==wide)
        throw Error('Bad reset '+seed);
      let steps=0,commands=0;
      while(!runner.done){
        while(runner.next()){
          const op=runner.ops.at(-1);
          if(op.calls?.[0].path==='tick › ctrl.set')commands++;
          if(op.owner==='tick › advance'){
            if(op.calls[0]?.path!=='tick › advance › mj_step'||op.calls[1]?.path!=='tick › advance › contacts'||
               op.calls[2]?.path!=='tick › advance › tumble.push'||Math.abs(data.time-(steps+1)*.002)>1e-9)
              throw Error('Physics order at '+seed+' step '+steps);
            controls.set(data.ctrl,steps*model.nu);
            const k=steps*(model.nq+model.nv);
            states.set(data.qpos,k);states.set(data.qvel,k+model.nq);
            const {mask,depth}=task.lastContact();
            contacts[2*steps]=mask;contacts[2*steps+1]=depth;steps++;
          }
        }
      }
      if(commands!==300||steps!==3000||runner.count!==300)throw Error('Wrong duration at '+seed);
      cases.push({seed,reset,steps,controls:await digest(controls),states:await digest(states),
        contacts:await digest(contacts),result:task.detail().result});
      if(probe)return {states:Array.from(states),contacts:Array.from(contacts),trial:cases[0]};
      if(cases.length%64===0)postMessage({progress:cases.length});
    }
    return cases;
  }finally{model.delete()}
}

async function launch(page,name,wide,probe){
  const lab=new URL('lab/',origin).href;
  const script='('+experiment.toString()+')(...'+JSON.stringify([name,wide,lab,probe])+
    ').then(rows=>postMessage({rows})).catch(error=>postMessage({error:String(error.stack||error)}))';
  return page.evaluate(script=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    function finish(error,value){
      clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);
      if(error)reject(Error(error));else resolve(value);
    }
    const timer=setTimeout(()=>finish('Browser worker timed out'),900000);
    worker.onmessage=({data})=>{
      if(data.progress)console.log('Progress',data.progress);
      else finish(data.error,data.rows);
    };
    worker.onerror=e=>finish(e.message);
  }),script);
}

const aggregate=(rows,field)=>createHash('sha256').update(rows.map(r=>r[field]).join('\n')).digest('hex');
const scores=rows=>({continuous:rows.reduce((n,r)=>n+r.success,0),strict:rows.reduce((n,r)=>n+r.strict,0)});
function compare(rows,native,mode,name){
  assert.equal(rows.length,256);
  assert.equal(native.length,256);
  const mismatches={success:[],strict:[],metrics:[]},hashes={},nativeHashes={};
  const differences={states:[],contacts:[]};
  let numeric=0,maxDelta=0,exactPublished=0;
  for(let i=0;i<256;i++){
    const a=native[i],b=rows[i],tag=[name,mode,i+1].join('/');
    assert.equal(b.seed,a.seed,tag);
    assert.deepEqual(b.reset,a.reset,tag+' initial position and quaternion');
    assert.equal(b.steps,a.steps,tag);
    assert.equal(b.controls,a.controls,tag+' commands');
    for(const k of ['states','contacts'])if(b[k]!==a[k])differences[k].push(i+1);
    for(const key of ['success','strict'])if(a.result[key]!==a.published[key])mismatches[key].push(i+1);
    assert.deepEqual(Object.keys(b.result).sort(),Object.keys(a.result).sort(),tag+' result fields');
    let changed=false;
    for(const [k,x] of Object.entries(a.result)){
      const actual=b.result[k],published=a.published[k];
      if(published===x)exactPublished++;
      if(typeof x==='number'){
        assert.equal(typeof actual,'number',tag+' '+k);
        if(Number.isInteger(x))assert.equal(x,actual,tag+' '+k);
        const delta=Math.abs(x-actual);maxDelta=Math.max(maxDelta,delta);numeric++;
        assert.ok(delta<=1e-10,tag+' '+k+' difference '+delta);
        if(Math.abs(x-published)>1e-10)changed=true;
      }else{
        assert.equal(actual,x,tag+' '+k);
        if(published!==x)changed=true;
      }
    }
    if(changed)mismatches.metrics.push(i+1);
  }
  for(const k of ['states','contacts','controls']){
    hashes[k]=aggregate(rows,k);nativeHashes[k]=aggregate(native,k);
  }
  const selected=[1,3,4,19,22,55].map(number=>{
    const {seed,result:r}=rows[number-1];
    return {number,seed,turns:r.net_turns,continuous:r.success,strict:r.strict,
      ordered_holds:r.ordered_holds,sequence:r.sequence,failures:r.all_failures};
  });
  return {name,mode,episodes:rows.length,steps:rows.length*3000,numeric_checks:numeric,
    published_checks:rows.length*Object.keys(native[0].result).length,exact_native_published:exactPublished,
    max_chrome_native_error:maxDelta,chrome_sha256:hashes,native_sha256:nativeHashes,
    different_step_digests:differences,published:scores(native.map(r=>r.published)),
    native:scores(native.map(r=>r.result)),chrome:scores(rows.map(r=>r.result)),
    changed_vs_published:mismatches,selected};
}

const records=[],results=[];
let chrome;
if(!process.argv.includes('--compare-only')){
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    page.on('console',m=>console.log(m.text()));
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
    const shell=new URL('wuji-paired-test.html',origin).href;
    await page.route(shell,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"/>'}));
    await page.goto(shell);
    chrome=browser.version();
    if(process.argv.includes('--probe')){
      const data=JSON.parse(await readFile(join(output,'paired.json'),'utf8'));
      for(const {name,mode,different_step_digests:d} of data.results){
        const previous=JSON.parse(await readFile(join(output,name+'-'+mode+'.json'),'utf8'));
        for(const number of new Set([...d.states,...d.contacts])){
          const prior=previous.rows[number-1];
          const record=await launch(page,name,mode==='stress',prior.seed);
          assert.deepEqual(record.trial,prior);
          const a=Float64Array.from(record.states),b=Float64Array.from(record.contacts);
          await writeFile(join(output,name+'-'+mode+'-'+number+'.bin'),
            Buffer.concat([Buffer.from(a.buffer),Buffer.from(b.buffer)]));
          console.log('Captured',name,mode,number,'after checking against original browser digests');
        }
      }
    }else for(const name of ['lite','paced'])for(const mode of ['standard','stress']){
      console.log('Running',name,mode);
      const rows=await launch(page,name,mode==='stress');
      await writeFile(join(output,name+'-'+mode+'.json'),JSON.stringify({chrome,rows}));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
if(process.argv.includes('--probe'))process.exit(0);
const native=JSON.parse(await readFile(join(output,'native.json'),'utf8'));
for(const name of ['lite','paced'])for(const mode of ['standard','stress']){
  const receipt=JSON.parse(await readFile(join(output,name+'-'+mode+'.json'),'utf8'));
  chrome??=receipt.chrome;
  assert.equal(receipt.chrome,chrome);
  const subset=native.records.filter(r=>r.name===name&&r.mode===mode);
  const result=compare(receipt.rows,subset,mode,name);
  results.push(result);
  records.push(receipt.rows);
  console.log(name,mode,result.chrome,'vs published',result.published,
    'largest error',result.max_chrome_native_error,'changed',result.changed_vs_published);
}
const ids=records[0].map(r=>r.seed);
for(const list of records)assert.deepEqual(list.map(r=>r.seed),ids);
const changes={};
for(const [index,label,key] of [[0,'Lite','success'],[2,'Paced','success'],[2,'Paced strict','strict']]){
  const normal=records[index],stress=records[index+1];
  assert.equal(new Set([...normal,...stress].map(r=>r.controls)).size,1);
  const passBoth=[],failBoth=[],onlyStandard=[],onlyDouble=[];
  for(let i=0;i<256;i++){
    const x=normal[i].result[key],y=stress[i].result[key];
    (x?y?passBoth:onlyStandard:y?onlyDouble:failBoth).push(i+1);
  }
  changes[label]={passBoth:passBoth.length,failBoth:failBoth.length,onlyStandard,onlyDouble};
}
const columns=['pair','seed'];
for(const program of ['lite','paced'])for(const scale of ['1x','2x']){
  const prefix=program+'_'+scale+'_';
  columns.push(prefix+'turns',prefix+'continuous');
  if(program==='paced')columns.push(prefix+'holds',prefix+'strict');
}
const table=[columns.join(',')];
for(let i=0;i<256;i++){
  const row=[i+1,ids[i]];
  for(const [k,list] of records.entries()){
    const r=list[i].result;
    row.push(r.net_turns.toFixed(6),r.success);
    if(k>=2)row.push(r.ordered_holds,r.strict);
  }
  table.push(row.join(','));
}
const csv=table.join('\n')+'\n';
const summary={native:native.meta,chrome,results,changes,table_sha256:createHash('sha256').update(csv).digest('hex')};
await writeFile(join(output,'paired.csv'),csv);
await writeFile(join(output,'paired.json'),JSON.stringify(summary,null,2)+'\n');
for(const report of results)for(const [key,rows] of Object.entries(report.changed_vs_published)){
  assert.deepEqual(rows,[],report.name+' '+report.mode+' '+key+' changed vs published');
}
