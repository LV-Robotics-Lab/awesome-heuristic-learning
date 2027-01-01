import {sources} from './source.js';
import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';

const hash={
  'bridge.py':'de15023b4b0a681786b54586a00e92ec35882a66467aa37c982159712f0f79d2',
  'score.py':'a5ddaac100e2fdfee1df6a448c90fcd5c73e9f8c7040860c3e656db9e9023d34'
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
