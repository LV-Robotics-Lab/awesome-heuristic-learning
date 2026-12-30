// Every native target, prediction, clipped angle, site and body pose. The
// browser receives no Python reference data. Compare in Node after each run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium}=createRequire(import.meta.url)('playwright');
const runner=fileURLToPath(new URL('native.py',import.meta.url));
const [checkout,base='http://127.0.0.1:4198/']=process.argv.slice(2);
if(!checkout)throw Error('Expected pinned evocode/dex5s path and optional local site URL.');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--disable-background-networking','--no-first-run','--num-raster-threads=1','--renderer-process-limit=1'
]});
const work=mkdtempSync(join(tmpdir(),'keypoints-')),file=join(work,'ref.f64');
try{
  const report={chrome:browser.version(),mujoco:'4.2.0',native:{python:'3.12',numpy:'2.6.0'},rows:[]};
  const published={solution:[65.6793,67.0925],curl:[41.6920,42.4776],static:[24.6805,24.6978]};
  for(const candidate of ['solution','curl','static'])for(const split of ['dev','test']){
    const shape=[candidate,split].join(' ');
    const result=spawnSync(process.env.PYTHON||'python3',['-B',runner,resolve(checkout),candidate,split,file],{encoding:'utf8'});
    if(result.status!==0)throw Error(result.stderr||result.error||'Native evaluation failed');
    const ref=JSON.parse(result.stdout);
    assert.equal(ref.reward,published[candidate][+(split==='test')]);
    const bytes=readFileSync(file);
    rmSync(file);
    const native=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/8);
    const page=await browser.newPage();
    await page.goto(new URL('lab/dex-keypoints/manifest.js',base).href);
    const run=await page.evaluate(async options=>{
      const {default:init}=await import('../vendor/mj42/init.js');
      const {load}=await import('./index.js');
      const {Runner}=await import('../runner.js');
      const r=await fetch('../vendor/mj42/mujoco.bin');
      const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const mj=await init({wasmBinary});
      const task=await load({mj,options,signal:new AbortController().signal});
      const runner=new Runner(task);
      const info=task.detail().dex.reference;
      const n=options.split==='test'?2880:1440;
      const rows=new Float64Array(n*455);
      const ok=(v,msg)=>{if(!v)throw Error(msg)};
      ok(task.visual.shapes.length===47,'missing shapes');
      let count=0,segments=0,last=null,clips=0;
      while(!runner.done){
        const before=task.data.qpos.slice();
        let moved=false;
        while(runner.next()){
          const idx=runner.event.line;
          const {dex:s}=task.detail();
          const row=s.hits.at(-1);
          ok((row===-47)===!!s.verdict,'early score');
          if(row===-31)ok(!s.clipped&&!s.predicted&&!s.tip&&!s.sites,'stale solver data');
          if(row===-37){
            moved=true;
            ok(s.applied.every((v,j)=>v===s.clipped[j]),'clip missed');
            ok(runner.ops.at(-1).calls.some(c=>c.path.endsWith('evaluate › mj_forward')),'forward call');
          }
          if(!moved)ok(before.every((v,j)=>v===task.data.qpos[j]),'advanced early');
          if(row===-38){
            ok(moved,'sites before forward');
            const t=task.data;
            const packet=[...s.keypoints,...s.predicted,...s.applied,...s.sites,...t.xpos,...t.xmat];
            ok(packet.length===455&&packet.every(Number.isFinite),'record shape');
            rows.set(packet,455*count++);
            clips+=s.applied.filter((x,j)=>x!==s.predicted[j]).length;
          }
          if(row===-42)segments++;
          if(row===-47)last=s.verdict;
          ok(idx!=null,'unmapped event');
        }
      }
      ok(count===n&&segments===n/90,'wrong episode length');
      runner.reset();
      ok(!task.detail().dex.verdict&&!task.detail().dex.keypoints,'dirty reset');
      task.destroy();
      window.records=new Uint8Array(rows.buffer);
      return {score:last,clips,python:info.python,numpy:info.numpy};
    },{split,candidate});
    const actual=new Uint8Array(bytes.byteLength);
    for(let i=0;i<actual.length;i+=262144){
      const packet=await page.evaluate(i=>window.records.subarray(i,i+262144).toBase64(),i);
      actual.set(Buffer.from(packet,'base64'),i);
    }
    await page.close();
    const sim=new Float64Array(actual.buffer);
    const errors={};
    for(const [key,start,end] of [
      ['target_mm',0,63],['predict_rad',63,85],['applied_rad',85,107],['sites_mm',107,167],
      ['body_m',167,239],['rotation',239,455]
    ]){
      let max=0;
      for(let i=0;i<ref.frames;i++)for(let j=start;j<end;j++){
        const k=i*455+j;
        max=Math.max(max,Math.abs(native[k]-sim[k]));
      }
      errors[key]=max;
    }
    console.error(shape,run.score.reward,run.clips,JSON.stringify(errors));
    assert.deepEqual(run.score,ref,shape);
    for(const [key,error] of Object.entries(errors))assert(error<1e-9,key+' error '+error);
    report.pyodide={python:run.python,numpy:run.numpy};
    report.rows.push({candidate,...ref,clamped:run.clips,errors,reference:createHash('sha256').update(bytes).digest('hex')});
  }
  console.log(JSON.stringify(report,null,2));
}finally{
  rmSync(work,{recursive:true,force:true});
  await browser.close();
}
