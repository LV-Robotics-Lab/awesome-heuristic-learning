// Independent path. Import the released Python directly. No trace AST,
// no generator, no Runner. The actual IMU, encoder and target packets from
// this diagnostic run can be fed to a native controller with matched inputs.
import {local} from './local.mjs';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const app=await local();
const base=new URL(app.origin+'/');
const trials=readFileSync(process.argv[2],'utf8').trim().split('\n').map(row=>JSON.parse(row));
const path=process.argv[3];
mkdirSync(path,{recursive:true});
try{
  const page=app.page;
  await page.goto(new URL('lab/x2/kernel.js',base).href);
  await page.evaluate(async()=>{
    const [{runtime},{fixed},{assets},{bundle,reactor}]=await Promise.all([
      import('../jepa2265/source.js'),import('../jepa2265/simulation.js'),import('./v91/assets.js'),import('./world.js')]);
    const {signal}=new AbortController();
    const [py,pack,bridge]=await Promise.all([runtime(),bundle(signal,false,{manifest:assets,mapping:(await import('./v91/kernel.js')).kernel,root:'v91/'}),
      fixed(new URL('./v91/bridge.py',location.href),assets.wrappers['bridge.py'],signal)]);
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
sys.path[:0] = ['/x2', '/x2/controllers/x2']
import numpy as np
import controller, mujoco as mj, x2_abi
from cbwbt import evaluate, motion
controller.compiled = mj.compiled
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
    packet[step, -31:] = np.r_[y[:29], 0., 0.]
    return y

agent.act = record
def diagnostic(clip, seed, condition):
    path = '/x2/examples/' + clip + '.npz'
    row, log = evaluate.episode(agent, plant_model, motion.load(path), path, seed,
                                condition, 50, False, trace=True)
    assert len(log) == row["steps"]
    trace = np.column_stack(tuple(map(np.asarray, zip(*log)))).astype('<f8')
    packet[:len(log)].astype('<f8').tofile('/tmp/input')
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
}finally{await app.close()}
