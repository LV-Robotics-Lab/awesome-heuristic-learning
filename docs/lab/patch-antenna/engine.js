import {sources} from './source.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';

const hash={
  'bridge.py':'ed34dfe14760b80d24baa6d47e7a64c3a424d55ac98b0862e0b0ab59232892bd',
  'score.py':'ac84c419891306749ba2c244297ca17cd513aca3d5f363551a7ddb70f63dde7b'
};

export async function engine(files,status=()=>{}){
  if(typeof DedicatedWorkerGlobalScope==='undefined'||!(self instanceof DedicatedWorkerGlobalScope)){
    throw Error('Dedicated worker required');
  }
  status('files');
  const payload=await sources(files);
  status('runtime');
  const [py,...code]=await Promise.all([runtime(['numpy','scipy']),...Object.entries(hash).map(
    ([file,sha])=>fixed(new URL(file+'?v='+sha.slice(0,12),import.meta.url),sha))]);
  const dir='/antenna';
  py.FS.mkdirTree(dir+'/src/antenna');
  py.FS.mkdirTree(dir+'/results/antenna');
  for(const [name,bytes] of Object.entries(payload))py.FS.writeFile(dir+'/'+name,bytes);
  Object.keys(hash).forEach((name,i)=>py.FS.writeFile(dir+'/'+name,code[i]));
  status('models');
  const info=JSON.parse(py.runPython("import sys\nsys.path.insert(0, '/antenna')\nimport bridge\nbridge.configure('/antenna')"));
  const run=py.runPython('bridge.run'),evaluate=py.runPython('bridge.evaluate');
  return {info,
    run:(index,version)=>JSON.parse(run(index,version)),
    evaluate:(index,version)=>JSON.parse(evaluate(index,version))
  };
}
