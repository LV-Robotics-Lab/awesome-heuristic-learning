import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './harness.mjs';

const out=process.env.MASKLESS_REFERENCE;
if(!out)throw Error('Set MASKLESS_REFERENCE to the native.py output directory');
const clips=['rink-kernel','rink-refine','chair-kernel','chair-refine'];
const limit=process.argv.includes('--quick')?1:59;
const {page,origin,browser,errors,close}=await launch();
try{
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  await page.goto(origin+'/__maskless__.html');
  const result=await page.evaluate(async({clips,limit})=>new Promise((ok,fail)=>{
    const runner=new Worker('/__maskless__.mjs',{type:'module'});
    const results={};
    runner.onerror=e=>fail(Error(e.message));
    runner.onmessage=({data:e})=>{
      if(e.type==='error')fail(Error(e.message));
      if(e.type==='versions'){results.versions=e.versions;console.log(JSON.stringify(e.versions))}
      if(e.type==='run'){
        results[e.key]=e;console.log(e.key+' '+JSON.stringify(e.stats));
      }
      if(e.type==='done'){runner.terminate();ok(results)}
    };
    runner.postMessage({clips,limit});
  }),{clips,limit});
  if(errors.length)throw Error(errors.join('\n'));
  result.chrome=browser.version();
  if(limit===59)writeFileSync(resolve(out,'browser.json'),JSON.stringify(result));
  for(const key of clips){
    const {max,different}=result[key].stats;
    if(max>1e-5||different!==0)throw Error(key+' exceeds tolerance');
  }
}finally{await close()}
