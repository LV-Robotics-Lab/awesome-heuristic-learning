// Test the same worker engine as the reader. No author choices or verdicts enter the browser.
import {createRequire} from 'node:module';
import {existsSync,readFileSync,appendFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [base='http://127.0.0.1:4176/',dest='chrome.csv',...pick]=process.argv.slice(2);
const header='seed,i,angle,ok0,last0,count0,steps0,ok1,last1,count1,steps1,fma';
const done=new Set();
if(existsSync(dest)){
  const [first,...rows]=readFileSync(dest,'utf8').trim().split(/\r?\n/);
  if(first!==header||rows.some(r=>r.split(',').length!==12))throw Error('Unexpected output file');
  for(const row of rows)done.add(+row.split(',')[0]);
}else appendFileSync(dest,header+'\n');
const ids=pick.length?pick.map(Number):[50006,...Array.from({length:1000},(_,i)=>36000+i),
    ...Array.from({length:256},(_,i)=>65000+2*(i%128)+Math.floor(i/128))];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url=new URL('lab/domino/engine.js',base).href;
  await page.goto(url);
  await page.evaluate(async url=>{
    const code=`import {init} from ${JSON.stringify(url)};
    let runner;
    self.onmessage=async({data:seed})=>{
      try{
        if(!runner)runner=await init(new AbortController().signal);
        self.postMessage(seed==null?{ready:true}:await runner.check({seed}));
      }catch(e){self.postMessage({error:String(e.stack||e)})}
    };`;
    const w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})),{type:'module'});
    window.trial=seed=>new Promise((ok,fail)=>{
      const t=setTimeout(()=>fail(Error('No worker response')),90000);
      w.onerror=e=>{clearTimeout(t);fail(Error(e.message||'Worker failed'))};
      w.onmessage=({data})=>{clearTimeout(t);data.error?fail(Error(data.error)):ok(data)};
      w.postMessage(seed);
    });
    await window.trial(null);
  },url);
  console.log('Chrome',browser.version(), 'ready');
  for(const seed of ids){
    if(done.has(seed))continue;
    const r=await page.evaluate(x=>window.trial(x),seed);
    if(r.seed!==seed||r.pair.length!==2||r.pair.some(x=>x.length!==4))throw Error('Invalid pair');
    const row=[seed,r.i,r.angle,...r.pair.flat(),+r.accelerated].join(',');
    appendFileSync(dest,row+'\n');
    done.add(seed);
    if(pick.length||done.size%40===1)console.log(done.size,row);
  }
  if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close()}
