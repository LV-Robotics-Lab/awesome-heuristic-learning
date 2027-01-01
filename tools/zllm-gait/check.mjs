import {appendFileSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {local} from './local.mjs';
import {compare} from './compare.mjs';
import {scenes} from '../../docs/lab/zllm-gait/scenes.js';

export const jobs=[
  ...scenes.slice(0,31).map((_,i)=>({case:i})),
  {case:0,camera:'monitor'}, {case:0,camera:'off'}, {case:0,fps:50},
  {case:0,plant:'ideal'}, {case:0,slot:0},
  {case:12,fps:50}, {case:13,fps:50}, {case:12,camera:'monitor'},
  {case:13,camera:'monitor'}, {case:1,plant:'ideal'}, {case:2,plant:'ideal'},
  {case:3,plant:'ideal'}, {case:4,plant:'ideal'}, {case:5,plant:'ideal'},
  {case:3,camera:'off'}, {case:1,camera:'off'},
  {case:31},
];
// Keep the original test indices stable, including the Field10 regression
// and the alternative settings. Nominal walk 0 is the rhythm comparison.
for(const index of [0,4,8,21,27,31,47])jobs[index].rhythm=true;
const script=fileURLToPath(new URL('./native.py',import.meta.url));
const env=process.env;

function delta(a,b){
  let max=0,where='',observed=0;
  const visit=(obj,ref,key)=>{
    if(typeof obj==='number'){
      assert(Number.isFinite(obj)&&Number.isFinite(ref),key);
      observed++;
      const gap=Math.abs(obj-ref);
      if(gap>max){max=gap;where=key}
    }else if(obj&&typeof obj==='object'){
      assert.deepEqual(Object.keys(obj).sort(),Object.keys(ref).sort(),key);
      for(const name of Object.keys(obj))visit(obj[name],ref[name],key+'.'+name);
    }else assert.equal(obj,ref,key);
  };
  visit(a,b,'');
  return {max,where,observed};
}

export async function run(index,dir){
  const options=jobs[index];
  assert(options,'Unknown index '+index);
  const name=scenes[options.case].slice(0,3).join('-');
  const accelerate=!env.SCALAR;
  const dest=resolve(dir,(accelerate?'':'scalar-')+String(index).padStart(2,'0')+'.json');
  const folder=mkdtempSync(resolve(tmpdir(),'zllm-check-'));
  const ref=arg=>execFileSync(env.PYTHON||'python3.12',[script,env.ZLLM,env.WALK_WORK,folder,
    JSON.stringify(options),...arg],{stdio:['ignore','ignore','pipe'],encoding:'utf8'});
  try{
    const start=performance.now();
    console.log(index,name,'native',JSON.stringify(options));
    ref(env.FIXTURE?['--cached',env.FIXTURE]:[]);
    if(env.PLAIN)copyFileSync(resolve(env.PLAIN,(accelerate?'fused':'scalar')+'.bin'),folder+'/plain.bin');
    console.log(index,name,'Chrome');
    const {page,errors,version,close}=await local([folder]);
    let report;
    try{
      report=await page.evaluate(compare,{options,name,plain:!!env.PLAIN,accelerate});
      report.index=index;report.chrome=version;
      writeFileSync(folder+'/configuration.json',JSON.stringify(report.config));
      for(let i=0;i<report.web.count*(139+report.config.qpos-29)*8;i+=1<<20){
        const part=await page.evaluate(i=>window.computed.subarray(i,i+(1<<20)).toBase64(),i);
        appendFileSync(folder+'/computed.f64',Buffer.from(part,'base64'));
      }
      assert.deepEqual(errors,[]);
    }finally{await close()}
    ref(['--score']);
    const scored=JSON.parse(readFileSync(folder+'/score.json','utf8'));
    report.rejudge=delta(report.web.metrics,scored.metrics);
    if(report.rhythm){
      report.rhythm.rejudge=delta(report.rhythm.web.summary,scored.rhythm.summary);
      assert(report.rhythm.rejudge.max<1e-6,'CPython and browser rhythm disagree');
    }
    const {config:c,controller,web,host,drift}=report;
    report.scenario={name:c.name,camera:c.camera,fps:c.fps,slot:c.phase/1000,plant:c.plant};
    report.model=c.modelHash;
    delete report.config;
    writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
    const mismatches=Object.entries(controller).map(([k,s])=>[k,s.frames]).filter(([,n])=>n);
    console.log(index,name,'native/browser',+host.metrics.success,+web.metrics.success,
      host.count,web.count,'controller mismatches',JSON.stringify(mismatches),'first q',
      drift.bits.qpos.first?.[0],'optical MAE',report.optical?.mae?.toFixed(2),
      'scoring max',report.rejudge.max,'seconds',((performance.now()-start)/1000).toFixed(1));
    assert(report.rejudge.max<1e-7,'scoring mismatch');
    if(report.plainController)assert.deepEqual(report.plainController,controller,'instrumentation effect');
    return report;
  }finally{
    rmSync(folder,{recursive:true,force:true});
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(!env.ZLLM||!env.WALK_WORK||!process.argv[2])throw Error('Set ZLLM and WALK_WORK, give a result directory and optional space-separated indices');
  const dir=process.argv[2],ids=process.argv.slice(3).map(Number);
  mkdirSync(dir,{recursive:true});
  if(env.FIXTURE)assert.equal(ids.length,1,'Only one private cached native trial');
  for(const i of ids.length?ids:jobs.keys())await run(i,dir);
}
