import {launch} from './harness.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';


const [directory,filter]=process.argv.slice(2);
if(!directory)throw Error('Expected capture directory');
mkdirSync(directory,{recursive:true});
const {page,origin,errors,browser,close}=await launch();
const report={chrome:browser.version(),runs:[]};
try{
  await page.goto(origin+'/__evo__.html');
  const starts=await page.evaluate(async()=>(await import('/lab/evojepa/trials.js')).starts);
  for(const revision of ['v2','v1']){
    for(const [task,trials] of Object.entries(starts)){
      for(const [index,seed] of trials){
        const key=revision+'-'+seed;
        if(filter&&!key.startsWith(filter))continue;
        const options={revision,task,index,seed};
        const record=await page.evaluate(opts=>new Promise((resolve,reject)=>{
          const worker=new Worker('/__evo__.mjs',{type:'module'});
          const timer=setTimeout(()=>{worker.terminate();reject(Error('Worker timed out'))},90000);
          worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(Error(e.message))};
          worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();resolve(data)};
          worker.postMessage(opts);
        }),options);
        if(record.error)throw Error(JSON.stringify(record));
        for(const [k,tag] of ['commands','0','1'].entries())
          writeFileSync(join(directory,key+'-'+tag+'.gz'),Buffer.from(record.capture[k],'base64'));
        delete record.capture;
        report.runs.push(record);
        writeFileSync(join(directory,'browser.json'),JSON.stringify(report,null,2)+'\n');
        console.log(key,task,index,record.result.ok,record.result.xy_mm,record.result.rotation_deg);
      }
    }
  }
  if(!report.runs.length||errors.length)throw Error('No tests or errors '+errors);
}finally{await close()}
