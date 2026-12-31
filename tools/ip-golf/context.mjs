import {launch,site} from '../classic-golf/context.mjs';
export {launch,site};
export async function fresh(page){
  await page.evaluate(()=>{
    window.engine?.terminate();
    const worker=window.engine=new Worker('/lab/ip-golf/worker.js',{type:'module'});
    let serial=1;
    window.ask=command=>new Promise((resolve,reject)=>{
      const id=serial++;
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data})=>{
        if(data.id!==id||data.stage)return;
        if(data.error)reject(Error(data.error));else resolve(data.reply);
      };
      worker.postMessage({id,command});
    });
  });
}
export async function ask(page,q){
  return JSON.parse(await page.evaluate(async cmd=>JSON.stringify(await window.ask(cmd)),q));
}
