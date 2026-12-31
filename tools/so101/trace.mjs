// Inspect the real JSPI call boundaries. Run after check.mjs. Only the
// comparison process can see the stored validation outputs.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder,...requested]=process.argv.slice(2);
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base))throw Error('Use a loopback HTTP server');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--no-first-run']});
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base)return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>SO-101 trace</title>'});
    if(url.startsWith(base+'lab/'))return r.continue();
    return r.abort();
  });
  page.on('console',m=>console.error(m.text().slice(0,400)));
  await page.goto(base);
  const live=await page.evaluate(async batch=>{
    const {init}=await import('./lab/so101/engine.js');
    globalThis.driver=await init(new AbortController().signal,{review:batch});
    return driver.info.live;
  },!!process.env.REVIEW);
  assert.equal(live,!process.env.REVIEW);
  for(const key of requested.length?requested:['swap-0','stack-0','swap-1-0.15','swap-13-0.15']){
    const [mode,seed,opt]=key.split('-');
    const config={mode,seed:Number(seed),param:opt?Number(opt):mode==='swap'?-1:2};
    const now=Date.now();
    const {done,frames,ticks,counts,entries,places,geometry,pathDigest}=await page.evaluate(async config=>{
      const {definition,details}=await import('./lab/so101/guide.js');
      const {lines}=definition(config,a=>a);
      const names=Object.fromEntries(lines.map(([pos,,,file])=>[pos,file]));
      function test(value,note){if(!value)throw Error(note)}
      const close=(a,b)=>Math.abs(a-b)<2e-9;
      test(Object.keys(names).length===lines.length,'Overlapping source positions');
      const iter=driver.run(config);
      let i=0,ticks=0,zero,last,cmd,driverStage=0,entries=0,geometry=0;
      const frames=[],states=[],counts={},visits=new Set();
      try{
        while(i<120000){
          const {done,value:e}=await iter.next();
          test(!done&&e.idx===i,'Sequence '+i);
          test(+e.cycle===e.tick+Number(['sense','command'].includes(e.kind)),'Wrong cycle '+e.idx);
          test(e.file===names[e.pos]&&driver.info.files[e.file].text.split('\n')[e.pos-1].trim(),
            e.file+' '+e.pos+' '+e.kind+' '+e.owner);
          test(e.owner&&details(e,a=>a)&&details(e,(a,b)=>b),'Unmapped '+e.kind);
          counts[e.kind]=(counts[e.kind]||0)+1;
          visits.add(e.file+'#'+e.pos);
          entries+=e.calls.reduce((n,c)=>n+c.n,0);
          if(e.kind==='setup'){
            test(!i&&e.hz===50&&e.sub===10&&e.scene.parts.length>60,'Setup metadata');
            zero=e.offset;geometry=e.scene.indices.length/3;
            test(geometry>390000&&e.scene.vertices.length>3800000,'Missing original geometry');
          }
          if(e.kind==='camera'){
            test(e.image.length>0&&e.digest.length===64&&close(e.stamp,e.time),'Camera time');
            frames.push([e.camera,e.stamp,e.tick,e.digest]);
          }
          if(e.kind==='sense'){
            test(last&&driverStage===0&&e.tick===ticks&&close(e.time,last.time),'Stale encoder');
            for(let j=0;j<5;j++){
              const deg=last.pose.q[j]*180/Math.PI-zero[j];
              test(close(Math.round(deg/.0879)*.0879,e.encoder[j]),'Wrong sensor '+j);
            }
            test(close(Math.max(0,Math.min(100,(last.pose.q[5]*180/Math.PI+44.5)/1.3)),e.encoder[5]),'Grip sensor');
            test(e.calls.some(c=>c.path.endsWith('Executor.tick › SimWorld.read')),'No read call');
            driverStage=1;
          }
          if(e.kind==='command'){
            test(driverStage===1&&e.tick===ticks&&close(e.time,last.time),'Stale goal');
            test(e.calls.some(c=>c.path.endsWith('Executor.tick › SimWorld.write')),'No write call');
            for(let j=0;j<6;j++)test(close((j<5?e.goal[j]+zero[j]:e.goal[j]*1.3-44.5)*Math.PI/180,e.ctrl[j]),'Wrong goal '+j);
            driverStage=2;cmd=e.ctrl;
          }
          if(e.kind==='step'){
            test(driverStage===2&&++ticks===e.tick&&close(e.time,last.time+.02),'Physics drift '+e.tick);
            test(e.calls.some(c=>c.n===10&&c.path.endsWith('SimWorld.tick › mj_step'))&&
              e.calls.some(c=>c.n===5&&c.path.endsWith('SimWorld.tick › StickyJoints.step')),
              'Missing substeps '+JSON.stringify(e.calls));
            test(e.pose.ctrl.every((v,j)=>close(v,cmd[j])),'Lost control');
            states.push(e.time,...e.pose.ctrl,...e.pose.q);
            driverStage=0;
          }
          if(e.pose)last=e;
          i++;
          if(e.last){
            test(driverStage===0&&e.kind==='done','Stopped mid-cycle');
            const digest=await crypto.subtle.digest('SHA-256',Float64Array.from(states));
            const pathDigest=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
            return {done:e.result,pathDigest,frames,ticks,counts,entries,places:[...visits].sort(),geometry};
          }
        }
        throw Error('Step limit');
      }finally{iter.return?.()}
    },config);
    const {browser:b}=JSON.parse(readFileSync(join(folder,key+'.chrome.json')));
    assert.equal(ticks,b.count);
    assert.equal(pathDigest,b.trajectorySha256,'Run check.mjs first to record SHA-256 of every full state');
    assert.deepEqual(JSON.parse(JSON.stringify(done)),b.results); // Match the JSON sign convention for negative zero.
    assert.deepEqual(frames,b.frames.map(a=>a.slice(0,4)));
    console.log(JSON.stringify({key,live,geometry,pathDigest,counts,ticks,frames:frames.length,entries,places,seconds:(Date.now()-now)/1000}));
  }
}finally{await browser.close()}
