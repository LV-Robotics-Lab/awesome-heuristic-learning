// Run an independent browser reconstruction of every recorded motor command.
// The private reference is only read by this comparison, never by the demo.
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const archive=path.resolve(process.argv[2]),ref=path.resolve(process.argv[3]);
const site=process.env.BASE_URL||'http://127.0.0.1:4377/';
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--renderer-process-limit=1','--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    await page.route(/https:\/\/.*/,r=>r.abort());
    for(const [url,file] of [['local-archive',archive],['expected',ref]]){
      await page.route('**/'+url,r=>r.fulfill({path:file}));
    }
    await page.goto(site+'lab/cruzr-assembly/assets.json');
    const summary=await page.evaluate(async()=>{
      const {init}=await import('./runtime.js');
      const archive=await fetch('local-archive').then(r=>r.blob());
      const chan='audit-'+crypto.randomUUID(),bus=new BroadcastChannel(chan);
      let fail;
      const cancelled=new Promise((_,reject)=>{fail=reject});
      const timer=setInterval(()=>bus.postMessage(archive),1000);
      const deadline=setTimeout(()=>fail(Error('Timed out loading the local station')),60000);
      const program=await Promise.race([init(chan,z=>{
        if(z.stage==='invalid')fail(Error('Archive rejected'));
        if(z.stage==='compile')clearInterval(timer);
      }),cancelled]).finally(()=>{clearInterval(timer);clearTimeout(deadline);bus.close()});
      const {w,count}=program;
      const evidence=new Float64Array(await fetch('expected').then(r=>r.arrayBuffer()));
      if(evidence.length!==90*count)throw Error('Missing private reference');
      let targetMax=0,qMax=0,vMax=0,contactsDiffer=0,matched=0;
      const hits=Array(28).fill(0),measures=[];
      const err=(x,y)=>Math.max(...x.map((v,k)=>Math.abs(v-y[k])));
      for(let i=0;i<count;i++){
        const rows=program.next(1,1);
        if(!rows.every(event=>event.cycle===i+1)||!rows.at(-1).cycleEnd)throw Error('Cycle mismatch');
        for(const row of rows){
          hits[row.pos]++;
          if(row.pos>7)measures.push([row.cycle,row.pos,row.raw]);
        }
        const target=rows.find(e=>e.pos===6).raw[0];
        const off=i*90,expected=evidence.subarray(off,off+90);
        targetMax=Math.max(targetMax,err(target,expected.subarray(0,20)));
        qMax=Math.max(qMax,err(w.d.qpos,expected.subarray(20,55)));
        vMax=Math.max(vMax,err(w.d.qvel,expected.subarray(55,89)));
        if(w.d.ncon!==expected[89])contactsDiffer++;
        if(err(target,expected.subarray(0,20))<1e-12)matched++;
      }
      const score=measures.at(-1);
      if(score[1]!==27||!score[2].every(Boolean)||hits.slice(1).some(x=>!x)||
         matched!==count||!(qMax<1e-10&&vMax<1e-8)||contactsDiffer)throw Error(JSON.stringify({hits,targetMax,qMax,vMax,contactsDiffer,score}));
      program.start();
      if(program.next(1,1).at(-1).cycle!==1)throw Error('Replay did not reset');
      return {
        engine:w.m.nq===35?'MuJoCo 4.2.0 / iw006':'unknown',dofs:w.m.nv,bodies:w.m.nbody,
        geoms:w.m.ngeom,meshes:w.m.nmesh,checkpoints:count,controls:20*count,framesWithin1eMinus12:matched,
        maxAbs:{ctrl:targetMax,qpos:qMax,qvel:vMax},contactsDiffer,
        probeCounts:hits.slice(1),taskReadings:measures
      };
    });
    const spec=JSON.parse(fs.readFileSync(path.join(__dirname,'../../docs/lab/cruzr-assembly/assets.json')));
    const report={repo:spec.repo,commit:spec.revision,layout:'flat60_desk_dropoff_demo.json / 0',
      browser:browser.version(),method:'One original servo update and one mj_step from each independent pre-step state. Compare against native Drive.apply and mj_step. No continuous browser rollout.',
      inputs:spec.inputs[1],states:spec.states[1],...summary};
    console.log(JSON.stringify(report,null,2));
  }finally{await browser.close()}
})();
