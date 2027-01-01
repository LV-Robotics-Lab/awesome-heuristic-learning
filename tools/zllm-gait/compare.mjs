// Runs inside a blank, local Chrome page. Only this checker gets native
// traces. The live module has no URL or branch for replaying a trajectory.
export async function compare({name,options,plain=false,accelerate=true}){
  const root='./lab/zllm-gait/';
  const {openTrial}=await import(root+'engine.js');
  const {compile,cameras,setupWorld,readScene,visuals}=await import(root+'assets.js');
  const {pin}=await import(root+'pin.js');
  const {interpreter}=await import(root+'judge.js');
  const config={...options,name};
  const privateFile=async file=>{
    const r=await fetch('./private/'+file,{cache:'no-store'});
    if(!r.ok)throw Error(file+' '+r.status);
    return r;
  };
  const meta=await (await privateFile('reference.json')).json();
  const {count:n,offsets,pictures}=meta;
  const file=await (await privateFile('trace.bin')).arrayBuffer();
  const types={'<f4':Float32Array,'<f8':Float64Array,'<u4':Uint32Array,'<i4':Int32Array,
    '<u8':BigUint64Array,'|u1':Uint8Array};
  const first=(name,i=0,words=1)=>{
    const [at,d,k]=offsets[name],T=types[d];
    return new T(file,at+k*i*T.BYTES_PER_ELEMENT,k*words);
  };
  function assert(test,msg){if(!test)throw Error(msg)}
  const bits=a=>new Uint32Array(a.buffer,a.byteOffset,a.byteLength>>>2);
  const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),
    x=>x.toString(16).padStart(2,'0')).join('');
  function track(record,key,i,actual,expected){
    if(!offsets[key]&&!expected)return;
    expected??=bits(first(key,i));
    actual=bits(actual);
    assert(expected.length===actual.length,key+' length');
    const st=record[key]??={frames:0,words:0,first:null};
    let changed=false;
    for(let j=0;j<actual.length;j++)if(actual[j]!==expected[j]){
      st.first??=[i+1,j,expected[j],actual[j]];
      st.words++;changed=true;
    }
    st.frames+=+changed;
  }
  function exposed(e){
    const b=e.memory.buffer;
    const u=(key,n)=>new Uint32Array(b,e[key](),n);
    return{report:u('rx',160),input:u('observation',85),command:u('request',66),
      camera:u('held',10),can_tx:u('tx',144),navigation:u('nav',11)};
  }

  // 1. Advance the normal gallery engine with independent sensors. Compare
  // after every exchange. Nothing from the reference enters this solver.
  const run=await openTrial(config,accelerate);
  const {e,cfg,key,version}=run;
  const reset=run.inspect();
  assert(pin.policy_id===meta.policy&&meta.name===name&&meta.frames===cfg.frames,'policy or scenario');
  assert(cfg.camera===meta.camera&&cfg.fps===meta.hz&&cfg.plant===meta.plant&&cfg.phase===meta.slot*1000,'timing');
  assert(reset.q.every((x,i)=>Object.is(x,meta.q0[i])),'initial pose');
  assert(!!reset.compass===meta.compass,'magnetometer');
  const width=139+cfg.qpos-29,rows=new Float64Array(cfg.frames*width);
  const actual=exposed(e);
  const torque=new Float64Array(e.memory.buffer,e.telemetry()+22*8,22);
  actual.command_due_ns=new BigUint64Array(e.memory.buffer,e.future(),44);
  actual.applied_ns=new BigUint64Array(e.memory.buffer,e.telemetry()+1880+88*8,44);
  const checks={},controls={},warnings=[];
  let base2=0,peak=0,angle=0,tau=0,maxAngle=0,cmd=0,subDiff=0;
  let firstAngle=null,firstTorque=null,totalShots=0;
  while(!run.result){
    const i=run.i;
    run.cycle();
    const {q,row}=run;
    rows.set(row,i*width);
    if(q.length>29)rows.set(q.subarray(29),i*width+139);
    if(i>=n)continue;
    for(const [k,a] of Object.entries(actual))track(checks,k,i,a);
    track(checks,'qpos',i,q);track(checks,'torque',i,torque);
    const pos=first('qpos',i),force=first('torque',i),sent=first('command',i);
    const out=new Float32Array(actual.command.buffer,actual.command.byteOffset,66);
    const base=Math.hypot(q[0]-pos[0],q[1]-pos[1],q[2]-pos[2]);
    base2+=base*base;peak=Math.max(peak,base);
    for(let j=0;j<22;j++){
      const gap=Math.abs(q[j+7]-pos[j+7]);
      if(gap>1e-6)firstAngle??=i+1;
      angle+=gap*gap;
      maxAngle=Math.max(maxAngle,gap);
      cmd=Math.max(cmd,Math.abs(out[j]-sent[j]));
      const d=Math.abs(force[j]-torque[j]);
      if(d>1e-6)firstTorque??=i+1;
      tau=Math.max(tau,d);
    }
    const support=first('support',i);
    for(let j=0;j<8;j++)subDiff+=+((row[115+j]&7)!==support[j]);
    if(i%211===0){
      const state=run.inspect();
      const visited=state.paths.map(([,id])=>pin.functions[id-1][1]);
      for(const fact of ['hw_sensors','hw_control','hw_commands','hw_network_step','sample_contacts']){
        assert(visited.includes(fact),fact+' not observed at '+i);
      }
      const times=key=>state.paths[visited.indexOf(key)][2];
      assert(times('integrate')===8&&times('hw_control')===1,'operation counts');
    }
  }
  const {stop,camera,events,result}=run.inspect();
  const both=Math.min(n,run.i);
  const report={wasm:key,version,config:cfg,policy:pin.policy_id,native:meta.native,
    host:{count:n,metrics:meta.metrics},
    web:{count:run.i,metrics:result.metrics,calls:result.calls,stop,
      captured:camera.count,delivered:camera.seen,lost:camera.lost,events},
    drift:{common:both,bits:checks,baseRms:Math.sqrt(base2/both),baseMax:peak,
      jointRms:Math.sqrt(angle/(22*both)),jointMax:maxAngle,tauMax:tau,targetMax:cmd,
      firstAngle,firstTorque,contactMismatches:subDiff}};
  assert(!checks.command_due_ns.frames&&!checks.applied_ns.frames,'dispatch schedule');
  window.computed=new Uint8Array(rows.buffer,0,run.i*width*8);
  report.web.rowDigest=await hash(window.computed);
  if(meta.rhythm){
    await run.rhythm();
    const scored=run.result;
    assert(scored.calls.some(x=>x[0]==='walking_metrics'),'walking_metrics');
    report.rhythm={host:meta.rhythm,web:{summary:scored.rhythm,scipy:scored.scipy}};
  }
  run.dispose();

  const py=await interpreter(),rng=py.inputs(cfg);
  report.noise=await hash(rng.values);
  report.schedule=await hash(rng.times);
  report.inputNoise={count:rng.values.length, native:meta.noise, changed:0, max:0};
  if(report.noise!==meta.noise){
    const native=new Float64Array(await (await privateFile('noise.f64')).arrayBuffer());
    const st=report.inputNoise;
    assert(native.length===rng.values.length,'wrong noise array length');
    for(let i=0;i<native.length;i++){
      const d=Math.abs(native[i]-rng.values[i]);
      if(d){
        st.changed++;
        if(d>st.max){st.max=d;st.index=i;st.values=[native[i],rng.values[i]]}
      }
    }
    assert(st.changed>0&&st.max<1e-12,'sensor draws '+JSON.stringify(st));
  }
  assert(report.schedule===meta.schedule,'camera schedule differs');
  rng.release();

  // 2. New controller state. Feed exactly the native 640-byte reports and
  // the native delivered images. No advance() or mechanics in this check.
  const same=(await compile(accelerate)).e;
  const devices=[same],matches=[controls];
  if(plain){
    const r=await privateFile('plain.bin');
    const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mod=await WebAssembly.compile(bytes),imports={};
    for(const {module,name} of WebAssembly.Module.imports(mod)){
      (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error(name)};
    }
    const bare=new WebAssembly.Instance(mod,imports).exports;
    bare._initialize();bare.arm64_dot();
    devices.push(bare);matches.push({});report.plainHash=await hash(bytes);
  }
  const inputViews=devices.map(d=>{
    assert(d.controller_init(cfg.index,cameras.indexOf(cfg.camera))===cfg.frames,'controller');
    return exposed(d);
  });
  // 3. Independently rasterize every native exposure at the same unmoved
  // pose. No pixels generated here enter the controller being compared.
  const optical={frames:0,delivered:0,mae:0,rmse:0,peak:0,surface:0,hazard:0,
    row:0,viewFrames:0,zeros:0,withinTwo:0};
  const eye=pictures.length?(await compile(accelerate)).e:null;
  let render,pose,delivered=0,sequence=0,block;
  if(eye){
    render=setupWorld(eye,await readScene(config),await visuals(name)).camera;
    eye.controller_init(cfg.index,cameras.indexOf(cfg.camera));
    pose=new Float64Array(eye.memory.buffer,eye.draw_pos(),cfg.qpos);
  }
  const pix=d=>new Uint8Array(d.memory.buffer,d.pixels(),57600);
  const deliveredView=d=>new Int32Array(d.memory.buffer,d.frame(),10);
  function process(d,j,ex){
    new Uint32Array(d.memory.buffer,d.exposure(),85).set(bits(first('input',ex)));
    d.see(j+1,ex*4000);
  }
  async function photo(j){
    if(j%128===0)block=await (await privateFile('eye-'+j+'.bin')).arrayBuffer();
    const original=new Uint8Array(block,(j%128)*57600,57600);
    const [ex,to]=pictures[j];
    pose.set(ex?first('qpos',ex-1):meta.q0);
    eye.draw(ex*.004);
    render();
    const test=pix(eye);
    for(let k=0;k<test.length;k++){
      const d=Math.abs(original[k]-test[k]);
      optical.mae+=d;optical.rmse+=d*d;optical.peak=Math.max(d,optical.peak);
      optical.zeros+=+(d===0);optical.withinTwo+=+(d<=2);
    }
    optical.frames++;
    if(to<0)return;
    optical.delivered++;
    for(const d of devices){pix(d).set(original);process(d,j,ex)}
    process(eye,j,ex);
    const a=deliveredView(same),b=deliveredView(eye);
    optical.viewFrames+=+a.some((v,i)=>v!==b[i]);
    optical.surface+=+(a[5]!==b[5]);optical.hazard+=+(a[6]!==b[6]);optical.row+=+(a[8]!==b[8]);
  }
  for(let i=0;i<n;i++){
    for(let k=0;k<devices.length;k++){
      const d=devices[k],v=inputViews[k];
      d.tap(1);
      v.report.set(first('report',i));
      assert(!d.decode(),'decode');
      d.control();d.encode();
      for(const what of ['input','command','can_tx','camera','navigation'])track(matches[k],what,i,v[what]);
    }
    while(sequence<pictures.length&&pictures[sequence][1]<=i)await photo(sequence++);
  }
  assert(sequence===pictures.length,'missed exposure');
  if(sequence){
    const m=sequence*57600;
    optical.mae/=m;optical.rmse=Math.sqrt(optical.rmse/m);
    optical.zeros/=m;optical.withinTwo/=m;
    report.optical=optical;
  }
  report.controller=matches[0];
  if(plain)report.plainController=matches[1];
  return report;
}
