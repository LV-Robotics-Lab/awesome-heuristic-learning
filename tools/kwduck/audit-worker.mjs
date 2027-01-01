import {load} from '/lab/kwduck/assets.js';
import {world} from '/lab/kwduck/world.js';
let py,verify;
onmessage=async e=>{
  try{
    if(e.data.source){
      const r=await load(()=>{});
      const sim=world(r.mj);
      py=r.py;py.registerJsModule('kwmj',sim.bindings);
      py.runPython("import sys; sys.path.insert(0, '/duck')");
      py.runPython(e.data.source);
      verify=py.globals.get('verify');
      postMessage({result:py.runPython('sys.version.split()[0] + " / " + np.__version__')});
    }else{
      py.FS.writeFile('/check.f64',e.data.trace);
      postMessage({result:JSON.parse(verify(JSON.stringify(e.data.job)))});
    }
  }catch(e){postMessage({error:String(e)+'\n'+e.stack})}
};
