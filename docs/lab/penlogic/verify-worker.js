import {install,loadFile} from './engine.js';
import {reference} from './references.js';

const signal=new AbortController().signal;
async function verify(){
  const {py,pins}=await install(signal,true);
  const files=Object.keys(pins.benchmark.files);
  py.FS.mkdirTree('/tasks');
  let count=0,next=0;
  async function load(){
    while(next<files.length){
      const path=files[next++];
      const bytes=await loadFile(pins.benchmark,path,'bbh/',signal);
      py.FS.writeFile('/tasks/'+path,bytes);
      postMessage({count:++count,total:files.length});
    }
  }
  // Limit outstanding static file requests, keep scoring single-threaded.
  await Promise.all([load(),load()]);
  const stats=JSON.parse(py.runPython("compare('/tasks')"));
  postMessage({stats,match:JSON.stringify(stats)===JSON.stringify(reference)});
}
verify().catch(err=>postMessage({error:String(err?.message||err).slice(0,240)}));
