// Usage: node reference.mjs /path/to/pinned/O1 /path/to/node.json
import {readFileSync as read,writeFileSync,readSync,writeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {pins} from '../../docs/lab/o1/pins.js';
import {windowTicks} from '../../docs/lab/o1/courses.js';
import {series,drive,record} from './stats.mjs';

const [, ,source,output,mode]=process.argv;
const file=p=>resolve(source,p), url=p=>pathToFileURL(file(p)).href;
const bytes=p=>read(file(p)), json=p=>JSON.parse(bytes(p));
for(const [k,[n,sha]] of Object.entries(pins.files)){
  const b=bytes(k);
  if(b.length!==n||createHash('sha256').update(b).digest('hex')!==sha)throw Error('Revision mismatch '+k);
}
const {Simulation}=await import(url('docs/simulation.js'));
const robot=json('docs/assets/robot.json'), xml=String(bytes('docs/assets/robot.xml')), courses=json('docs/assets/courses.json');
const runs=series(courses,windowTicks),results=[];
function send(code,...fields){
  writeSync(1,code);
  for(const a of fields){
    const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
    let off=0;while(off<b.length)off+=writeSync(1,b,off,b.length-off);
  }
}
function receive(view){
  const b=Buffer.from(view.buffer,view.byteOffset,view.byteLength);
  let off=0;
  while(off<b.length){
    const n=readSync(0,b,off,b.length-off);
    if(!n)throw Error('Native peer closed');
    off+=n;
  }
  return view;
}
// Lockstep bridge. Primary inputs, observation, action mapping, actuator limits and stopping rules
// stay inside the original Simulation module in both runs.
function nativeMJ(){
  function state(d){receive(d.qpos);receive(d.qvel);receive(d.xpos);receive(d.xmat)}
  return {
    MjModel:{from_xml_string(text){
      const b=Buffer.from(text);
      send('M',new Uint32Array([b.length]),b);
      const [nq,nv,nu,ngeom,nbody]=receive(new Uint32Array(5)), [timestep]=receive(new Float64Array(1));
      return {nq,nv,nu,ngeom,nbody,opt:{timestep},geom_friction:new Float64Array(ngeom*3),delete(){}};
    }},
    MjData:class{
      constructor(m){
        this.qpos=new Float64Array(m.nq); this.qvel=new Float64Array(m.nv);
        this.ctrl=new Float64Array(m.nu); this.xpos=new Float64Array(m.nbody*3);
        this.xmat=new Float64Array(m.nbody*9);
      }
      delete(){}
    },
    mj_resetData(m,d){send('R',m.geom_friction);state(d)},
    mj_forward(m,d){send('F',d.qpos,d.qvel);state(d)},
    mj_step(m,d){send('S',d.ctrl);state(d)}
  }
}
const native=mode==='paired';
const {controller}=await import(url('docs/control.js'));
const policy=await controller(bytes('docs/feedback.wasm'),bytes('docs/assets/feedback.bin'));
const mj=await (await import(url('docs/lib/mujoco.js'))).default();
const sim=new Simulation(mj,policy,xml,robot);
for(const run of runs){
  sim.load(courses[run.course],run.mu);
  const stats=record(sim,run);
  if(native)send('B');
  for(let i=0;i<run.horizon&&!sim.fell;i++){
    stats.before();
    if(native)send('I',sim.obs);
    sim.tick(drive(run.name,i));
    if(native)send('O',sim.last);
    stats.after();
  }
  const result=await stats.finish();results.push(result);
  if(native)send('E');
  console.error('Node',run.name,result.ticks,result.xyz[0].toFixed(3),result.fall?'fell':'');
}
sim.data.delete();sim.model.delete();
writeFileSync(output,JSON.stringify({revision:pins.revision,node:process.version,results},null,2)+'\n');
if(native){
  const bridge=nativeMJ(),p={reset(){send('B')},act(obs){send('A',obs);return receive(new Float32Array(29))}};
  const sim=new Simulation(bridge,p,xml,robot);
  for(const run of runs){
    sim.load(courses[run.course],run.mu);
    for(let i=0;i<run.horizon&&!sim.fell;i++)sim.tick(drive(run.name,i));
    send('N',new Uint32Array([sim.count,Number(sim.fell)]),sim.data.qpos.slice(0,3));
    console.error('Native',run.name,sim.count,sim.data.qpos[0].toFixed(3),sim.fell?'fell':'');
  }
  send('X');
}
