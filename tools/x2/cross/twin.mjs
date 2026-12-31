// Independent path. Import the released Python directly. No trace AST,
// no generator, no Runner. The actual IMU, encoder and target packets from
// this diagnostic run can be fed to a native controller with matched inputs.
import {createRequire} from 'node:module';
import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:4292/');
const root=process.argv[2];
const robots=['unitree_g1','unitree_h1','t2','x2_ultra','booster_t1_29dof','engineai_pm01'];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
 for(const robot of robots)for(const level of [1,0]){
  const page=await browser.newPage();
  await page.goto(new URL('lab/x2/cross/kernel.js',base).href);
  await page.evaluate(async({robot,level})=>{
    const [{runtime},{fixed},{assets},{bundle,reactor}]=await Promise.all([
      import('../../jepa2265/source.js'),import('../../jepa2265/simulation.js'),import('./assets.js'),import('./world.js')]);
    const {signal}=new AbortController();
    const [py,pack,bridge]=await Promise.all([runtime(),bundle(signal,robot,false),
      fixed(new URL('./bridge.py',location.href),assets.wrappers['bridge.py'],signal)]);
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
import sys, os, gc, hashlib
os.environ["CBWBT_ROBOT"] = "${robot}"
os.environ["CBWBT_LEVEL"] = "${level}"
from types import SimpleNamespace
sys.path[:0] = ['/x2', '/x2/controller']
import numpy as np
import controller, mujoco as mj, x2_abi
from cbwbt import evaluate, motion, plant
controller.compiled = mj.compiled
controller.time = SimpleNamespace(thread_time=x2_abi.now)
agent = controller.Controller(mj.MjModel())
plant_model = mj.MjModel()
nj = len(plant.JOINTS)
width = 10 + 2*nj
packet = np.empty((500, width*4 + nj))
decide = agent.act

def record(obs, ref):
    step = obs.step
    a = np.hstack((obs.gyro, obs.accel, obs.quat, obs.joint_pos, obs.joint_vel))
    assert a.shape == (1 if not step else 4, width)
    if not step:
        packet[step, :width*4] = 0
    packet[step, :a.size] = a.ravel()
    if step:
        assert np.array_equal(packet[:step, -nj:], obs.issued)
    y = decide(obs, ref)
    packet[step, -nj:] = plant.full(y)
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
  },{robot,level});
  const path=join(root,robot,'browser'),clip=robot;
  for(const condition of ['official','official_delay','hardware'])for(const seed of [0,1,2]){
    const key=level+'-'+condition+'-'+seed;
    const traceSHA256=createHash('sha256').update(gunzipSync(readFileSync(join(path,key+'.f64.gz')))).digest('hex');
    const {hash,encoded}=await page.evaluate(({clip,condition,seed})=>{
      const {py,diagnostic}=globalThis.x2;
      const hash=diagnostic(clip,seed,condition),bytes=py.FS.readFile('/tmp/input');
      let raw='';
      for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return {hash,encoded:btoa(raw)};
    },{clip,condition,seed});
    assert.equal(hash,traceSHA256,'Different instrumented and plain rollouts on '+key);
    writeFileSync(join(path,key+'.input.gz'),gzipSync(Buffer.from(encoded,'base64')));
    console.log(robot,key,hash);
  }
  await page.close();
 }
}finally{await browser.close()}
