// Author's test sequence, unmodified native evaluator and live Chrome ports.
// Only the trial key crosses into Chrome. No reference values feed the simulation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium}=createRequire(import.meta.url)('playwright');
const native=fileURLToPath(new URL('./native.py',import.meta.url));
const [repo,url='http://127.0.0.1:4198/',...selected]=process.argv.slice(2);
if(!repo)throw Error('Provide the pinned evocode/revo3 directory and optional site root URL.');
const keys=selected.length?selected:['nominal',...Array.from({length:10},(_,i)=>String(i+1)),'low','static'];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--no-first-run','--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1'
]});
const work=mkdtempSync(join(tmpdir(),'revo91-')),path=join(work,'native.f64');
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.goto(new URL('lab/ball/revo91-meta.js',url).href);
  await page.evaluate(async()=>{
    const {world91}=await import('./revo91-world.js');
    const {trial91}=await import('./revo91.js');
    const {Runner}=await import('../runner.js');
    const physics=await world91();
    window.runTrial=async key=>{
      const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
      const {mj,data:d,ball,geom,model:m}=physics;
      const task=trial91(physics,key),runner=new Runner(task);
      const pos=Array.from(d.qpos.slice(-7,-4)),origin=Array.from(m.qpos0.slice(-7,-4));
      const at=key==='static'?1:5;
      const bytes=new Float64Array(10000*82);
      let n=0,free=0,turns=0;
      while(!runner.done){
        const gather=!n||n===199||n===200||n===9999;
        const before=d.time;
        let hit=0;
        while(runner.next()){
          const i=runner.event.line;
          if(i===at)hit++;
          if(!gather)continue;
          const event=runner.ops.at(-1);
          const {revo91:r}=task.detail();
          assert((i<at)===(before===d.time),'physics moved on wrong line');
          assert(r.cursor.policy===(i<at),'source mismatch');
          assert((i===at+6)===!!r.result,'premature result');
          if(i===at)assert(event.calls?.[0]?.path==='tick › evaluate › mj_step','step path');
          if(at===5&&i===3)assert(event.calls?.at(-1)?.n===21&&event.calls.at(-1).path.endsWith('command › map › math.sine'),'sine path');
          if(i===at-1)assert(task.waveState().ctrl.every((c,j)=>c===d.ctrl[j]),'actuator graph');
          if(!n&&i<at-1)assert(!task.waveState(),'premature graph');
        }
        assert(hit===1,'unexpected substeps');
        const absent=+!mj.contact(geom);
        const z=d.cvel[6*ball+2];
        bytes.set([d.time,...d.ctrl,...d.qpos,...d.qvel,...d.xpos.subarray(3*ball,3*ball+3),z,absent],n*82);
        free+=absent;
        if(n>=200)turns+=z*.002/(2*Math.PI);
        assert((n>=200)===runner.ops.some(op=>op.line===at+5),'warmup boundary');
        // Vary display updates independently of integration steps.
        if(n%13===0){
          mj.renderState.qpos.set(d.qpos);
          mj.renderState.time=d.time;
          mj.mj_fwdPosition(m,mj.renderState);
        }
        n++;
      }
      const {result}=task.detail().revo91;
      assert(n===10000&&turns===result.turns&&free===result.air_frames,'wrong scorer');
      runner.reset();
      assert(!task.waveState()&&!task.detail().revo91.result&&runner.state().line===-1&&d.time===0,'dirty reset');
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      return {n,pos,origin,result,code:task.raw,
        digest:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')};
    };
  });
  const report={browser:browser.version(),mujoco:'4.2.0',numpy:'2.6.0',rows:[]};
  for(const key of keys){
    const run=spawnSync(process.env.PYTHON||'python3',['-B',native,resolve(repo),key,path],{encoding:'utf8'});
    if(run.status!==0)throw Error(run.stderr||run.error||'Native evaluator failed');
    const ref=JSON.parse(run.stdout);
    const bytes=readFileSync(path);
    const digest=createHash('sha256').update(bytes).digest('hex');
    rmSync(path);
    const trial=await page.evaluate(k=>window.runTrial(k),key);
    assert.equal(trial.code,ref.code);
    assert.deepEqual(trial.pos,trial.origin.map((v,j)=>v+ref.offset[j]));
    assert.equal(bytes.length,trial.n*82*8);
    assert.deepEqual(ref.result,ref.published,'The native platform differs from results.txt at '+key);
    assert.equal(trial.digest,digest,'Post-step values differ at '+key);
    for(const field of ['air_frames','turns','score'])assert.equal(trial.result[field],ref.result[field],key+' '+field);
    const peakError=Math.abs(trial.result.peak_mm-ref.result.peak_mm);
    assert(peakError<1e-12,'peak distance mismatch');
    const verdict=key==='low'||key==='static'?null:trial.result.turns>=1&&!trial.result.dropped;
    if(verdict!=null)assert.equal(verdict,true);
    report.rows.push({key,bytes:ref.code.length,offset:ref.offset,steps:trial.n,digest,verdict,
      ...trial.result,peakError});
    console.error(key,trial.n,trial.result.turns,trial.result.air_frames,peakError);
  }
  console.log(JSON.stringify(report,null,2));
}finally{
  await browser.close();
  rmSync(work,{recursive:true,force:true});
}
