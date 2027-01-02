// Compare full flights to the author's *unmodified* npm benchmarks, then
// compare all recorded camera inputs and keyframes with the uninstrumented engine.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,base='http://127.0.0.1:4322/',out]=process.argv.slice(2);
const official=['eval','heldout'].flatMap(k=>JSON.parse(readFileSync(join(dir,'outputs/vision-'+k+'.json'))));
assert.equal(official.length,56);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/cases.js',base).href);
  const {sha,rows}=await page.evaluate(async()=>{
    const {sources,compile,scenario}=await import('./drone-race-lab/source.js');
    const {sha}=await import('./drone-race-lab/pins.js');
    const {run}=await import('./drone-race-lab/worker.js');
    const init=(await import('./q4flight/mj.js')).default;
    const texts=await sources(new AbortController().signal,()=>{});
    const [mj,bare,tapped]=await Promise.all([init(),compile(texts,false),compile(texts,true)]);
    const conf=[{}, {mode:'mask'}, {mode:'blind'}, ...[7,8,9,11,12].map(speed=>({speed}))];
    for(const first of [1,101])for(const family of ['perturbed','s-turn'])
      for(let number=first;number<first+12;number++)conf.push({family,number,speed:8});
    conf.push({speed:'matched'},{speed:'sprint'});
    function same(a,b,loc){
      if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Trace changed '+loc);
    }
    const rows=[];
    for(const config of conf){
      const {track,options}=scenario(bare,config);
      const {frames,observations,...stats}=bare.simulate(mj,track,options);
      const r=run(mj,tapped,config);
      same(r.stats,stats,'flight results');
      same(r.cycles.length,observations.length,'camera count');
      same(r.poses.length,Math.round(frames.at(-1).t*1000),'physics count');
      for(let i=0;i<r.cycles.length;i++){
        const c=r.cycles[i],o=observations[i];
        same(c.t,o.t,'capture clock');
        if(c.rgb.length!==o.rgb.length||c.rgb.some((x,k)=>x!==o.rgb[k]))throw Error('Camera pixels changed');
        same(c.refs,o.refs.map(x=>x.p),'plan samples');
      }
      for(let i=0;i<r.ticks.length;i++){
        const codes=r.ticks[i].map(op=>op[0]);
        same(codes.includes(204),i%2===0,'motor cadence');
        same(codes.filter(n=>n===49).length,1,'physics cadence');
      }
      for(const f of frames){
        const m=Math.round(f.t*1000),z=m?r.poses[m-1]:r.initial;
        for(const key of Object.keys(f))same(z[key],f[key],'state.'+key+' @ '+m);
      }
      rows.push({family:config.family||'alpha',layout:config.number,mode:config.mode||'vision',clock:config.speed||10,
        seed:options.seed,speed:options.speed,status:stats.status,passed:stats.passed,gates:track.gates.length,hit:stats.hit,
        braking:stats.braking,time:stats.time,peak:stats.peak,min:stats.min,images:observations.length,
        physicsSteps:r.ticks.length,frames:frames.length,passTimes:stats.passes.map(x=>x.time)});
    }
    return {sha,rows};
  });
  const maxAbs={time:0,min:0,peak:0,passTime:0};
  for(const [i,ref] of official.entries()){
    const row=rows[i];
    for(const k of ['status','braking','passed','hit','speed','seed'])assert.deepEqual(row[k],ref[k],i+' '+k);
    assert.equal(row.images,ref.frames);
    row.node={time:ref.time,peak:ref.peak,min:ref.min,passTimes:ref.passes.map(g=>g.time)};
    assert.equal(row.min>=.03,ref.min>=.03,'3 cm margin '+i);
    for(const k of ['time','min','peak'])maxAbs[k]=Math.max(maxAbs[k],Math.abs(row[k]-ref[k]));
    for(const [j,g] of ref.passes.entries())maxAbs.passTime=Math.max(maxAbs.passTime,Math.abs(row.passTimes[j]-g.time));
  }
  const sum=k=>rows.reduce((s,r)=>s+r[k],0);
  const results={sha,comparedWithOfficial:official.length,maxAbs,
    instrumentation:{flights:rows.length,keyframes:sum('frames'),images:sum('images'),physicsSteps:sum('physicsSteps')},rows};
  console.log(maxAbs,results.instrumentation,rows.slice(-2));
  assert.ok(maxAbs.time<=.003&&maxAbs.min<.012&&maxAbs.peak<.08&&maxAbs.passTime<.007);
  if(out)writeFileSync(out,JSON.stringify(results,null,2)+'\n');
}finally{await browser.close()}
