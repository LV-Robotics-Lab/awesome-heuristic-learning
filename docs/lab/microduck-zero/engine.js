import {runtime} from '../jepa2265/source.js';
import {part,program} from './assets.js';
import {World} from './world.js';
import {Controller} from './controller.js';

const tool=async (file,signal)=>{
  const response=await fetch(new URL(file,import.meta.url),{signal});
  if(!response.ok)throw Error(file+' · HTTP '+response.status);
  return response.text();
};

export async function start({meshes,fast=true,live=true,signal,onPhase=()=>{}}) {
  const {texts,sites}=await program(signal);
  onPhase('engine');
  const [py,world,wasm,bridge,tasks]=await Promise.all([
    runtime(),World.load(texts,meshes,signal,fast),
    part(live?'live':'plain',signal).then(b=>WebAssembly.compile(b)),
    tool('bridge.py',signal),tool('tasks.py',signal)
  ]);
  onPhase('model');
  for(const dir of ['model','lab'])py.FS.mkdirTree('/microduck/'+dir);
  for(const [name,text] of Object.entries(texts)){
    if(/^lab\/|^model\/|^gait_rounds/.test(name))py.FS.writeFile('/microduck/'+name,text);
  }
  py.FS.writeFile('/microduck/tasks.py',tasks);
  // A second C controller and a second MuJoCo model for split view. Run them
  // sequentially in one worker. Reuse Python and NumPy, but import the lab into
  // fresh module dictionaries so even a suspended generator retains its own
  // globals. The simulation never reads the other run's observations.
  const create=unit=>bind({py,world:unit,wasm,bridge,sites});
  const app=create(world);
  app.fork=async()=>{
    const next=await World.load(texts,meshes,signal,fast);
    py.runPython(`import sys
for _k in list(sys.modules):
    if _k in ("lab","tasks","mujoco") or _k.startswith("lab."):
        del sys.modules[_k]`);
    return create(next);
  };
  return app;
}

function bind({py,world,wasm,bridge,sites}) {
  const cpu=new Controller(wasm);
  const scope=py.runPython('{"__name__": "__main__"}');
  py.runPython(bridge,{globals:scope});
  const refs={};
  for(const k of ['setup','begin','run','detail','log_array','result'])refs[k]=scope.get(k);
  scope.destroy();
  const meta={...JSON.parse(refs.setup(world,cpu)),bodies:world.meta.body,sitesC:sites,fast:world.fast,
    walk:cpu.walk.slice(),sprint:cpu.sprint.slice(),turn:cpu.turn.slice(),trim:cpu.trim.slice(),
    home:world.home.slice(),limits:world.joint_limits.slice()};
  let trial='',phase='new',ticks=0,done=false;
  function begin(name,record=true) {
    if(!meta.cases.includes(name))throw Error('Unknown Microduck trial');
    cpu.cancel();
    cpu.configure(record);
    trial=name;ticks=0;done=false;
    phase=refs.begin(name,record);
    if(phase!=='ready')throw Error('Unexpected boot stop '+phase);
  }
  function step(mode='beat',record=true,file='',line=0) {
    if(done)return phase;
    const stop=mode==='line'?1:mode==='control'?2:mode==='until'&&file.endsWith('zero.c')?3:0;
    cpu.configure(record,stop,line);
    phase=refs.run(mode,record,file,line);
    if(phase==='beat'||phase==='done')ticks++;
    done=phase==='done';
    return phase;
  }
  function inspect() {
    const info=JSON.parse(refs.detail());
    const hasController=info.events.some(([id])=>id==='c');
    return {...info,...world.snapshot(),trial,ticks,done,
      state:cpu.state.slice(),obs:cpu.obs.slice(),out:cpu.out.slice(),
      tape:hasController ? cpu.frames() : new Float64Array()
    };
  }
  function table() {
    const proxy=refs.log_array(), view=proxy.getBuffer('f64');
    try{return view.data.slice()}finally{view.release();proxy.destroy()}
  }
  function result() {return JSON.parse(refs.result())}
  function close() {
    cpu.cancel();
    for(const f of Object.values(refs))f.destroy();
    world.close();
  }
  return {meta,world,cpu,begin,step,inspect,table,result,close,
    get done(){return done},get ticks(){return ticks},get phase(){return phase}};
}
