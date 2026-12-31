import {boot} from '/lab/hog979/runtime.js';

let py;
self.onmessage=async({data})=>{
  try{
    if(data.mode==='boot'){
      const source=await fetch('/pairs.py').then(r=>r.text());
      const result=await boot();
      py=result.py;
      py.runPython(source+'\npairs=Pairs(model)');
      postMessage({loaded:result.info.source});return;
    }
    if(data.mode==='done'){
      postMessage({done:JSON.parse(py.runPython('json.dumps(pairs.summary())'))});return;
    }
    py.FS.writeFile('/x.bin',data.pixels);
    py.runPython("block = pairs.block(np.frombuffer(open('/x.bin','rb').read(), dtype='u1').reshape(-1,28,28))\n"+
      "with open('/rows.bin','wb') as w:\n w.write(block.tobytes())");
    const rows=py.FS.readFile('/rows.bin');
    postMessage({rows},[rows.buffer]);
  }catch(err){postMessage({why:err.message})}
};
