// Keep the C2 clip and all per-frame arrays in memory or private local files.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [dir,base='http://127.0.0.1:8000/',local]=process.argv.slice(2);
async function verify(){
  const browser=await chromium.launch({channel:'chrome',args:['--renderer-process-limit=1','--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?
      route.continue():route.abort());
    await page.goto(new URL('lab/ding-g1/LICENSE.txt',base).href);
    await page.evaluate(async()=>{
      const {init}=await import('./runtime.js');
      window.app=await init();
      document.body.append(Object.assign(document.createElement('input'),{type:'file',multiple:true}));
    });
    if(local){
      await page.setInputFiles('input',local);
      await page.evaluate(async()=>{
        window.clipData=await (await import('./clip.js')).localClip(document.querySelector('input').files[0]);
      });
    }
    const manifest={browser:browser.version(),packages:await page.evaluate(()=>JSON.parse(app.py.runPython(
      'import scipy\njson.dumps(dict(numpy=np.__version__,scipy=scipy.__version__,python=sys.version.split()[0]))'))),runs:[]};
    for(const clip of local?['demo','c2']:['demo']){
      const all=['nominal','lat_10ms','mu_0.6',clip==='demo'?'imu_enc_noise':'push_and_noise'];
      for(const caseId of all){
        const trial=path.join(dir,clip+'-'+caseId);
        const native=JSON.parse(fs.readFileSync(trial+'.json','utf8'));
        await page.setInputFiles('input',[trial+'.ref',trial+'.bin']);
        const info=await page.evaluate(async({clip,caseId})=>{
          const input=document.querySelector('input');
          const [plan,rows]=await Promise.all([...input.files].map(async f=>new Float64Array(await f.arrayBuffer())));
          const o=await app.setup({clip,caseId,bytes:clip==='c2'?window.clipData:null});
          const first=app.next(1)[0];
          if(!first||first.pos!==1||first.plan.frames!==o.frames)throw Error('Planning did not finish');
          const obj=app.py.runPython('control.ref'),buf=obj.getBuffer('f64');
          const actual=buf.data.slice();buf.release();obj.destroy();
          if(plan.length!==actual.length||plan.length!==134*o.frames)throw Error('Missing plan rows');
          let delta=0;
          for(let j=0;j<actual.length;j++)delta=Math.max(delta,Math.abs(actual[j]-plan[j]));
          const max={},sums={},start={},expected=rows.length/213;
          let joint,goal,frame,act,stat,last,i=0,n=0,sub=0,queued=0,activated=0,push=0;
          let mean=0,tilt=0,root=0,qerr=0;
          const diff=(key,a,b)=>{
            const d=Math.abs(a-b);
            if(!Number.isFinite(d))throw Error('Bad comparison');
            max[key]=Math.max(max[key]||0,d);
            sums[key]=(sums[key]||0)+d;
            if(!i)start[key]=Math.max(start[key]||0,d);
          };
          do{
            for(const event of app.next(3200,80)){
              n++;
              const {pos,rawData:r,owner,calls}=event;
              if(event.cycle!==i+1)throw Error('Skipped trial step');
              if(pos===2){sub=0;joint=r[2]}
              if(pos===16)goal=r[0];
              if(pos===17)queued++;
              if(pos===18)push++;
              if(pos===19)activated++;
              if(pos===21){
                if(r[0]!==4*i+ ++sub||!calls.some(x=>x.path==='_episode › G2DanceEnv.step › mj.mj_step'))throw Error('Missing integration');
                frame=event.q;
              }
              if(pos===23){act=r[9];stat=[r[2],r[4],r[3]]}
              if(pos!==24)continue;
              if(sub!==4||joint!==Math.floor(i/5)||owner!=='_episode')throw Error('Unexpected cycle');
              if(i<expected){
                let k=213*i;
                for(let j=0;j<145;j++)diff(['qDes','dqDes','kp','kd','tauFF'][Math.floor(j/29)],goal[j],rows[k++]);
                for(let j=0;j<36;j++)diff(j<3?'root':j<7?'quat':'joints',frame[j],rows[k++]);
                for(const v of act)diff('torques',v,rows[k++]);
                for(let j=0;j<3;j++)diff(['mpjpe','mae','tilt'][j],stat[j],rows[k++]);
              }
              i++;mean+=r[2];tilt=Math.max(tilt,r[3]);qerr+=r[4];root+=r[6]*r[6];
              if(event.last)last=r;
            }
          }while(!last&&i<o.frames*5);
          const meanError={};
          for(const [key,n] of Object.entries({qDes:29,dqDes:29,kp:29,kd:29,tauFF:29,root:3,quat:4,joints:29,torques:29,mpjpe:1,mae:1,tilt:1})){
            meanError[key]=sums[key]/n/Math.min(i,expected);
          }
          return {clip,caseId,frames:o.frames,ticks:i,substeps:app.w.log.mj_step,events:n,queued,activated,push,
            reason:last[5],seconds:last[0],mpjpe_mm:mean/i,q_mae_rad:qerr/i,max_tilt_err_deg:tilt,root_xy_rmse_m:Math.sqrt(root/i),
            comparison:{pairedTicks:Math.min(i,expected),maxPlanError:delta,maxFirst:start,max,mean:meanError}};
        },{clip,caseId});
        assert.equal(info.substeps,info.ticks*4);
        assert.equal(info.queued,info.ticks);
        assert.equal(info.activated,info.ticks-(caseId==='lat_10ms'?2:0));
        assert.ok(info.events>21*info.ticks);
        assert.ok(info.comparison.maxPlanError<1e-7,info.comparison.maxPlanError);
        assert.equal(info.reason,native.reason);
        assert.equal(info.ticks,native.ticks);
        assert.equal(info.comparison.pairedTicks,native.ticks);
        assert.ok(Math.abs(info.mpjpe_mm-native.tracking.mpjpe_mm)<1e-7);
        for(const [name,value] of Object.entries(info.comparison.max))
          assert.ok(Number.isFinite(value)&&value<1e-7,name+' error '+value);
        assert.ok(info.comparison.maxFirst.qDes<1e-6);
        assert.equal(info.frames,native.frames);
        info.native=native;
        manifest.runs.push(info);
        console.error(clip,caseId,info.ticks,native.ticks,info.reason,
          info.mpjpe_mm.toFixed(6),native.tracking.mpjpe_mm.toFixed(6),info.comparison.maxPlanError.toExponential(1),
          info.comparison.max.joints.toExponential(1));
      }
    }
    console.log(JSON.stringify(manifest,null,2));
  }finally{await browser.close()}
}
verify().catch(e=>{console.error(e.stack||e);process.exitCode=1});
