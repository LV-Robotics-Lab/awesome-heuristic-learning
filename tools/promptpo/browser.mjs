// Usage: node tools/promptpo/browser.mjs /tmp/pp-references > /tmp/browser.csv
import {launch,worker} from './server.mjs';
import {readFileSync} from 'node:fs';
const tasks=JSON.parse(readFileSync(new URL('../../docs/lab/promptpo/scenes.json',import.meta.url)));
const [work,...only]=process.argv.slice(2);
if(!work)throw Error('Pass the folder prepared by reference.py');
const seeds=Number(process.env.PP_SEEDS||64);
const arm=Boolean(process.env.PP_ARM);
const unfused=Boolean(process.env.PP_UNFUSED);

async function measure(base,key,seeds,unfused,arm){
  const {open}=await import(base+'/lab/promptpo/engine.js');
  const {py,driver,model}=await open(new AbortController().signal,key,arm);
  globalThis.pp_pose=model.pose;
  async function read(path){
    const r=await fetch(base+'/test/'+path);
    if(!r.ok)throw Error(path+' '+r.status);
    return r;
  }
  py.runPython(await (await read('audit.py')).text(),{filename:'audit.py'});
  if(unfused)py.runPython("Sampling = np.random.Generator");
  const compare=py.globals.get('compare'),rows=[];
  const table=(await (await read(key+'.json')).json()).filter(r=>r.seed<seeds);
  if(table.length!==2*seeds)throw Error('Incomplete references');
  for(const ref of table){
    const b=new Uint8Array(await (await read(key+'-'+ref.seed+'-'+ref.rep+'.bin')).arrayBuffer());
    const r=JSON.parse(compare(JSON.stringify(ref),b));
    if(r.max_step_delta>1e-12)throw Error('Gym reward and submitted scorer disagree');
    if(r.round===5&&r.start_sha256!==rows.at(-1).start_sha256)throw Error('Unpaired episode');
    if(r.seed%16===15&&r.round===5)postMessage({progress:key+' '+(r.seed+1)+' seeds'});
    rows.push(r);
  }
  return {rows,python:driver.info.python,numpy:driver.info.numpy};
}

await launch(work,async(page,base,chrome)=>{
  page.on('console',m=>{if(m.type()==='log')console.error(m.text())});
  await page.goto(base+'/empty');
  let keys;
  for(const key of only.length?only:Object.keys(tasks)){
    if(!Object.hasOwn(tasks,key))throw Error('Unknown task');
    const start=Date.now();
    const {rows,python,numpy}=await worker(page,base,measure,key,seeds,unfused,arm);
    console.error(key,rows.length,chrome,python,numpy,(Date.now()-start)/1000+' s');
    if(!keys){keys=Object.keys(rows[0]);console.log(keys.join(','))}
    for(const r of rows)console.log(keys.map(k=>r[k]).join(','));
  }
});
