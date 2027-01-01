// node check.cjs <local URL> <output.jsonl> [--trace] [seed ...]
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=new URL(process.argv[2]),dest=process.argv[3],args=process.argv.slice(4);
assert(['localhost','127.0.0.1'].includes(base.hostname)&&dest);
const trace=args.includes('--trace');
let seeds=args.filter(x=>x!=='--trace').map(Number);
if(!seeds.length)seeds=Array.from({length:20},(_,i)=>100+i);
assert(seeds.every(n=>Number.isInteger(n)&&n>=100&&n<120));
assert.equal(new Set(seeds).size,seeds.length);
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('jiayi/',base).href,{waitUntil:'domcontentloaded'});
    console.log(browser.version(),await page.evaluate(async root=>{
      const m=await import(root+'lab/novakfoam/engine.js');
      window.adapter=await m.init(new AbortController().signal);
      return adapter.info;
    },base.href));
    fs.writeFileSync(dest,'');
    for(const seed of seeds){
      const run=await page.evaluate(async n=>adapter.simulate(n),seed);
      const {pass,moves,gt_max_pos_err_mm,gt_max_yaw_err_deg}=run.result;
      assert.equal(run.result.seed,seed);
      if(trace){
        const check=await page.evaluate(async n=>{
          const events={},calls=new Set();
          let steps=0,count=0;
          const sequence=await adapter.run({seed:n});
          try{
            for(;;){
              const {value:e,done}=await sequence.next();
              if(done||e.idx!==count++||!e.file||!e.owner)throw Error('Missing stop or stack');
              events[e.kind]=(events[e.kind]||0)+1;
              if(e.substeps){
                if(!e.pose||e.pose.q.length!==34)throw Error('Missing arm pose');
                steps+=e.substeps;
              }
              calls.add(e.owner);
              if(e.last)return {steps,events,result:e.result,owners:calls.size};
            }
          }finally{sequence.return?.()}
        },seed);
        assert.deepEqual(check.result,run.result);
        assert.equal(check.steps,run.steps);
        assert.equal(check.events.stage||0,moves*9);
        assert.equal(check.events.motion,check.events.command);
        assert.equal(check.events.holdCommand,check.events.hold);
        assert.equal(check.events.done,1);
        assert(check.owners>5);
        console.log('trace',check.events);
      }
      fs.appendFileSync(dest,JSON.stringify(run)+'\n');
      console.log(seed,pass,moves,gt_max_pos_err_mm,gt_max_yaw_err_deg,run.steps,run.samples);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
