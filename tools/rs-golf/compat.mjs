// Compatibility of the shared 3.3.0 wrapper with the original three families.
// Every current outcome is checked against its existing per-seed record.
// For three starts compare every decision's physical state against the old
// binary, loaded through a local test-only route in a separate worker.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {basename,join} from 'node:path';
import assert from 'node:assert/strict';
import {launch,site,useWheel} from '../mw-golf/context.mjs';

const old={
  'build.js':'610a7136e611e9ef76080c2eb0ef6645c49d6461799fa13d52c1594860227539',
  'engine.bin':'c1f439d764eef356f8cac1ecad10c2b22c9ddaf486cbae381c917a2770634d45',
  'index.js':'d91c84f618eb99703a42512b54ad5b951a8103ee1050b8297bfd5d2ff78a4c31',
  'scene.js':'effb03368bedfa1a046b5b0287cf1bdf18f09a0d589472ad966e001a5f0cf38c'
};
const count=Number(process.env.COUNT||500);
assert(Number.isInteger(count)&&count>0&&count<=500);
const sampled=[300000,300097,300499],all=Array.from({length:count},(_,i)=>300000+i);
const starts=[...new Set([...all,...sampled])];
const sha=b=>createHash('sha256').update(b).digest('hex');
const root=process.env.MJ330_BEFORE;
if(!root)throw Error('Set MJ330_BEFORE to docs/lab/vendor/mj330 from gallery bcbffc9');
const baseline={};
for(const [key,h] of Object.entries(old)){
  const bytes=await readFile(join(root,key));assert.equal(sha(bytes),h,key);baseline[key]=bytes;
}
const oldHash='9c3912772f0c7b48e6d86146693a96c528b1707249eab36c6ad916f5205d7860';
const currentHash='e1890acd7436feeb3a0e1edeab9be801e65591ac1f583f66d093f3c3f84a7438';
const report=new Map(),files={};
for(const file of ['policy-golf/fetch/results.csv','mw-golf/results.csv']){
  const bytes=await readFile(new URL('../'+file,import.meta.url));files[file]=sha(bytes);
  const lines=bytes.toString().trim().split('\n'),names=lines.shift().trim().split(',');
  for(const line of lines){
    const f=line.trim().split(','),r=Object.fromEntries(names.map((k,i)=>[k,f[i]]));
    const task=r.task||r.program,out=r.task?[+r.chrome_ok,+r.chrome_steps]:[+r.chrome_final,+r.chrome_first,+r.chrome_hits];
    if(!report.has(task))report.set(task,new Map());
    report.get(task).set(+r.seed,out);
  }
}
assert.equal(report.size,16);
const driver=`
import {Runner} from './lab/runner.js';
import {settings} from './lab/fetch/golf/settings.js';
import {load} from './lab/fetch/golf/index.js';
import {sha} from './lab/vendor/mj330/build.js?v=e1890acd';
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
onmessage=async({data:{key,seeds,sampled,local}})=>{
  try{
    const mw=key.startsWith('mw-'),task=key==='reach30'?'reach':key;
    const options=settings(new URLSearchParams({task,revision:key==='reach30'?'30':'',seed:300000,
      fetchAssets:local?'local':''}));
    const robot=await load({options,compare:true}),runner=new Runner(robot),d=robot.data;
    const fields=[d.qpos,d.qvel,d.act,d.ctrl,d.mocap_pos,d.mocap_quat,d.qacc_warmstart];
    const width=1+fields.reduce((s,x)=>s+x.length,0);
    const rows=[],probes={};
    for(const seed of seeds){
      runner.reset({seed});
      const a=sampled.includes(seed)?new Float64Array(width*501):null;
      let i=0;
      function add(){
        if(!a)return;
        a[i++]=d.time;
        for(const x of fields){a.set(x,i);i+=x.length}
      }
      add();
      while(!runner.done){
        while(runner.next()){}
        add();
      }
      const r=robot.result();
      if(!r||r.seed!==seed||r.steps!==runner.count)throw Error('Bad lifecycle '+key);
      rows.push([seed,mw?[+r.success,r.steps]:[+r.success,r.first,r.hits]]);
      if(a)probes[seed]={decisions:r.steps,width,numpy:r.version,sha:await digest(a.subarray(0,i))};
    }
    robot.dispose();
    postMessage({sha,rows,probes});
  }catch(e){postMessage({error:e.stack||String(e)})}
};`;
const {browser,page,errors}=await launch();
const audit={chrome:browser.version(),baseline:oldHash,current:currentHash,priorReports:files,
  sampled,startsPerProgram:starts.length,programs:{}};
const output=process.argv[2];
let previous=false;
try{
  const mwLocal=await useWheel(page),gymLocal=!!process.env.GYM_WHEEL;
  if(gymLocal){
    const wheel=await readFile(process.env.GYM_WHEEL);
    assert.equal(sha(wheel),'f60b818e940ccf996f2dd54547b50b71fc0313772dd957d1bbc6bdc48fa0da45');
    await page.route('**/lab/fetch/gym.whl',r=>{
      const range=/^bytes=(\d+)-(\d+)$/.exec(r.request().headers().range);
      assert(range);
      const a=+range[1],b=+range[2];
      assert(0<=a&&a<=b&&b<wheel.length);
      return r.fulfill({status:206,contentType:'application/octet-stream',body:wheel.subarray(a,b+1),
        headers:{'Content-Range':'bytes '+a+'-'+b+'/'+wheel.length}});
    });
  }
  await page.route('**/__test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Compatibility check</title>'}));
  await page.route('**/__compat.mjs',r=>r.fulfill({contentType:'text/javascript',body:driver}));
  await page.route('**/lab/vendor/mj330/**',r=>{
    const name=basename(new URL(r.request().url()).pathname);
    if(!previous)return r.continue();
    assert(Object.hasOwn(baseline,name));
    return r.fulfill({contentType:name.endsWith('.js')?'text/javascript':'application/octet-stream',body:baseline[name]});
  });
  await page.goto(new URL('__test.html',site).href);
  const date=performance.now();
  async function check(key,before){
    previous=before;
    const seeds=before?sampled:starts;
    const local=key.startsWith('mw-')?mwLocal:gymLocal;
    const data=await page.evaluate(command=>new Promise((resolve,reject)=>{
      const w=new Worker('./__compat.mjs',{type:'module'});
      w.onmessage=({data:d})=>{w.terminate();d.error?reject(Error(d.error)):resolve(d)};
      w.onerror=e=>{w.terminate();reject(Error(e.message))};w.postMessage(command);
    }),{seeds,sampled,key,local});
    assert.equal(data.sha,before?oldHash:currentHash);
    assert.equal(data.rows.length,seeds.length);
    for(const [seed,row] of data.rows)assert.deepEqual(row,report.get(key).get(seed),key+' '+seed);
    return data.probes;
  }
  const selected=process.env.TAGS?.split(',');
  for(const key of report.keys()){
    if(selected&&!selected.includes(key))continue;
    const reference=await check(key,true);
    const now=await check(key,false);
    assert.deepEqual(now,reference,key+' state trajectory');
    console.log(Math.round((performance.now()-date)/1000)+' s',key,starts.length,'prior outcomes, 3 exact state logs');
    audit.programs[key]=now;
    if(output)await writeFile(output,JSON.stringify(audit,null,2)+'\n');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
