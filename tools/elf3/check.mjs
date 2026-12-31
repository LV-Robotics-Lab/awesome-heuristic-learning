// Local-only regression for the released Gate A exam. Supply the matching
// checkout explicitly. The site never reads these reference measurements.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';

const {chromium}=createRequire(import.meta.url)('playwright');
const {values:o,positionals:[checkout,scratch]}=parseArgs({allowPositionals:true,options:{
  site:{type:'string',default:'http://127.0.0.1:4305/'},csv:{type:'string'},plain:{type:'boolean'},index:{type:'string'}
}});
assert(checkout&&scratch,'Expected checkout and native.py result directories');
const root=new URL(o.site).href;
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(root).hostname))throw Error('Use a local server');
const pins=JSON.parse(readFileSync(new URL('../../docs/lab/elf3/pins.json',import.meta.url)));
const content=Object.fromEntries(Object.keys(pins.files).map(k=>[k,readFileSync(resolve(checkout,k)).toString('base64')]));
const refs=JSON.parse(readFileSync(resolve(scratch,'gate_a.json'))).filter(r=>!o.index||r.index===+o.index);
assert(refs.length);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--disable-background-networking','--renderer-process-limit=1']});
const rows=[];
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  const local=root+'elf3-check/';
  await page.route(local+'*',req=>{
    const file=req.request().url().slice(local.length);
    if(!/^gate_a-([1-9]|1[012])\.(f64|sensors)$/.test(file))return req.abort();
    return req.fulfill({status:200,body:readFileSync(resolve(scratch,file)),contentType:'application/octet-stream'});
  });
  await page.route('**/favicon.ico',req=>req.fulfill({status:204}));
  await page.goto(root+'lab/calls.js');
  const versions=await page.evaluate(async({root,local,content,plain})=>{
    const files=Object.fromEntries(Object.entries(content).map(([p,b])=>[p,Uint8Array.from(atob(b),c=>c.charCodeAt(0))]));
    const {setup}=await import(root+'lab/elf3/runtime.js');
    const log=new Float64Array(8800*106);
    let offset=0,firstContact;
    const onstep=d=>{
      if(!offset){
        const m=world.model, floor=world.cfg.geoms.indexOf('sim_floor');
        let gap=Infinity;
        world.cfg.geoms.forEach((name,i)=>{
          if(!/^[lr]_foot[1-7]_collision$/.test(name))return;
          gap=Math.min(gap,d.geom_xpos[3*i+2]-d.geom_xpos[3*floor+2]-m.geom_size[3*i]
                     - m.geom_size[3*i+1]*Math.abs(d.geom_xmat[9*i+8]));
        });
        firstContact={gap,ncon:d.ncon};
      }
      log.set(d.qpos,offset);log.set(d.qvel,offset+38);log.set(d.ctrl,offset+75);offset+=106;
    };
    const {py,world,src}=await setup(files,new AbortController().signal,onstep);
    const versions=py.runPython(`
import json
from eval import gate_a
from policy.heuristic_walk import HeuristicWalk, Observation
import numpy as np
import magic
def replay():
    incoming = np.fromfile('/input.f64', dtype='<f8').reshape(-1,230)
    p = HeuristicWalk()
    peak = np.zeros(4)
    for row in incoming:
        b = row[:106].tolist()
        obs = Observation(*(tuple(b[i:j]) for i,j in ((0,4),(4,7),(7,10),(10,41),(41,72),(72,103))),
                          tuple(a-z for a,z in zip(b[72:103],b[10:41])))
        t = p.elapsed
        cmd = tuple(b[103:106])
        result = (*p.step(obs,cmd,.002),p.tau_ff)
        compact = magic.f(t,*cmd,obs.quat,obs.gyro,obs.accel,obs.q,obs.dq,obs.q_ref,.002)
        if compact != result:
            raise AssertionError("magic.f differs from the original policy")
        delta = abs(np.asarray(result)-row[106:].reshape(4,31)).max(axis=1)
        np.maximum(peak,delta,out=peak)
    return json.dumps(peak.tolist())
sys.version.split()[0] + " / NumPy " + np.__version__
`);
    const data=async path=>new Uint8Array(await (await fetch(local+path)).arrayBuffer());
    const digest=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',log.subarray(0,offset))),
      x=>x.toString(16).padStart(2,'0')).join('');
    window.measure=async i=>{
      const file='gate_a-'+i;
      offset=0;
      const result=JSON.parse(py.runPython('json.dumps(gate_a.measure(('+(i-1)+',500,{},None)))'));
      const hash=await digest();
      // Separate pass with identical native sensor observations and no physics.
      py.FS.writeFile('/input.f64',await data(file+'.sensors'));
      const peak=JSON.parse(py.runPython('replay()'));
      py.FS.unlink('/input.f64');
      const native=new Float64Array((await data(file+'.f64')).buffer);
      let first=0,initial=0,q2=0,n=0,q=0,act=0,base=0;
      for(let j=0;j<Math.min(offset,native.length);j++){
        const diff=Math.abs(native[j]-log[j]),k=j%106;
        if(j<106)initial=Math.max(initial,diff);
        if(diff>1e-7&&!first)first=1+Math.floor(j/106);
        if(k<3)base=Math.max(base,diff);
        if(k>=7&&k<38){q=Math.max(q,diff);q2+=diff*diff;n++}
        if(k>=75)act=Math.max(act,diff);
      }
      return {hash,peak,initial,first,firstContact,n:offset/106,rms:Math.sqrt(q2/n),q,act,base,result};
    };
    window.runSite=async()=>{
      const {session}=await import(root+'lab/elf3/index.js');
      const {Runner}=await import(root+'lab/runner.js');
      const task=await session({world,py,src},false,new AbortController().signal);
      window.siteCase=async i=>{
        offset=0;
        task.choose(i);
        const runner=new Runner(task);
        let events=0,motors=0;
        while(!runner.done){
          const prev=offset;
          runner.step();
          if(runner.done)break;
          const op=runner.ops.at(-1);
          const transition=!!op.calls?.some(c=>c.path.endsWith(' › mj_step2'));
          if(op.line!==runner.event.line||op.value!==runner.event.value||
             (transition?106:0)!==offset-prev||Math.abs(task.data.time*1e3-offset/106)>1e-6)
            throw Error('Trace mismatch at '+i+' / '+events);
          if(transition)motors++;
          events++;
        }
        return {motors,events,hash:await digest(),out:task.report()};
      };
    };
    return versions+' / MuJoCo '+world.mj.mj_versionString();
  },{root,local,content,plain:o.plain});
  console.log('Chrome',browser.version(),versions);
  const reasons=x=>x.join('|');
  for(const ref of refs){
    const r=await page.evaluate(i=>window.measure(i),ref.index);
    const b=r.result;
    assert.equal(b.seed,ref.seed);assert.equal(b.name,ref.name);
    assert.equal(r.n,Math.round(b.elapsed_s*1e3));
    assert(r.peak.every(Number.isFinite)&&Number.isFinite(r.q+r.rms+r.act+r.base));
    assert(r.peak.every(x=>x<1e-9),'Paired policy disagreement');
    const row={case_1based:ref.index,name:ref.name,seed:ref.seed,
      published_pass:+ref.upstream_pass,native_pass:+ref.passed,chrome_pass:+b.passed,
      native_reasons:reasons(ref.reasons),chrome_reasons:reasons(b.reasons),
      native_steps:ref.calls*2,chrome_steps:r.n,
      native_min_settled_width_m:ref.steady_min_width,chrome_min_settled_width_m:b.steady_min_width,
      native_peak_tilt_deg:ref.peak_tilt_deg,chrome_peak_tilt_deg:b.peak_tilt_deg,
      paired_q_rad:r.peak[0],paired_kp:r.peak[1],paired_kd:r.peak[2],paired_feedforward_Nm:r.peak[3],
      native_initial_contacts:ref.first.ncon,chrome_initial_contacts:r.firstContact.ncon,
      native_initial_gap_m:ref.first.gap_m,chrome_initial_gap_m:r.firstContact.gap,
      first_step_max:r.initial,first_over_1e_7:r.first||'',max_root_component_m:r.base,
      joint_rms_rad:r.rms,max_joint_rad:r.q,max_ctrl_Nm:r.act,chrome_sha256:r.hash};
    rows.push(row);
    console.log(ref.index,b.name,'native',ref.passed,'chrome',b.passed,'paired',Math.max(...r.peak),'rad RMS',r.rms);
  }
  if(!o.plain){
    await page.evaluate(()=>window.runSite());
    for(const row of rows){
      const check=await page.evaluate(i=>window.siteCase(i),row.case_1based);
      assert.equal(check.hash,row.chrome_sha256,'suspended trace changed physics in '+row.name);
      assert.equal(check.motors,row.chrome_steps);
      assert.equal(+check.out.passed,row.chrome_pass);
      assert.equal(reasons(check.out.reasons),row.chrome_reasons);
      row.events=check.events;
      console.log('trace',row.name,check.events,'operational stops, identical physics');
    }
  }
  const text=[Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(t=>t.join(',')).join('\n')+'\n';
  if(o.csv)writeFileSync(o.csv,text);
  for(const name of ['published_pass','native_pass','chrome_pass'])console.log(name,rows.reduce((s,x)=>s+x[name],0)+'/'+rows.length);
}finally{await browser.close()}
