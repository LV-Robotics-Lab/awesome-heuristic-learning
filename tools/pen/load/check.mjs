// Run the gallery implementation without its renderer, once per mass, schedule and release.
// Use a localhost root with Playwright, or "node" for a file-based WASM comparison.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const [url='http://127.0.0.1:4291/',count='64',start='0']=process.argv.slice(2);
const n=Number(count),first=23660000+Number(start);
if(!(n>0&&first>=23660000&&first+n<=23660064))throw Error('Select a range from 0 to 63');
async function evaluate(seed){
  const sim=globalThis.trial;
  sim.reset(seed);
  if(sim.lines.length!==sim.guide.notes.length)throw Error('Guide alignment');
  const bytes=new DataView(new ArrayBuffer(3000*22*8));
  for(let i=0;i<3000;i++){
    const it=sim.tick();
    let r=it.next();
    while(!r.done){
      if(!sim.lines[r.value.line])throw Error('Trace outside program');
      r=it.next();
    }
    if(!!r.value!==(i===2999))throw Error('Unexpected trial duration');
    for(let j=0;j<22;j++)bytes.setFloat64((22*i+j)*8,sim.data.ctrl[2*j],true);
  }
  const digest=await crypto.subtle.digest('SHA-256',bytes.buffer);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  const {blend,touch,ground,net,passed,median}=sim.detail().load;
  return [seed,Number(blend),hash,touch,ground,net,Number(passed),median,Number(sim.mj.accelerated)];
}
let browser,page;
if(url==='node'){
  globalThis.fetch=async path=>new Response(readFileSync(path));
}else{
  const {chromium}=createRequire(import.meta.url)('playwright');
  browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
}
console.log('grams,mode,seed,blend,commands_sha256,touch,ground,turns,passed,median,fma');
try{
  for(const mode of ['slow','smooth','record','sensor'])for(const mass of [17.5,35,70]){
    const options={mass,mode};
    const accelerate=!process.env.SCALAR;
    if(browser){
      page=await browser.newPage();
      await page.goto(new URL('lab/pen/load/guide.js',url).href);
      await page.evaluate(async({options,accelerate})=>{
        const module=await import('./index.js');
        globalThis.trial=await module.load({zh:false,signal:new AbortController().signal,options,accelerate});
      },{options,accelerate});
    }else{
      const module=await import('../../../docs/lab/pen/load/index.js');
      globalThis.trial=await module.load({zh:false,signal:new AbortController().signal,options,accelerate});
    }
    for(let seed=first;seed<first+n;seed++){
      const data=await (page?page.evaluate(evaluate,seed):evaluate(seed));
      console.log([mass,mode,...data].join(','));
    }
    if(page)await page.close();
  }
}finally{await browser?.close()}
