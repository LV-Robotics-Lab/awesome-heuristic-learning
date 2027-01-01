// BI_ORIG is the pinned upstream checkout. No server or hardware endpoints are used.
import {launch} from './serve.mjs';
import {existsSync,readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {suite} from '../../docs/lab/bimanual-hl/models.js';

const dir=resolve(process.env.BI_RESULTS||import.meta.dirname);
const path=k=>resolve(dir,k);
const flags=new Set(process.argv.slice(2));
const demo=flags.has('--recorded'),trace=flags.has('--trace')||demo,all=flags.has('--all');
const ledger=demo&&flags.has('--ledger'),reset=flags.has('--reset');
const progress=flags.has('--debug'),preview=flags.has('--first');
if(reset||preview)assert(!demo&&trace&&preview&&process.env.BI_CAPTURE,'Use --trace --first and set a scratch BI_CAPTURE directory');
const rect=flags.has('--rect'),turbo=flags.has('--turbo');
if(turbo)assert(demo,'--turbo requires --recorded');
const suffix=rect?'-413':'';
const output=path(demo?(ledger?'ledger':'recorded')+(rect?'-413':'')+(turbo?'-turbo':'')+'.json':(trace?'traced':'chrome')+suffix+'.jsonl');
const indices=demo?[0]:process.env.BI_INDICES?process.env.BI_INDICES.split(',').map(Number):
  all?[14,2,12,33,...suite.cases.map((x,i)=>i).filter(i=>![14,2,12,33].includes(i))]:[14];
const versions=demo?['r12']:process.env.BI_VERSIONS?.split(',')||['r13','r12','v1'];
const previous=new Set();
if(flags.has('--resume')&&existsSync(output)&&!demo)for(const line of readFileSync(output,'utf8').split('\n').filter(Boolean)){
  const row=JSON.parse(line);
  previous.add(row.index+' '+row.version);
}else if(!preview&&!demo)writeFileSync(output,'');
await launch(async(page,origin,browser)=>{
  await page.goto(origin+'/empty');
  if(progress)page.on('console',m=>console.error(m.text().slice(0,500)));
  if(ledger){
    const folder=resolve(process.env.BI_ORIG,'data/provenance_samples/trial_14');
    await page.evaluate(()=>{const x=document.createElement('input');x.type='file';x.webkitdirectory=true;document.body.append(x)});
    await page.locator('input').setInputFiles(folder);
  }
  const info=await page.evaluate(async boot=>{
    if(boot.ledger)boot.files=Array.from(document.querySelector('input').files);
    const worker=new Worker('/tools-bi/worker.mjs',{type:'module'});
    globalThis.submit=data=>new Promise((resolve,reject)=>{
      worker.onerror=ev=>reject(Error(ev.message));
      worker.onmessage=({data})=>{
        if(data.progress){console.log(JSON.stringify(data.progress));return}
        if(data.error)reject(Error(data.error));else resolve(data);
      };
      worker.postMessage(data);
    });
    return (await submit(boot)).info;
  },{trial:demo,ledger,rect,turbo,reset,scalar:flags.has('--scalar')});
  console.log(JSON.stringify({browser,...info}));
  if(previous.size){
    const old=JSON.parse(readFileSync(path((trace?'trace-version':'engine-version')+suffix+'.json'),'utf8'));
    const version=info.versions;
    assert(old.browser===browser&&old.solver===info.solver&&old.samples===info.samples&&!!old.rect===rect);
    for(const key of Object.keys(old.versions))assert.equal(old.versions[key],version[key],key);
  }
  if(!demo&&!preview)writeFileSync(path((trace?'trace-version':'engine-version')+suffix+'.json'),JSON.stringify({browser,...info},null,2)+'\n');
  for(const index of indices)for(const version of versions){
    if(previous.has(index+' '+version))continue;
    const start=performance.now();
    const data=await page.evaluate(params=>submit(params),{config:{index,version},trace,
      verbose:progress,capture:preview||!!process.env.BI_CAPTURE,firstOnly:preview,single:flags.has('--single')});
    const {result:r,rows,evidence,visual}=data;
    if(visual)writeFileSync(resolve(process.env.BI_CAPTURE||dir,index+'-'+version+'.png'),Buffer.from(visual,'base64'));
    if(reset){
      assert.equal(data.reset.length,20);
      writeFileSync(resolve(process.env.BI_CAPTURE,index+'-reset.json'),JSON.stringify(data.reset));
    }
    if(preview){console.log('RGB',index,version,evidence.geoms);continue}
    if(demo){
      writeFileSync(output,JSON.stringify({browser,...info,result:r,rows,evidence},null,2)+'\n');
      console.log('Recorded',JSON.stringify(r).slice(0,620));continue;
    }
    assert.equal(r.version,version);assert.equal(r.seed,suite.cases[index].seed);
    const entry={index,version,label:suite.cases[index].label,...r,...trace&&{evidence}};
    appendFileSync(output,JSON.stringify(entry)+'\n');
    console.log(index,version,r.passed,r.unsafe,r.steps,r.sim_steps,r.error||r.metrics.lid_deg.toFixed(4),
      r.terminal_reason||'',((performance.now()-start)/1000).toFixed(1)+' s');
    if(trace&&flags.has('--single'))assert.equal(evidence.single,1);
  }
});
