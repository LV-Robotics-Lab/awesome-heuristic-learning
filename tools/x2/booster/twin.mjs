// Independent path. Import the released Python directly. No trace AST,
// no generator, no Runner. The actual IMU, encoder and target packets from
// this diagnostic run can be fed to a native controller with matched inputs.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const trials=readFileSync(process.argv[2],'utf8').trim().split('\n').map(row=>JSON.parse(row));
const path=process.argv[3];
mkdirSync(path,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/x2/kernel.js',base).href);
  await page.evaluate(async()=>{
    const [{runtime},{fixed},{assets},{bundle,reactor}]=await Promise.all([
      import('../jepa2265/source.js'),import('../jepa2265/simulation.js'),import('./booster/assets.js'),import('./world.js?v=booster1')]);
    const {kernel}=await import('./booster/kernel.js');
    const {signal}=new AbortController();
    const [py,pack,bridge]=await Promise.all([runtime(),bundle(signal,false,{manifest:assets,mapping:kernel,root:'booster/'}),
      fixed(new URL('./booster/bridge.py',location.href),assets.wrappers['bridge.py'],signal)]);
    const core=reactor(pack,py);
    for(const [name,data] of Object.entries(pack.files)){
      const file='/x2/'+name;
      py.FS.mkdirTree(file.slice(0,file.lastIndexOf('/')));
      py.FS.writeFile(file,data);
    }
    py.FS.writeFile('/x2/mujoco.py',bridge);
    py.registerJsModule('x2_abi',core.python);
    core.begin(false);
    py.runPython(`
import sys, json, gc, hashlib
from types import SimpleNamespace
sys.path[:0] = ['/x2', '/x2/controllers/t2']
import numpy as np
import mujoco as mj, x2_abi
from cbwbt import evaluate, motion, plant
from types import ModuleType
from pathlib import Path
controller = ModuleType("controller")
src = Path("/x2/controllers/t2/controller.py")
controller.__file__ = str(src)
controller.lib = SimpleNamespace(drive=mj.drive)
lines = src.read_text().splitlines()
# Only replace import-time build and linkage. Keep the complete act() method.
lines[9:29] = ['D = c.c_double'] + ['']*19
exec(compile("\\n".join(lines),str(src),"exec"), controller.__dict__)
plant.build = mj.MjModel
controller.time = SimpleNamespace(thread_time=x2_abi.now)
agent = controller.Controller(mj.MjModel())
plant_model = mj.MjModel()
packet = np.empty((500, 72*4 + 31))
decide = agent.act

def record(obs, ref):
    step = obs.step
    a = np.hstack((obs.gyro, obs.accel, obs.quat, obs.joint_pos, obs.joint_vel))
    assert a.shape == (1 if not step else 4, 72)
    if not step:
        packet[step, :72*4] = 0
    packet[step, :a.size] = a.ravel()
    if step:
        assert np.array_equal(packet[:step, -31:], obs.issued)
    y = decide(obs, ref)
    packet[step, -31:] = plant.full(y)
    return y

agent.act = record
def diagnostic(clip, seed, condition):
    path = '/x2/examples/' + clip + '.npz'
    row, log = evaluate.episode(agent, plant_model, motion.load(path), path, seed,
                                condition, 50, False, trace=True)
    assert len(log) == 500
    trace = np.column_stack(tuple(map(np.asarray, zip(*log)))).astype('<f8')
    packet.astype('<f8').tofile('/tmp/input')
    gc.collect()
    return hashlib.sha256(trace.tobytes()).hexdigest()
`);
    globalThis.x2={py,diagnostic:py.globals.get('diagnostic')};
  });
  for(const {clip,condition,seed,clock,traceSHA256} of trials){
    assert.equal(clock,'full');
    const {hash,encoded}=await page.evaluate(({clip,condition,seed})=>{
      const {py,diagnostic}=globalThis.x2;
      const hash=diagnostic(clip,seed,condition),bytes=py.FS.readFile('/tmp/input');
      let raw='';
      for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return {hash,encoded:btoa(raw)};
    },{clip,condition,seed});
    const key=clip+'-'+condition+'-'+seed;
    assert.equal(hash,traceSHA256,'Different instrumented and plain rollouts on '+key);
    writeFileSync(join(path,key+'.input.gz'),gzipSync(Buffer.from(encoded,'base64')));
    console.log(key,hash);
  }
}finally{await browser.close()}
