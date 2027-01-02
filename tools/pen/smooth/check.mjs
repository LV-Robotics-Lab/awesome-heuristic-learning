import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {loadPyodide} from '../../../docs/lab/pybot/python/pyodide.mjs';
import {solver,world} from '../../../docs/lab/vendor/mj315/index.js';
import {Runner} from '../../../docs/lab/runner.js';
import {sceneBytes} from '../../../docs/lab/pen/index.js';
import {controller,patch,release} from '../../../docs/lab/pen/smooth/source.js';
import {parse,choice,baseRef} from '../../../docs/lab/pen/smooth/config.js';
import {simulation} from '../../../docs/lab/pen/smooth/index.js';

const [ref,out,limit]=process.argv.slice(2);
const rows=JSON.parse(await readFile(ref));
const local=s=>fileURLToPath(new URL('../../../docs/lab/'+s,import.meta.url));
globalThis.location={hostname:'localhost'};
globalThis.fetch=async u=>new Response(await readFile(String(u).endsWith('/media/sources/'+baseRef.file)
  ? join(dirname(ref),'upstream/beating-neural-nets',baseRef.path):u));
const py=await loadPyodide({indexURL:local('pybot/python/'),packageBaseUrl:local('hlimage/wheels/')});
await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
const signal=new AbortController().signal,scene=await sceneBytes(signal,false);
const checks=[];
for(const mode of ['smooth','hybrid','base']){
  const program=await controller({mode},signal,()=>py);
  assert(program.raw);
  for(const r of rows.filter(x=>x.policy===mode).slice(0,limit?+limit:undefined)){
    const cfg=parse(choice(mode,r.suite),r.seed);
    const sample=await release(cfg,signal),bytes=scene.slice();
    await patch(bytes,sample);
    const mj=world(await solver(signal),bytes);
    const task=simulation(mj,cfg,sample,program,en=>en),runner=new Runner(task);
    runner.reset(r.seed);
    const seen=new Set();
    while(!runner.done)while(runner.next())seen.add(runner.event.line);
    const s=task.detail().smooth;
    assert.equal(runner.state().time, (s.step*.005).toFixed(3)+' s');
    assert(s.step===12000 || s.drop!=null || s.warning);
    const result={passed:s.passed,turns:+s.turns.toFixed(3),survival:s.drop??60,contact:s.first,warning:s.warning};
    const same=Object.keys(result).every(k=>typeof r[k]==='number'?Math.abs(r[k]-result[k])<1e-6:r[k]===result[k]);
    const {seed,policy,suite,...native}=r;
    const record={seed,policy,suite,native,wasm:result,same,steps:s.step,lines:seen.size,fused:mj.accelerated};
    checks.push(record);console.log(JSON.stringify(record));
    mj.model.delete();
    await writeFile(out,JSON.stringify(checks,null,1)+'\n');
  }
  program.destroy();
}
