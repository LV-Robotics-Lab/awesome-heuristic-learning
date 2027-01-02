import {loadPyodide} from '../../docs/lab/pybot/python/pyodide.mjs';
import {init} from '../../docs/lab/backer-go2/engine.js';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [repo,seed='1000']=process.argv.slice(2);
const local=s=>fileURLToPath(new URL('../../docs/lab/'+s,import.meta.url));
globalThis.location={hostname:'localhost'};
globalThis.fetch=async u=>{
  if(typeof u==='string')throw Error('Need the pinned local release');
  return new Response(await readFile(u.pathname.includes('/media/sources/backer-go2/')?join(repo,u.pathname.split('backer-go2/')[1]):u));
};
const task=await init(async()=>{
  const py=await loadPyodide({indexURL:local('pybot/python/'),packageBaseUrl:local('hlimage/wheels/')});
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
  return py;
});
const now=Date.now();
const out=task.original(+seed);
delete out.telemetry_tail;
console.log(Date.now()-now,out);
const frame=task.start(+seed);
console.log(frame,task.world.slabs().length);
let n=0;
for(;;){
  const row=task.tick();
  if(n===0)console.log(row.rows);
  if(row.result){
    console.log(Date.now()-now,task.world.steps(),n,row.result);break;
  }
  n++;
}
