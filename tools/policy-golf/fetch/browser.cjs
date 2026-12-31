// NODE_PATH must include playwright. Serve the verified wheel with tools/fetch/serve.py.
const fs=require('node:fs'),pt=require('node:path');
const {chromium}=require('playwright');
const root=process.env.BASE||'http://127.0.0.1:4393/docs/';
const env=process.env;
if(!/^http:\/\/(localhost|127\.0\.0\.1):[0-9]+\/docs\/$/.test(root))throw Error('Use a local comparison server');
const driver=fs.readFileSync(pt.join(__dirname,'probe.mjs'),'utf8')+
  '\nonmessage=async e=>{try{postMessage(await probe(e.data))}catch(err){postMessage({error:String(err.stack||err)})}};';
(async()=>{
 const browser=await chromium.launch({channel:env.HP_BROWSER||'chrome',headless:true});
 try{
   const page=await browser.newPage();
   await page.route(root+'probe.mjs',route=>route.fulfill({contentType:'text/javascript',body:driver}));
   await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
   await page.goto(root+'lab/fetch/golf/pick.py.txt');
   page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))});
   const tags=process.argv.slice(2);
   for(const tag of tags.length?tags:['reach','reach30','pick','push','slide','hand']){
     const begin=Date.now(),legacy=env.LEGACY==='1',count=+(env.COUNT||500),start=+(env.START||300000);
     const options={tag,root,count,start,legacy,local:env.REMOTE!=='1'};
     const res=await page.evaluate(options=>new Promise((resolve,reject)=>{
       const file=options.root+'probe.mjs';
       const worker=new Worker(file,{type:'module'});
       const timer=setTimeout(()=>{worker.terminate();reject(Error('Comparison timed out'))},600000);
       worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(Error(e.message))};
       worker.onmessage=({data})=>{
         if(data.progress)return;
         clearTimeout(timer);worker.terminate();
         data.error?reject(Error(data.error)):resolve(data);
       };
       worker.postMessage(options);
     }),options);
     const name=tag+(legacy?'-312':'')+'.json',folder=pt.resolve(env.OUT||'browser-check');
     fs.mkdirSync(folder,{recursive:true});
     fs.writeFileSync(pt.join(folder,name),JSON.stringify(res));
     console.log(name,Date.now()-begin,res.results.length,res.results.filter(x=>x.success).length,
       'lines',res.lines.length+'/'+res.total,res.results[0].version);
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,1400));process.exitCode=1});
