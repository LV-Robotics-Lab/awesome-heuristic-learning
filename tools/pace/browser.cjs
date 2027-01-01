#!/usr/bin/env node
// Sequential comparison: feed native observations and patches into WASM, then let Chrome own the physics.
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const here=path.resolve(__dirname,'../../docs/lab/pace');
const lab=path.resolve(process.env.PACE_LAB||path.join(here,'..'));
const [source,probes]=process.argv.slice(2).map(x=>path.resolve(x));
if(!source||!probes)throw Error('Expected source and native output directories');
const pins=JSON.parse(fs.readFileSync(path.join(here,'pins.json')));
const trials=JSON.parse(fs.readFileSync(path.join(probes,'trials.json')));
const tests=new Set(trials.map(t=>t.id));
const local=new Map([
  ...['upstream.js','vendor/mj316/init.js','vendor/mj316/mujoco.bin'].map(f=>['/lab/'+f,path.join(lab,f)]),
  ...['physics.js','load.js','tape.js','compile.js','pins.json','streams.json'].map(f=>['/lab/pace/'+f,path.join(here,f)]),
  ...Array.from(tests,id=>['/test/'+id,path.join(probes,id+'.f64')])
]);
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html>');return}
  const file=local.get(req.url);
  if(!file||!fs.existsSync(file)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
async function run() {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const b=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true,args:['--disable-extensions','--disable-gpu']});
  try {
    const context=await b.newContext();
    await context.route('https://**/*',r=>{
      const url=new URL(r.request().url()),p=url.pathname;
      const f=p.includes('/watch-your-step/')?'assets/'+path.basename(p):
        p.endsWith('/engine.zip')?'engine.zip':p.endsWith('/browsercc-0.1.1.tgz')?'bcc.tgz':
        p.includes('sri299792458/perceptive-humanoid-locomotion')?p.split(pins.rev+'/')[1]:null;
      if(!Object.hasOwn(pins.files,f))return r.abort();
      return r.fulfill({path:path.join(source,f),headers:{'Access-Control-Allow-Origin':'*'}});
    });
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const tool=await page.evaluate(async noise=>{
      const physics=await import('/lab/pace/physics.js');
      const env=await physics.prepare();
      const {tape}=await import('/lab/pace/tape.js');
      const {verified}=await import('/lab/upstream.js');
      for(const seed of physics.seeds){
        const f=tape(env.streams,{seed,mode:'stress'});
        const arrays={start:f.start,drift:f.drift,sensors:new Float64Array(1236*67),
          scan:new Float64Array(1236*693),pushes:new Float64Array(7*6)};
        for(let i=0;i<1236;i++){arrays.sensors.set(f.sensor(),i*67);arrays.scan.set(f.scan(),i*693)}
        for(let i=0;i<7;i++)arrays.pushes.set(f.push(),i*6);
        for(const [k,a] of Object.entries(arrays))await verified(a.buffer,noise[seed][k]);
      }
      window.check=async function({input,output,id,sha256}) {
        const {verified}=await import('/lab/upstream.js');
        const bytes=await verified(await (await fetch('/test/'+id)).arrayBuffer(),sha256);
        const rows=new Float64Array(bytes);
        if(rows.length!==648*output.updates)throw Error('Invalid probe length '+id);
        const ctl=await env.walk(input.controller);
        const diag=new Float64Array(64),large=new Uint32Array(64);
        function compare(which,groups){
          let largest=0;
          for(const [key,data,offset] of groups) {
            let err=0;
            for(let i=0;i<data.length;i++)err=Math.max(err,Math.abs(data[i]-rows[base+offset+i]));
            if(!Number.isFinite(err))throw Error('Invalid '+key+' '+id+' '+base);
            which.max[key]=Math.max(err,which.max[key]||0);
            if(err>1e-6)which.over[key]=(which.over[key]||0)+1;
            largest=Math.max(largest,err);
          }
          if(largest>1e-6){
            if(which.first===null)which.first=base/648;
            which.total++;
          }
        }
        const stat=()=>({max:{},over:{},first:null,total:0});
        const same=stat(),closed=stat(),drift={firstPose:null,firstCtrl:null,cm:null,dm:null,peak:0,peakAt:null};
        function checkDrift() {
          let pose=0,ctrl=0;
          for(let i=0;i<36;i++)pose=Math.max(pose,Math.abs(f.qpos[i]-rows[base+i]));
          for(let i=0;i<29;i++)ctrl=Math.max(ctrl,Math.abs(f.ctrl[i]-rows[base+71+i]));
          const dist=Math.hypot(...f.qpos.slice(0,3).map((v,j)=>v-rows[base+j]));
          if(pose>1e-6&&drift.firstPose===null)drift.firstPose=f.n;
          if(ctrl>1e-6&&drift.firstCtrl===null)drift.firstCtrl=f.n;
          if(dist>.01&&drift.cm===null)drift.cm=f.n;
          if(dist>.10&&drift.dm===null)drift.dm=f.n;
          if(dist>drift.peak){drift.peak=dist;drift.peakAt=f.n}
        }
        let base=0;
        // Debug slot 56 has conditional writes. Track whether the larger discrepant
        // value is exactly unchanged from the previous update on that engine.
        const retention={over:0,native:0,browser:0,neither:0,first:null,peak:0};
        let priorNative=0,priorBrowser=0;
        ctl.reset();
        for(;base<rows.length;base+=648){
          const centres=ctl.look(rows.subarray(base+100,base+170));
          const order=ctl.act(rows.subarray(base+174,base+468)),log=ctl.log();
          for(let i=0;i<64;i++){
            const delta=Math.abs(log[i]-rows[base+584+i]);
            diag[i]=Math.max(diag[i],delta);if(delta>1e-6)large[i]++;
          }
          const x=rows[base+584+56],y=log[56],gap=Math.abs(x-y);
          if(gap>1e-6){
            retention.over++;
            const stale=Math.abs(x)>Math.abs(y)?x===priorNative?'native':'neither':y===priorBrowser?'browser':'neither';
            retention[stale]++;
            if(!retention.first)retention.first={step:base/648,priorNative,priorBrowser,native:x,browser:y};
            retention.peak=Math.max(retention.peak,Math.min(Math.abs(x),Math.abs(y)));
          }
          priorNative=x;priorBrowser=y;
          compare(same,[['centres',centres,170],['target',order.subarray(0,29),468],
            ['kp',order.subarray(29,58),497],['kd',order.subarray(58,87),526],
            ['ff',order.subarray(87),555],['log',log,584]]);
        }
        same.retention=retention;same.diag=Array.from(diag);same.large=Array.from(large);
        // New reset, fresh exogenous tape. This pass uses no native observations, patches, actions or state.
        const scenario=await physics.trial(env,input);
        let f,frames=0,calls=0,ticks=0,rays=0,push=0;
        while((f=scenario.step())) {
          frames++;
          const lines=f.events.map(x=>x[0]);
          if(lines.filter(x=>x===142).length!==f.ticks||lines.filter(x=>x===141).length!==f.ticks||
             lines.includes(140)!==!!f.push||lines.includes(128)!==!!f.n||!lines.includes(132))
            throw Error('Missing trace event '+id+' '+frames);
          ticks+=f.ticks;
          calls+=f.act.length+f.look.length;rays+=f.count;
          if(f.push)push++;
          if(f.poses.length!==217*(f.ticks+1)||f.motor.length!==87*f.ticks||!f.points.every(Number.isFinite))
            throw Error('Trace capture failed '+id);
          base=f.n*648;
          if(base>=rows.length)continue;
          checkDrift();
          compare(closed,[['qpos',f.qpos,0],['qvel',f.qvel,36],['ctrl',f.ctrl,71],['obs',f.obs,100],
            ['centres',f.centres,170],['patches',f.packed,174],['order',f.order,468],['log',f.log,584]]);
        }
        if(frames*10-1!==ticks||!calls||!rays)throw Error('Invalid step schedule '+id);
        return {id,input,output,sha256,same,closed,drift,chrome:scenario.result(),calls,ticks,rays,push};
      };
      return {version:env.mj.mj_version(),binary17:physics.built17,binary24:env.lib.pins.files['pace24.wasm']};
    },JSON.parse(fs.readFileSync(path.join(probes,'noise.json'))));
    fs.writeFileSync(path.join(probes,'browser.json'),JSON.stringify({...tool,chrome:b.version()},null,2)+'\n');
    const started=Date.now();
    for(const test of trials){
      const file=path.join(probes,test.id+'.browser.json');
      if(process.env.PACE_RESUME&&fs.existsSync(file))continue;
      const record=await page.evaluate(t=>window.check(t),test);
      if(process.env.PACE_COMPARE){
        const previous=JSON.parse(fs.readFileSync(file));
        for(const k of ['chrome','closed','calls','rays','ticks','push'])
          if(JSON.stringify(previous[k])!==JSON.stringify(record[k]))throw Error('Retest mismatch '+test.id+' '+k);
        if(previous.same.retention&&JSON.stringify(previous.same.retention)!==JSON.stringify(record.same.retention))throw Error('Debug mismatch '+test.id);
        if(previous.drift&&JSON.stringify(previous.drift)!==JSON.stringify(record.drift))throw Error('Drift mismatch '+test.id);
        if(JSON.stringify(previous.same.max)!==JSON.stringify(record.same.max))throw Error('Retest mismatch '+test.id);
      }
      fs.writeFileSync(file,JSON.stringify(record)+'\n');
      console.log(test.id,test.input.controller,test.input.lane,test.input.mode,
        'same',record.same.total,'closed',record.closed.total,record.chrome.result,
        test.output.result===record.chrome.result?'match':'different',Math.round((Date.now()-started)/1000));
    }
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
