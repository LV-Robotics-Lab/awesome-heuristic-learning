import {load} from './runtime.js';

let env,driver,runId=-1;
function take(native,type='f64'){
  const view=native.getBuffer(type);
  try{return view.data.slice()}finally{view.release();native.destroy()}
}
function send(type,msg,transfer=[]){postMessage({type,runId,...msg},transfer)}
function start(mode){
  driver?.destroy();
  if(!['both','left','right','raised'].includes(mode))throw Error('Unknown intervention');
  env.py.globals.set('_condition',mode);
  driver=env.py.runPython('_trial=Trial(_condition)\n_trial');
}
function frame(){
  const data=JSON.parse(driver.current());
  const pose=env.world.pose(),joints=take(driver.values());
  const changed=JSON.parse(driver.changed());
  const updates=[];
  if(data.phase==='init'){
    // The initial surface is deliberately the same on each plate.
    updates.push([0,take(driver.getFilm(0),'u8')]);
    env.py.runPython('_trial.ledger.changed.clear()');
  }else{
    for(const j of changed)updates.push([j,take(driver.getFilm(j),'u8')]);
  }
  send('frame',{data,pose,joints,updates},[pose.q.buffer,pose.xyz.buffer,pose.mat.buffer,joints.buffer,
                                         ...updates.map(x=>x[1].buffer)]);
}
async function handle(message){
  if(message.type==='boot'){
    runId=message.runId;
    env=await load((phase,n)=>send('progress',{phase,n}));
    send('progress',{phase:'plan'});
    start(message.mode);
    const report=env.py.runPython("json.dumps(_trial.versions)");
    const scene=env.world.scene();
    const info={...env.info,sources:env.sources,versions:JSON.parse(report)};
    send('ready',{info,scene},Object.values(scene).filter(ArrayBuffer.isView).map(x=>x.buffer));
    frame();
  }else if(message.type==='reset'){
    runId=message.runId;
    start(message.mode);
    frame();
  }else if(message.type==='next'&&message.runId===runId){
    driver.advance(Math.max(1,Math.min(256,Math.trunc(message.steps))),!!message.line,!message.fast);
    frame();
  }
}
let queue=Promise.resolve();
onmessage=({data})=>{
  queue=queue.then(()=>handle(data)).catch(error=>send('error',{why:String(error.message||error).slice(0,1600)}));
};
