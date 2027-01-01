import {acquire,load} from './assets.js';
import {world} from './world.js';

let runtime,sim,restart,step,hardware,queue=Promise.resolve();
let records;
function progress(kind,n,total){postMessage({type:'progress',kind,n,total})}

async function request({type,config,mode,target,revision}){
  if(type==='hardware'){
    try{
      if(!records){
        const data=await acquire(runtime.files,runtime.files.hardware,(n,m)=>progress('records',n,m));
        for(const [name,bytes] of Object.entries(data))runtime.install(name,bytes);
        records=JSON.parse(hardware());
      }
      postMessage({type:'hardware',records});
    }catch(e){postMessage({type:'unavailable',error:String(e)})}
    return;
  }
  if(type==='init'){
    runtime=await load(progress);
    progress('model',0,1);
    sim=world(runtime.mj);
    runtime.py.registerJsModule('kwmj',sim.bindings);
    runtime.py.runPython("import sys; sys.path.insert(0, '/duck'); from bridge import restart, step, hardware");
    [restart,step,hardware]=['restart','step','hardware'].map(k=>runtime.py.globals.get(k));
  }
  const snapshots=JSON.parse(type==='run'?step(mode,target??0):restart(JSON.stringify(config)));
  if(type==='init'){
    const art=sim.artwork(),transfer=[];
    for(const {v,f} of Object.values(art.meshes))transfer.push(v.buffer,f.buffer);
    postMessage({type:'model',art,source:runtime.source,metadata:runtime.files.sim},transfer);
  }
  const lanes=snapshots.map((lane,i)=>({...lane,pose:sim.pose(i)}));
  postMessage({type:'frame',revision,lanes});
}

self.onmessage=e=>{
  queue=queue.then(()=>request(e.data)).catch(error=>postMessage({type:'error',error:String(error)}));
};
