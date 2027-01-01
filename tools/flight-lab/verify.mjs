// Pair each original native race with a traced race and a Chrome Wasm run.
// Start the gallery locally first. The validation-only, uninstrumented Wasm
// module is served here from the build directory by Playwright interception.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const home=fileURLToPath(new URL('.',import.meta.url));
const [host,binaries,output=join(home,'results.csv')]=process.argv.slice(2);
const target=new URL('lab/flight-lab/',host);
assert(['localhost','127.0.0.1','[::1]'].includes(target.hostname));
const build=resolve(binaries);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--disable-gpu','--renderer-process-limit=1','--disable-extensions','--num-raster-threads=1']});
const results=[];
try{
  const page=await browser.newPage();
  page.on('pageerror',error=>{throw error});
  const test=new URL('check.html',target);
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==target.origin)return r.abort();
    if(url.href===test.href)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Flight checks</title>'});
    if(url.href===target.href+'plain.mjs')return r.fulfill({contentType:'text/javascript',path:join(build,'race.mjs')});
    if(url.href===target.href+'plain.wasm')return r.fulfill({contentType:'application/wasm',path:join(build,'race.wasm')});
    return r.continue();
  });
  await page.goto(test.href);
  const trials=await page.evaluate(async()=>{
    const {connect,load,families}=await import('./core.mjs');
    const {rig,tracks}=await load();
    const original=connect(await (await import('./plain.mjs')).default({
      wasmBinary:await (await fetch('./plain.wasm')).arrayBuffer()}));
    const cases=[];
    for(const [suite,items] of Object.entries(tracks))
      for(const row of items)cases.push({suite,row});
    for(const [i,family] of families.entries())for(let k=0;k<8;k++){
      const seed=910000+i*8+k;
      cases.push({suite:'generated',row:{family,seed,stress:k%2}});
    }
    const assert=(x,why)=>{if(!x)throw Error(why)};
    window.run=({row,policy})=>{
      const {state,gates}=rig.begin(row,policy),other=original.begin(row,policy);
      assert(JSON.stringify(other.gates)===JSON.stringify(gates),'geometry');
      let events=0,plans=0,forecasts=0,virtual=0,peak=0,passes=0,spinups=0;
      const track=new Float32Array(state[5]*30);
      const same=(a,b)=>{
        for(let k=0;k<30;k++)assert(Number.isFinite(a[k])&&a[k]===b[k],'state '+k+' tick '+a[0]);
      };
      same(state,other.state);
      while(true){
        let status=rig.tick(),baseline=original.tick(),p=rig.raw();
        same(p,original.raw());
        assert(p[2]===status&&status===baseline,'status');
        track.set(p.subarray(0,30),30*(p[0]-1));
        const t=rig.rows(p[61]);
        assert(t[0]===1035&&t[6]===1036&&t[t.length-6]===1051,'boundaries');
        let motors=0,rolls=0,inner=0,advan=0,judges=0,updated=0,orders=0,bins=0;
        for(let k=0;k<t.length;k+=6){
          const line=t[k];
          if(line===220||line===78)spinups++;
          if(line===237||line===96){
            assert(t[k+1]===motors&&p[50+motors]===t[k+2]&&Math.abs(t[k+2])<=1,'motor');
            motors++;
          }
          if(line===89||line===206)bins++;
          if(line===1037){orders++;assert(motors===4,'command')}
          if(line===1039){advan++;assert(orders===1,'dynamics')}
          if(line===1043||line===1044){judges++;assert(advan===1,'judgement')}
          if(line===1047)updated++;
          if(line===259){rolls++;inner+=t[k+2]}
          if(line===1046)passes++;
          for(let j=0;j<6;j++)assert(Number.isFinite(t[k+j]),'trace data');
        }
        assert(bins===8&&advan===1&&judges===1&&passes===p[1],'path');
        assert(updated===(p[55]||p[0]===p[5]?0:1),'update condition');
        assert(rolls===p[62]&&inner===p[63],'forecast counters');
        if(inner)assert(rig.path(inner).every(Number.isFinite),'preview positions');
        if(updated)for(let i=0;i<3;i++)assert(p[6+i]===p[58+i],'position');
        const speed=Math.hypot(p[9],p[10],p[11]);
        peak=Math.max(peak,speed);events+=p[61];plans+=p[64]?1:0;
        forecasts+=rolls;virtual+=inner;
        if(status){
          assert(spinups===1,'measure the motor lag once');
          const buf=new Uint8Array(track.buffer,0,p[0]*120);
          let bytes='';
          for(let i=0;i<buf.length;i+=8192)bytes+=String.fromCharCode(...buf.subarray(i,i+8192));
          return {steps:p[0],status,reason:p[55],passes,peak,events,plans,forecasts,virtual,frames:btoa(bytes)};
        }
      }
    };
    return cases.flatMap(trial=>['perf','compact'].map(policy=>({...trial,policy})));
  });
  const input=trials.map(({row,policy})=>JSON.stringify({...row,policy:policy==='compact'?1:0})).join('\n')+'\n';
  const native=mode=>{
    const cmd=spawnSync(join(build,mode),['frames'],{input,maxBuffer:180*1024*1024});
    if(cmd.status!==0)throw cmd.error||Error(cmd.stderr.toString());
    return cmd.stdout;
  };
  const original=native('plain');
  assert(native('traced').equals(original),'Native traces changed the rollout');
  let next=0;
  for(const trial of trials){
    const {suite,row,policy}=trial;
    const {steps,status,reason,passes,peak,frames,...counts}=await page.evaluate(x=>window.run(x),trial);
    const webBuffer=Buffer.from(frames,'base64');
    const other=new Float32Array(webBuffer.buffer,webBuffer.byteOffset,steps*30);
    let nativeStatus=0,elapsed=0,nativeGates=0,peakNative=0,maxDelta=0,firstMm=0;
    while(!nativeStatus){
      const state=new Float32Array(original.buffer,original.byteOffset+next,30);
      next+=120;elapsed++;
      assert.equal(elapsed,state[0]);
      nativeGates=state[1];nativeStatus=state[2];
      peakNative=Math.max(peakNative,Math.hypot(...state.slice(9,12)));
      if(elapsed<=steps){
        const k=(elapsed-1)*30;
        const err=Math.hypot(...[6,7,8].map(i=>state[i]-other[i+k]));
        maxDelta=Math.max(maxDelta,err);
        if(err>.001&&!firstMm)firstMm=elapsed;
      }
    }
    results.push({suite,seed:row.seed,policy,native_outcome:nativeStatus,chrome_outcome:status,
      chrome_cause:reason,native_ticks:elapsed,chrome_ticks:steps,native_gates:nativeGates,
      chrome_gates:passes,native_peak_mps:peakNative.toFixed(6),chrome_peak_mps:peak.toFixed(6),
      max_distance_m:maxDelta.toPrecision(7),first_mm_tick:firstMm||'',...counts});
  }
  assert.equal(next,original.length);
  console.log('Browser',browser.version());
  for(const name of [...new Set(results.map(r=>r.suite)),'all'])for(const type of ['perf','compact']){
    const a=results.filter(r=>(name==='all'||r.suite===name)&&r.policy===type);
    console.log(name,type,a.length,'CPU',a.filter(r=>r.native_outcome===1).length,'Chrome',a.filter(r=>r.chrome_outcome===1).length,
      'outcome changes',a.filter(r=>r.native_outcome!==r.chrome_outcome).length,
      'tick changes',a.filter(r=>r.chrome_ticks!==r.native_ticks).length,'steps',a.reduce((n,r)=>n+r.chrome_ticks,0));
  }
  writeFileSync(output,[Object.keys(results[0]),...results.map(Object.values)].map(row=>row.join(',')).join('\n')+'\n');
}finally{await browser.close()}
