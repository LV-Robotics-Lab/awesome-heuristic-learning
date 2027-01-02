// Run ordinary and fresh layouts in the same local Python + Wasm runtime as the UI.
// This page receives no desired outcomes, native telemetry or recorded actions.
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync,existsSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {gzipSync}=require('node:zlib');
const dir=resolve(process.argv[2]),base=process.env.BASE_URL||'http://127.0.0.1:4377/';
mkdirSync(dir,{recursive:true});
const targets=process.argv.slice(3);
if(!targets.length){
  for(let layout=10;layout<50;layout++){
    for(const v of [990,994])targets.push('matched-'+layout+'-'+v);
    targets.push('fresh-'+layout+'-990');
  }
  targets.push('matched-15-990-native','matched-15-994-native');
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--renderer-process-limit=1','--num-raster-threads=1']});
 try{
   const p=await browser.newPage();
   await p.route(/https:\/\/.*/,r=>r.abort());
   await p.goto(base+'lab/kilobyte-libero/files.js');
   const versions=await p.evaluate(async()=>{const {init}=await import('./runtime.js');window.agent=await init(true);return window.agent.versions});
   for(const name of targets){
     const filename=join(dir,name+'.json.gz');
     if(process.env.RESUME&&existsSync(filename))continue;
     const [set,j,v,override]=name.split('-'),layout=+j,version=+v,original=override!=='native';
     const data=await p.evaluate(async c=>{
       const item=window.agent.start(c);
       const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',item.image)),n=>n.toString(16).padStart(2,'0')).join('');
       let last,calls=[];
       for(let i=0;i<520;i++){
         const {row}=window.agent.step();
         if(row.k!==i||row.calls['step:106']?.step!==25||row.calls['step:102']?.run_controller!==25||
           row.calls['f:7']?.exp!==6||row.calls['f:11']?.where!==1)throw Error('Unexpected call sequence at tick '+i);
         if(i===0)calls=row.calls;
         last=row;
       }
       return {hash,bytes:item.table.length,last,calls,observed:window.agent.readback()};
     },{layout,version,set,original});
     writeFileSync(filename,gzipSync(JSON.stringify({versions,chrome:browser.version(),...data})));
     console.log(name,data.last.passed,data.last.held,data.last.ref[2].toFixed(5),data.last.angle.toFixed(3));
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
