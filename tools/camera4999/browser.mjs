// Run stepped and byte-compiled Python independently on the same Chrome GPU.
// The verifier has no native trajectories, stored actions or expected labels.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder,...examples]=process.argv.slice(2);
assert(base&&folder&&examples.length,'Pass docs URL, results directory and task/seed pairs');
const dir=resolve(folder);
mkdirSync(dir,{recursive:true});
const observer=readFileSync(new URL('./observe.py',import.meta.url),'utf8');
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle='+(process.env.CAMERA_ANGLE||'swiftshader'),'--num-raster-threads=1',
        '--renderer-process-limit=1','--disable-gpu-shader-disk-cache']});
try{
  for(const name of examples){
    const [task,id]=name.split('/'),layout=Number(id);
    const page=await browser.newPage({serviceWorkers:'block'});
    page.on('pageerror',console.error);
    const url=new URL('camera-only-test.html',base).href;
    await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto(url);
    // Keep at most 32 frames in memory for the optional native policy
    // comparison. No screenshots are used or written to the website.
    const frames=[];
    if(process.env.CAMERA_SOURCE)await page.exposeFunction('saveImage',data=>{frames.push(Buffer.from(data,'base64'))});
    const meta=await page.evaluate(async ({observer,task,layout})=>{
      const [{default:init},{verified},{Runner},{prepare},{simulation},{default:plan}]=await Promise.all([
        import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/runner.js'),
        import('./lab/camera4999/source.js'),import('./lab/camera4999/index.js'),import('./lab/camera4999/manifest.js')
      ]);
      const r=await fetch('./lab/vendor/mj42/mujoco.bin');
      const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
      const mj=await init({wasmBinary}),app=await prepare(mj,task,new AbortController().signal);
      const {driver:{py},data:d}=app;
      function require(ok,msg){if(!ok)throw Error(msg)}
      require(new TextEncoder().encode(app.raw).length===4999,'Source length');
      const bytes=py.FS.readFile('/policy.py');
      await verified(bytes,'ad331ad9cdfd486eebac4d1750e728b4f4e95a01882d512e2c15c23aea4d9f68');
      py.FS.writeFile('/observe.py',observer);
      py.runPython('from observe import Observer');
      function begin(){
        py.runPython('probe=Observer(e)');
      }
      const capture=()=>JSON.parse(py.runPython('json.dumps(probe.report(),allow_nan=False)'));
      window.stepped=async()=>{
        const start=performance.now();
        const sim=simulation(app,{task,layout},en=>en);
        const runner=new Runner(sim);
        const init=sim.detail().camera4999;
        require(!init.result&&!init.shot&&init.width===null&&init.tick===0&&init.selected===null,'Early result or observation');
        const q=d.qpos.slice(),ctrl=d.ctrl.slice(),lines=sim.raw.split('\n');
        let t0=d.time,token=null,calls={},ops={},operations=0,stop=null,frame=0,firstMasks=null;
        function same(a,b,what){
          for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error(what+' changed outside its operation');
        }
        begin();
        while(!runner.done){
          if(!runner.next())continue;
          const a=sim.detail().camera4999;
          const operation=runner.ops.at(-1),names=operation.calls?.map(c=>c.path)??[];
          const {op,at}=a;
          require(operations++<200000,'Did not terminate');
          ops[op]=(ops[op]||0)+1;
          if(op==='control'){
            ctrl.set(d.ctrl);
            require(names.some(c=>c.endsWith(' › Controller.write_controls')),'Missing servo event');
            require(names.some(c=>c.includes('Controller.solve › np.linalg.solve')),'Missing solver event');
          }else same(ctrl,d.ctrl,'Control');
          if(op==='physics'){
            require(names.some(c=>c.endsWith(' › mj_step')),'Missing physics event');
            require(Math.abs(d.time-t0-.02)<1e-9,'Timing');
            t0=d.time;q.set(d.qpos);
          }else{
            same(q,d.qpos,'Pose');
            require(t0===d.time,'Clock changed on '+op);
          }
          if(op==='see'){
            require(names.some(c=>c.includes('play › I › Handle.see › Stage.render')),'Missing camera call '+JSON.stringify(names));
            require(a.shot&&a.shot.rgb.length===640*480*3&&a.shot.serial===++frame,'RGB exposure');
            if(window.saveImage&&frame<=32)await window.saveImage(a.shot.rgb.toBase64());
            require(Math.abs(a.shot.at+.6-d.time)<1e-8,'Exposure time');
          }else require(!a.shot,'Extra exposure');
          if(op==='masks'&&frame===1)firstMasks=a.masks;
          if(op==='solve')require(names.some(c=>c.endsWith(' › np.linalg.solve')),'Missing homography solve');
          if(op==='judge'&&a.pushTick===a.tick){
            require(names.some(c=>c.endsWith('LetterPushes.step › World.kick')),'Missing flick event');
            require(sim.lines[operation.line].startsWith('world.kick('),'Wrong flick line');
          }
          if(op==='width'){
            require(names.some(c=>c.endsWith(' › Handle.width › Controller.measured_width')),'Missing jaw read');
            const arm=a.width[0],ix=app.driver.info.index.joint[arm+'_joint7'];
            const i=app.model.jnt_qposadr[ix];
            require(a.width[1]===d.qpos[i]-d.qpos[i+1],'Gap differs from measured joints');
          }
          if(!stop&&sim.checkpoint())stop={op,at,time:sim.time(),tick:a.tick};
          if(at){
            const row=lines[at.line-1];
            require(row&&a.path.includes(at.line),'Missing suspension position');
            if(at.span){
              token=row.slice(...at.span);
              require(token.trim().length>0&&at.span[1]<=row.length,'Invalid code span '+JSON.stringify(at));
            }
          }
          require(!!a.result===(op==='result'),'Early or missing verdict');
          for(const {path,n} of operation.calls??[])calls[path]=(calls[path]||0)+n;
        }
        const result=sim.result(),record=capture();
        require(result&&result.task===task&&result.seed===layout,'Result identity');
        require(firstMasks&&firstMasks.every((n,i)=>n===record.first.mask[i]),'Misreported first mask');
        require(ops.see===ops.masks&&frame===record.counts.rgb,'Missing camera mask');
        require(ops.control===ops.physics&&ops.physics===ops.judge&&ops.control===record.counts.control,'Missing tick');
        require(ops.goal===record.counts.goal&&ops.run===record.counts.run,'Missing command');
        require((ops.width||0)===record.counts.width,'Missing gap');
        if(result.success)require(stop,'Missing checkpoint');
        return {result,record,trace:{ops,calls,stop,operations},ms:Math.round(performance.now()-start)};
      };
      window.direct=()=>{
        const start=performance.now();
        app.driver.reset(task,layout,true);
        begin();
        const result=JSON.parse(py.runPython('json.dumps(e.run(original).as_dict(),allow_nan=False)'));
        const record=capture();
        return {result,record,ms:Math.round(performance.now()-start)};
      };
      return {commit:plan.commit,files:plan.files,python:py.runPython('sys.version.split()[0]'),
        numpy:py.runPython('np.__version__'),mujoco:mj.mj_versionString(),samples:app.sensor.samples,
        shadow:app.sensor.pixelsPerSide};
    },{observer,task,layout});
    meta.chrome=browser.version();meta.requestedANGLE=process.env.CAMERA_ANGLE||'swiftshader';
    writeFileSync(resolve(dir,'versions.json'),JSON.stringify(meta,null,2)+'\n');
    const traced=await page.evaluate(()=>window.stepped());
    const dest=resolve(dir,task+'-'+layout+'.browser.json');
    console.log(name,'stepped',traced.result.success,traced.result.seconds,traced.record.counts,traced.ms);
    writeFileSync(dest,JSON.stringify(traced)+'\n');
    const direct=await page.evaluate(()=>window.direct());
    console.log(name,'direct',direct.result.success,direct.result.seconds,direct.ms);
    assert.deepEqual(direct.result,traced.result);
    assert.deepEqual(direct.record,traced.record);
    traced.direct={identical:true,ms:direct.ms};
    writeFileSync(dest,JSON.stringify(traced)+'\n');
    await page.close();
    if(frames.length&&frames.length===traced.record.counts.rgb){
      const test=spawnSync(process.env.CAMERA_PYTHON||'python3',
        ['-B',fileURLToPath(new URL('./shared.py',import.meta.url)),process.env.CAMERA_SOURCE,dest],
        {input:Buffer.concat(frames),encoding:'utf8'});
      assert.equal(test.status,0,test.stderr||String(test.error));
      traced.shared=JSON.parse(test.stdout);
      console.log(name,'shared',JSON.stringify(traced.shared));
      writeFileSync(dest,JSON.stringify(traced)+'\n');
    }
  }
}finally{await browser.close()}
