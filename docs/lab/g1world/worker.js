import {load} from './runtime.js';

let lib,driver,runId=-1,kind='',key='',lastScene='';
const send=(type,body={},transfer=[])=>postMessage({type,runId,...body},transfer);
function array(native){
  const view=native.getBuffer('f64');
  try{return view.data.slice()}finally{view.release();native.destroy()}
}
function record(){
  const data=JSON.parse(driver.telemetry());
  const pose=lib.world.pose(),actions=array(driver.controls),torque=array(driver.torque);
  send('sample',{data,pose,actions,torque},[pose.xyz.buffer,pose.R.buffer,actions.buffer,torque.buffer])
}
async function handle(msg){
  if(msg.type==='boot'){
    runId=msg.runId;
    lib=await load((phase,value)=>send('progress',{phase,value}));
    send('sources',{sources:lib.sources,versions:JSON.parse(lib.py.runPython('dump_json(VERSIONS)'))});
  }
  if(msg.type==='boot'||msg.type==='reset'){
    runId=msg.runId;
    const {mode,seed}=msg;
    kind=['original','seated','gentle'].includes(mode)?'cup':'carton';
    if(!['original','seated','gentle','tactile','load_grip'].includes(mode)||
       !Number.isSafeInteger(seed)||seed<1||seed>999999)throw Error('Bad request');
    send('progress',{phase:'build'});
    driver?.destroy();
    lib.py.globals.set('_mode',mode);lib.py.globals.set('_seed',seed);
    driver=lib.py.runPython('_trial=Trial(_mode,_seed)\n_trial');
    driver.advance(1,true);
    key=kind==='cup'?'cup':'carton-'+seed;
    if(key!==lastScene){
      const model=lib.world.scene(!lastScene);
      send('model',{model},Object.values(model).filter(ArrayBuffer.isView).map(a=>a.buffer));
      lastScene=key;
    }
    record();
  }else if(msg.runId===runId&&msg.type==='step'){
    const n=Math.min(4400,Math.max(1,Number(msg.n)|0));
    driver.advance(n,!!msg.trace);
    record()
  }else if(msg.runId===runId&&msg.type==='compare'){
    // A test can read states produced by this run. There is no state setter.
    const q=array(driver.history('q')),u=array(driver.history('u'));
    send('checkpoints',{q,u},[q.buffer,u.buffer])
  }
}
let pending=Promise.resolve();
onmessage=({data})=>{
  pending=pending.then(()=>handle(data)).catch(e=>send('error',{error:String(e?.message||e).slice(-1900)}));
};
