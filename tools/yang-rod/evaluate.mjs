// This function runs as written in Node and again via Playwright in Chrome.
// The numeric oracle is test input only. It is never loaded by the gallery.
export async function evaluate({base,metrics,oracleURL}){
  const get=async url=>{
    if(url.startsWith('file:')){
      const {readFile}=await import('node:fs/promises');
      return new Uint8Array(await readFile(new URL(url)));
    }
    const r=await fetch(url);
    if(!r.ok)throw Error('Measurement read '+r.status);
    return new Uint8Array(await r.arrayBuffer());
  };
  const {reference,decode,names,methods}=await import(base+'data.js');
  const {experiment,combine,heldOut}=await import(base+'experiment.js');
  const {fit}=await import(base+'fit.js');
  const {integrate}=await import(base+'solver.js');
  const ok=(flag,what)=>{if(!flag)throw Error(what)};
  const close=(a,b,w,tol=1e-9)=>ok(Math.abs(a-b)<tol,w+' '+a+' vs '+b);
  const source=await get(base+'aluminum.bin');
  const open=await decode(source);
  const corrupt=source.slice();corrupt[100]^=1;
  ok(await decode(corrupt).then(()=>false,()=>true),'Corrupt measurement accepted');
  ok(names.map(n=>n+'.csv').join()===metrics.train.concat(metrics.test).join(),'Source order');
  const oracle=new DataView((await get(oracleURL)).buffer);
  let offset=0;
  const rows=[],fitted=[],boundaryTests=[],examples=[];
  const branches={none:'none',proportional:'beta',constant:'constant'};
  const keys=['k','loss'];
  function identical(a,b){
    return methods.every(l=>a.states[l].prediction.every((v,i)=>v===b.states[l].prediction[i]));
  }
  function blind(run,models){
    const history=[];
    integrate(run,models,f=>history.push(f));
    const masked={...run,inside:n=>n?[NaN,NaN,NaN,NaN]:run.inside(0)};
    integrate(masked,models,f=>ok(identical(f,history[f.n]),'Interior leakage'));
    const stop=run.hz*80;
    const later={...masked,ends:n=>n>stop?[111,222]:run.ends(n)};
    const end=integrate(later,models,f=>{
      if(f.n<=stop)ok(identical(f,history[f.n]),'Future endpoint leakage');
    });
    ok(!identical(end,history.at(-1)),'Boundary not used');
  }
  for(const [hz,section] of [[5,'full_rate'],[1,'coarser_sensitivity']]){
    const runs=names.map(n=>open(n,hz)),train=runs.slice(0,6),test=runs.slice(6);
    const pinned=metrics[section];
    let caught=0;
    try{fit([...test,...test],'none')}catch{caught++}
    try{heldOut(train.slice(0,3),reference(hz))}catch{caught++}
    ok(caught===2,'Split validation');
    const linear={count:300*hz,dt:1/hz,ends:()=>[30,5],inside:()=>[25,20,15,10]};
    const steady={none:{k:.75,loss:0,law:'none'}};
    integrate(linear,steady,f=>{
      f.states.none.prediction.forEach((x,i)=>close(x,linear.inside()[i],'Stationary profile',2e-11));
    });
    for(const changed of [false,true]){
      const models=reference(hz);
      for(const law of methods){
        const p=pinned[law].parameters;
        for(const [j,key]of keys.entries())ok(models[law][key]===(p[j]??0),'Changed frozen coefficient');
        if(changed){models[law].k*=.5;models[law].loss*=1.5}
      }
      const pooled=heldOut(test,models);
      ok(pooled.total===3*300*hz*4,'Holdout count');
      const quick=runs.map(run=>{
        blind(run,models);
        const all=[];integrate(run,models,f=>all.push(f));
        return all;
      });
      boundaryTests.push({hz,changed,runs:quick.length});
      for(const [j,law]of methods.entries()){
        const params=models[law];
        const named=pooled.rows[j];
        if(!changed)close(named.pooled,pinned[law].rmse_test,'Frozen RMSE');
        for(const [id,run]of runs.entries()){
          const testSim=experiment(run,models,law),expected=quick[id];
          ok(testSim.view().frame.truth.every((x,i)=>x===run.inside(0)[i]),'Initial sensors');
          let worst=-1,sample=-1,probe=-1,sum=0,tc3=0,reading=0,nLast=0;
          for(let n=1;n<=run.count;n++){
            testSim.next();
            const {frame,trace}=testSim.view();
            const state=frame.states[law];
            ok(trace.complete&&trace.seq===n&&frame.n===n,'Incomplete step');
            ok(identical(frame,expected[n]),'Observed and quiet paths differ');
            const ops=trace.ops;
            ok(ops.length===31&&ops[4].tag===branches[law]&&ops.at(-1).tag==='record','Branch coverage');
            if(n===1){
              const tags=ops.map(e=>e.tag);
              ok(tags.indexOf('truth')>tags.lastIndexOf('control'),'Score read before controls');
              ok(tags.filter(t=>t==='drive').length===2,'Endpoint calls');
              ok(ops.filter(op=>op.calls?.some(c=>c.path.endsWith(' › transform'))).length===3,'Transforms');
            }
            for(const [i,prediction] of state.prediction.entries()){
              const cooling=law==='proportional'?params.loss*prediction:law==='constant'?params.loss:0;
              ok(state.cooling[i]===cooling,'Probe loss diagnostic');
              const goal=oracle.getFloat64(offset,true);offset+=8;
              const err=Math.abs(goal-prediction);
              if(err>worst){worst=err;sample=n;probe=i+2}
              const residual=goal-frame.truth[i];sum+=residual*residual;
            }
            if(n>=240*hz){
              tc3+=state.prediction[1];reading+=frame.truth[1];nLast++;
            }
          }
          ok(worst<1e-9,'Native discrepancy in '+[hz,changed,run.name,law,worst]);
          const final=testSim.view().frame.states[law];
          const native=Math.sqrt(sum/(run.count*4));
          close(final.rmse,native,'Program RMSE');
          if(!run.train)close(named.perRun[id-6],native,'Batch score');
          rows.push({hz,changed,law,split:run.train?'fit':'test',trial:run.name,k:params.k,loss:params.loss,
            points:run.count*4,native,solver:final.rmse,worst,sample,probe});
          if(!changed&&!run.train){
            close(tc3/nLast,pinned[law].TC3_last_min[id-6],'Final-minute mean');
            close(reading/nLast,pinned.measured_TC3_last_min[id-6],'Measured mean');
            examples.push({hz,trial:run.name,law,tc3:tc3/nLast,measured:reading/nLast,nLast});
          }
          // Selecting a previous call reruns the step and conceals later observations.
          const ops=testSim.view().trace.ops;
          const index=tag=>ops.findIndex(e=>e.tag===tag);
          testSim.revisit(index('prediction'));
          let draft=testSim.view().frame;
          ok(!draft.truth&&!draft.states[law].errors&&draft.states[law].prediction.length===4,'Premature result');
          while(testSim.line()!=='truth')ok(testSim.pending,'Missing scoring read');
          draft=testSim.view().frame;
          ok(draft.truth.length===4&&!draft.states[law].errors,'Premature score');
          testSim.next();
          ok(testSim.done&&testSim.view().frame.states[law].rmse===final.rmse,'Trace re-entry');
        }
      }
    }
    for(const wide of [false,true]){
      const estimates={};
      for(const law of methods){
        const out=fit(train,law,undefined,wide);
        ok(out.history.length===45,'Fit search');
        estimates[law]=out;
      }
      const evalFit=combine(train,estimates);
      const results=heldOut(test,estimates);
      for(const [i,law]of methods.entries()){
        const {k,loss,evaluations,atLimit,rmse}=estimates[law];
        const training=evalFit.rows[i].pooled,held=results.rows[i].pooled;
        close(training,rmse,'Search objective',2e-9);
        if(law!=='constant'||(hz===5&&!wide))close(held,pinned[law].rmse_test,'Refitted test',1e-5);
        fitted.push({hz,search:wide?'wide':'local',law,k,loss,evaluations,atLimit,training,held});
      }
    }
  }
  const fixed=rows.filter(r=>!r.changed).reduce((s,r)=>s+r.points,0);
  const custom=rows.filter(r=>r.changed).reduce((s,r)=>s+r.points,0);
  ok(fixed===194400&&custom===194400,'Coverage');
  ok(offset===oracle.byteLength,'Unused oracle bytes');
  const [a,b]=fitted.filter(r=>r.hz===5&&r.law==='constant');
  ok(b.atLimit&&a.training>b.training&&a.held<b.held,'Check constant loss sensitivity');
  return {fixed,custom,rows,examples,fitted,boundaryTests};
}
