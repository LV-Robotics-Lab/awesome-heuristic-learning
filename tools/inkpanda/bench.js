// Validation only. A local worker reads test data from the private loopback test server.
import {start} from '/lab/inkpanda/host.js';
const fetchLocal=async name=>new Uint8Array(await (await fetch('/private/'+name)).arrayBuffer());
let system;
self.onmessage=async e=>{
  try{
    if(e.data.boot){
      system=await start(new AbortController().signal,await fetchLocal('session.zip'));
      postMessage({version:system.version,accelerated:system.backend.accelerated});return;
    }
    const {py,targets,backend}=system,{mode,seed}=e.data;
    const name=e.data.name||Object.keys(targets).find(n=>targets[n].seeds.includes(seed));
    if(mode!=='full'){
      for(const k of ['commands','state'])py.FS.writeFile('/ink/'+k+'.f64',await fetchLocal(seed+'.'+k));
    }
    const time=Date.now();
    const result=JSON.parse(py.globals.get('session')(seed,name,mode));
    postMessage({...result,mode,wallMs:Date.now()-time,steps:backend.steps});
  }catch(err){postMessage({error:String(err.message||err)})}
};
