// Exercise the delivered iterator. The independent pass imports unchanged
// g1nav Python modules without the instrumentation loader.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,base='http://127.0.0.1:4292/',mode='trace',num='13',rate='0.9',sensor='both']=process.argv.slice(2);
if(!dir||!['trace','plain'].includes(mode))throw Error('node browser.mjs OUT [site] [trace|plain] [seeds] [speed] [sensor]');
assert([.6,.9,1.2].includes(Number(rate))&&['both','depth','lidar'].includes(sensor));
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-gpu','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e));
  await page.goto(new URL('lab/g1nav/world.js',base).href);
  const tests=await page.evaluate(async({mode,num,speed,sensor})=>{
    const {assets}=await import('./manifest.js'),signal=new AbortController().signal;
    const encode=bytes=>{
      let s='';
      for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return btoa(s);
    };
    if(mode==='plain'){
      const {runtime}=await import('../jepa2265/source.js'),{fixed}=await import('../jepa2265/simulation.js');
      const {bundles,reactor,model}=await import('./world.js'),{hashes}=await import('./hashes.js');
      const [pack,py,bridge]=await Promise.all([bundles(signal),runtime(['numpy','scipy']),
        fixed(new URL('bridge.py',location.href),hashes['bridge.py'],signal)]);
      const core=reactor(pack.core,py);
      for(const [file,src] of Object.entries(pack.code)){
        const path='/g1/'+file;
        py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
        py.FS.writeFile(path,src);
      }
      py.FS.writeFile('/g1/mujoco.py',bridge);
      py.registerJsModule('nav_abi',core.python);
      py.runPython(`import sys,json,gc
sys.path.insert(0,'/g1')
import mujoco as mj
mj.bind()
from g1nav.simulation import Simulation
import numpy as np
def test(seed,speed,sensor):
    cfg=json.load(open('/spec.json'))
    g=cfg['scene']
    mj.install(cfg['m'],g)
    sim=Simulation(g,seed=seed,speed=speed,mode=sensor)
    rows=[]
    step=sim.tracker.step
    target=None
    def observe(*args):
        nonlocal target
        value=step(*args)
        target=value.copy()
        return value
    sim.tracker.step=observe
    def on_step(s,t,goal):
        d=s.plant.data
        rows.append(np.concatenate((d.qpos,d.qvel,d.ctrl,target)))
    verdict=sim.run(on_step).as_dict()
    open('/trace','wb').write(np.asarray(rows,dtype='<f8').tobytes())
    return json.dumps(verdict,allow_nan=False)`);
      const test=py.globals.get('test');
      window.trial=async([name,seed])=>{
        py.runPython('gc.collect()');
        const lesson=await model(pack,name,seed);
        core.load(lesson);py.FS.writeFile('/spec.json',JSON.stringify(lesson.spec));
        const res=JSON.parse(test(seed,speed,sensor));
        return {res,raw:encode(py.FS.readFile('/trace'))};
      };
    }else{
      const driver=await (await import('./engine.js')).init(signal,true);
      window.trial=async([course,seed])=>{
        const it=await driver.run({course,seed,speed,sensor}),seq=[],hist={},calls={};
        let addr=0,n=0,scan=0,nested=0;
        const check=(expr,what)=>{if(!expr)throw Error(course+' #'+seed+' '+what)};
        for(const e of it){
          hist[e.pos]=(hist[e.pos]||0)+1;n++;
          for(const item of e.calls){
            const key=item.path.split(' › ').pop();
            calls[key]=(calls[key]||0)+item.n;
            if(item.path.includes(' › '))nested+=item.n;
          }
          const s=e.state;
          if(e.pos===63){
            check(e.calls.some(k=>k.path.includes('Rangefinder.observe › ')&&k.path.endsWith(' › mujoco.mj_multiRay')),'sensor path');
            check((sensor==='lidar'?!s.scan.depth:s.scan.depth.mm.length===36*52)
              &&(sensor==='depth'?!s.scan.lidar:s.scan.lidar.mm.length===24*128),'rays');
            check(++scan===s.frame,'scan count');
          }
          if(e.pos===88){
            check(e.owner.endsWith('hl_rooms.stack.Balance.sense'),'clearance path');
            check((s.nearby>=3)===(s.gap!==null&&s.hit?.length===3),'third return');
            if(s.hit){
              const {origin,rot}=s.scan;
              let y=0;
              for(let i=0;i<3;i++)y+=(s.hit[i]-origin[i])*rot[3*i+1];
              check(Math.abs((s.flank?-y:y)-s.gap)<1e-10,'clearance');
            }
          }
          if(e.pos===89){
            const expected=s.gap===null?0:Math.max(0,Math.min(1,(.48-s.gap)/.22));
            check(Math.abs(s.near[s.flank]-expected)<1e-10,'upper body request');
          }
          if(e.pos===300){
            check(Math.abs(s.time-((e.cycle-1)*.02+s.sub*.005))<1e-12,'sim time');
            check(s.pose.every(Number.isFinite),'visual pose');
          }
          if(e.pos===96){
            addr ||= driver.py.runPython('sim.plant.data._vec');
            const snapshot=new Float64Array(driver.py._module.HEAPU8.buffer,addr,100);
            check(s.sub===4&&s.q.every((v,i)=>v===snapshot[i]),'plant');
            check(s.u.every((v,i)=>v===s.target[i]),'command');
            check(s.tau.every((v,i)=>v===snapshot[71+i]),'torque');
            seq.push(...snapshot,...s.target);
          }
          if(e.last){
            check(e.pos===126&&e.state.result.scans===scan,'terminal');
            check(hist[299]===hist[300]&&hist[300]===4*hist[96]&&hist[57]===hist[300],'steps');
            return {res:s.result,logs:{n,hist,calls,nested},raw:encode(new Uint8Array(new Float64Array(seq).buffer))};
          }
        }
        throw Error('Missing return');
      };
    }
    return assets.seeds.slice(0,+num).flatMap(seed=>assets.scenes.map(name=>[name,seed]));
  },{mode,num,speed:Number(rate),sensor});
  for(const test of tests){
    const {res,raw,logs}=await page.evaluate(t=>window.trial(t),test);
    const path=join(dir,test.join('-')),buf=Buffer.from(raw,'base64');
    assert.equal(buf.length,129*8*Math.round(res.seconds/.02));
    writeFileSync(path+'.f64',buf);writeFileSync(path+'.json',JSON.stringify(res));
    if(logs)writeFileSync(path+'.events.json',JSON.stringify(logs));
    console.log(test.join('-'),res.status,res.seconds,logs?.n??'');
  }
}finally{await browser.close()}
