// Independent position pass from the transmitted 22 angles + 7 pen coordinates.
// Compare against every Float32 transform on each inspected worker message.
import {launch} from './serve.mjs';
const file=process.argv[2];
if(!file)throw Error('node worker.mjs /path/to/365b.py');
await launch(file,async(page,origin,chrome)=>{
  const publicScores=[];
  page.context().on('request',r=>{
    if(/\/ws\/(?:picker\.js|native\.json|comparison\.js)\b/.test(r.url()))publicScores.push(r.url());
  });
  await page.goto(origin+'/empty');
  const report=await page.evaluate(async()=>{
    const {world,solver}=await import('./lab/vendor/mj315/index.js?v=contacts');
    const {sceneBytes,penAxis}=await import('./lab/pen/index.js');
    const signal=new AbortController().signal;
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const independently=world(await solver(signal),await sceneBytes(signal,false));
    const {model,renderState:draw}=independently;
    async function run(grip,seed,restart){
      const worker=new Worker('./lab/worker.js',{type:'module'});
      const send=m=>new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Worker timeout on '+m.action)),80000);
        worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
        worker.onmessage=({data:r})=>{clearTimeout(timer);r.error?reject(Error(r.error)):resolve(r)};
        worker.postMessage(m);
      });
      let frames=0,execution=0,maxCenterDelta=0,maxRotationDelta=0,maxAxisError=0,firstEye,release,source;
      const pathSamples={},calls=new Set();
      async function frame(action,extra={}){
        const r=await send({action,id:'pen',zh:false,seed,options:{grip},...extra});
        const v=r.whole,key=v.key;
        if(action==='start'){
          check(r.camera.falling===48&&r.shapes.some(g=>g.i===48),'Missing pen');
          release=v.pen;source=r.raw.split('\n');
          check(new TextEncoder().encode(r.raw).length===(grip==='whole'?30019:365),'Incorrect source');
        }
        check(v.seed===seed,'Seed changed');
        check(v.actual.length===22&&v.pen.length===7,'Wrong position dimensions');
        check(r.pos.length===3*model.ngeom&&r.rot.length===9*model.ngeom,'Missing geometry');
        draw.qpos.set(v.actual);draw.qpos.set(v.pen,22);draw.time=.005*v.substep;
        independently.mj_fwdPosition(model,draw);
        for(let i=0;i<r.pos.length;i++){
          const x=draw.geom_xpos[i];
          check(r.pos[i]===Math.fround(x),'Position '+i+' mismatch on '+key);
          maxCenterDelta=Math.max(maxCenterDelta,Math.abs(r.pos[i]-x));
        }
        for(let i=0;i<r.rot.length;i++){
          const x=draw.geom_xmat[i];
          check(r.rot[i]===Math.fround(x),'Orientation '+i+' mismatch on '+key);
          maxRotationDelta=Math.max(maxRotationDelta,Math.abs(r.rot[i]-x));
        }
        check(v.pen.slice(0,3).every((x,j)=>r.pos[144+j]===Math.fround(x)),'Center mismatch');
        // The renderer colors local cylinder -z ivory. It must be the endpoint
        // drawn in ivory in the five independent overhead views.
        const axis=penAxis(draw.qpos);
        const error=Math.hypot(...axis.map((x,j)=>x+draw.geom_xmat[48*9+3*j+2]));
        maxAxisError=Math.max(maxAxisError,error);
        check(error<1e-5,'Direction mismatch '+error);
        check(r.time===(.005*v.substep).toFixed(3)+' s','Wrong time');
        if(!v.substep)check(v.pen.every((x,j)=>x===release[j]),'Opening shifted before solver');
        if(key==='ready'){
          check(!v.readings&&!r.observation&&!v.substep&&!v.ready&&!v.score&&!v.diag&&!v.adjust,'Stale reset');
          frames++;return r;
        }
        const op=r.trace.ops.at(-1);
        check(op.line===r.line&&op.value===r.values[r.line],'Trace mismatch on '+key);
        if(v.line)check(source[v.line-1]&&op.value.startsWith('L'+v.line+' · '),'Source line mismatch on '+key);
        if(v.mode==='planning'&&v.line)check(op.owner==='tick › '+(grip==='whole'?'plan':'play'),'Missing Python owner');
        if(!firstEye)firstEye=JSON.stringify(r.observation);
        check(v.readings===1&&firstEye===JSON.stringify(r.observation),'Extra sensor reading');
        for(const c of op.calls||[])calls.add(c.path);
        if(key==='advance')check(op.calls.some(x=>x.path==='tick › advance › mj_step'&&x.n===1),'Solver absent');
        if(key==='write')check(v.row.length===22&&v.pose.line&&op.value.includes(v.pose.short),'Pose mismatch');
        if(key==='measure')check(v.measured===v.substep,'Metric advanced at wrong time');
        if(key==='1'){
          const count=path=>(op.calls||[]).reduce((n,r)=>n+(r.path===path?r.n:0),0);
          check(count('tick › play › int')===48&&count('tick › play › ord')===1056,'Reference calls');
        }
        if(key==='367')check(op.calls.some(x=>x.path==='tick › plan › np.arctan2'),'Heading path');
        if(key==='433')check(op.calls.some(x=>x.path==='tick › plan › expand › np.repeat'),'Expansion path');
        if(['367','433','write','advance','measure','gate','judge'].includes(key))pathSamples[key]=op;
        frames++;if(v.substep>0)execution++;
        return r;
      }
      try{
        let r=await frame('start');
        if(restart){
          for(let i=0;i<15;i++)await frame('step');
          await frame('reset');
        }
        while(!r.whole.ready&&frames<250)r=await frame('step');
        check(r.whole.ready&&r.whole.substep===0,'No pending output');
        for(let i=0;i<740;i++)r=await frame('step');
        check(r.whole.substep===296&&r.whole.applied===73,'Step clock');
        for(let i=0;i<12;i++)r=await frame('advance',{mode:'1',seconds:.04});
        check(r.whole.substep>370,'No live advance');
        r=await frame('checkpoint');
        check(r.whole.substep===11000&&r.whole.measured===11000&&r.time==='55.000 s','Wrong jump');
        r=await frame('finish');
        check(r.done&&r.whole.substep===12000&&r.time==='60.000 s','Wrong final time');
        const v=r.whole;
        if(v.score.passed)check(v.diag&&typeof v.diag.passed==='boolean','No geometric test');
        else check(!v.diag,'Incorrect conditional audit');
        await frame('reset');
        return {seed,grip,frames,execution,geoms:model.ngeom,positionMaxFloat32Delta:maxCenterDelta,
          rotationMaxFloat32Delta:maxRotationDelta,maxAxisError,score:v.score,additional:v.diag?.passed,adjust:v.adjust,
          group:v.group,phase:v.phase,pathSamples,calls:[...calls]};
      }finally{worker.terminate()}
    }
    const checks=[];
    try{
      for(const [grip,seed,restart] of [['whole',11937687497,true],['whole-base',11937687497,false],
          ['whole',11937686791,false],['whole',11937686877,false]]){
        checks.push(await run(grip,seed,restart));
      }
      return checks;
    }finally{model.delete()}
  });
  if(publicScores.length)throw Error('The isolated worker requested score metadata');
  console.log(JSON.stringify({chrome,report,publicScores,frames:report.reduce((n,x)=>n+x.frames,0)},null,2));
});
