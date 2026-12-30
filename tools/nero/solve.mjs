import {start,physics} from './chrome.mjs';
import {writeFileSync} from 'node:fs';
const [base='http://127.0.0.1:4216/',key='impact',path]=process.argv.slice(2);
const browser=await start();
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(String(e).slice(-1536)));
  page.on('console',m=>console.log(m.text().slice(0,500)));
  await page.route('**/nero-check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(base+'nero-check.html');
  const out=await page.evaluate(async({loader,key})=>{
    const {world}=await import('./lab/nero/world.js');
    const {loadPolicy,bind}=await import('./lab/nero/controller.js');
    const signal=new AbortController().signal;
    const [policy,sim]=await Promise.all([loadPolicy(signal),
      (0,eval)('('+loader+')')().then(mj=>world(mj,key,signal).then(sim=>[mj,sim]))]);
    const [mj,s]=sim,app=bind(mj,s,policy);
    app.reset();
    const {audit}=await import('./lab/nero/audit.js');
    const check=audit(mj,s,app);
    const t=performance.now(),hits={},scans=[];
    for(let i=0;i<600000;i++){
      const item=app.next();
      if(!item)break;
      const [kind,v]=item;
      hits[kind]=(hits[kind]||0)+1;
      if(kind==='sense')scans.push({t:s.step,d:v});
      if(['report','phase','start_attempt'].includes(kind))
        console.log(s.step,kind,JSON.stringify(v),app.current?.name??'');
    }
    s.tick(null,check.settle()-s.step);
    const stats=check.result();
    console.log('CARRY',stats.carried,stats.total,stats.two_pad_samples);check.destroy();
    const positions=s.spec.objects.map(o=>o.body?[o.name,Array.from(s.data.xpos.slice(3*o.body,3*o.body+3))]:[o.name,null]);
    const result={key,stats,elapsed:(performance.now()-t)/1e3,steps:s.step,scans,hits,events:app.events,positions};
    app.destroy();s.destroy();
    return result;
  },{loader:physics.toString(),key});
  console.log(out.key,out.elapsed,out.steps,out.hits,out.positions);
  if(path)writeFileSync(path+'/web-'+key+'.json',JSON.stringify(out,null,2)+'\n');
}finally{await browser.close()}
