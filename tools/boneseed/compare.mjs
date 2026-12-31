// Compare every browser tick with an independent native run. This tool reads
// the reference arrays in Node, after the browser has returned its result.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const [base,dir,out,motion]=process.argv.slice(2);
const native=JSON.parse(readFileSync(join(dir,'native.json')));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/boneseed/scene.json',base).href);
  const report=await page.evaluate(async arg=>{
    const {init}=await import('./engine.js');
    const runner=await init(new AbortController().signal);
    const cfg=arg?{motion:(await import('./motion.js')).motionBytes(Uint8Array.from(atob(arg),c=>c.charCodeAt(0)))}:{};
    if(arg)cfg.motion=await cfg.motion;
    const trace=[],input=[],targets=[],actual=[],ref=[],counts={},visits=[];
    let last,ends=0;
    for(const e of runner.run(cfg)){
      if(!trace.length){actual.push(...e.state.sim);ref.push(...e.state.ref)}
      if(e.pos===160)input.push(...e.observation);
      if(e.pos===143)targets.push(...e.targets);
      if(e.pos>=1000){
        if(![e.a,e.b,e.c].every(Number.isFinite))throw Error('Invalid probe');
        counts[e.pos]=(counts[e.pos]||0)+1;
        if(e.pos===1808||e.pos===1827){
          if(e.a!==Math.floor(visits.length/2)||e.pos!==(visits.length%2?1827:1808))throw Error('Servo order');
          visits.push(e.a);
        }
      }
      trace.push(e.pos);
      if(e.cycleEnd){
        ends++;
        if(visits.length!==58||e.cycle!==ends||e.state.tick!==ends)throw Error('Control tick');
        visits.length=0;
        actual.push(...e.state.sim);ref.push(...e.state.ref);
      }
      last=e;
    }
    if(!last.last)throw Error('Missing finish event');
    function encode(v){
      const bytes=new Uint8Array(Float64Array.from(v).buffer);
      let blob='';
      for(let i=0;i<bytes.length;i+=8192)blob+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return btoa(blob);
    }
    const {tick,rms,worst,reason}=last.state;
    return {tick,rms,worst,reason,events:trace.length,probes:counts,arrays:{
      input:encode(input),targets:encode(targets),actual:encode(actual),ref:encode(ref)
    }};
  },motion?readFileSync(motion,'base64'):null);
  assert.equal(report.tick,native.steps);
  assert.equal(report.reason,native.stop);
  const diff={};
  for(const [key,str] of Object.entries(report.arrays)){
    const original=readFileSync(join(dir,key+'.bin'));
    assert.equal(createHash('sha256').update(original).digest('hex'),native[key+'_sha256']);
    const got=Buffer.from(str,'base64');
    if(key==='ref'){
      assert.equal(got.length,(native.steps+1)*36*8);
      assert.equal(original.length,native.frames*36*8);
    }else assert.equal(got.length,original.length);
    let maxAbs=0,worst=null;
    for(let i=0;i<got.length;i+=8){
      const d=Math.abs(got.readDoubleLE(i)-original.readDoubleLE(i));
      assert(Number.isFinite(d));
      if(d>maxAbs){maxAbs=d;worst=i/8}
    }
    diff[key]={elements:got.length/8,maxAbs,worst};
    assert(maxAbs<2e-8,key+' difference '+maxAbs);
  }
  delete report.arrays;
  report.probeVisits=Object.values(report.probes).reduce((a,b)=>a+b,0);
  console.log(report.tick,report.events,report.probeVisits,diff);
  writeFileSync(out,JSON.stringify({browser:browser.version(),native,trace:report,diff},null,2)+'\n');
}finally{await browser.close()}
