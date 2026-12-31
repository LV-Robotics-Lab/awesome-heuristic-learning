const {chromium}=require('playwright'),fs=require('fs');
const [kind='plain',limit='1801']=process.argv.slice(2);
const raw=f=>fs.readFileSync(f).toString('base64');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--num-raster-threads=1','--renderer-process-limit=1']});
try{
const page=await browser.newPage();
page.on('console',m=>console.log(m.text()));
await page.route('https://planner.test/',r=>r.fulfill({body:'<!doctype html>'}));
await page.goto('https://planner.test/');
const data=await page.evaluate(async({base64,mb,shelf,num})=>{
 const decode=s=>Uint8Array.from(atob(s),s=>s.charCodeAt(0));
 let memory,count=0;
 const callbacks={
 clock_time_get:(id,prec,out)=>{new DataView(memory.buffer).setBigUint64(out,BigInt(Math.round(performance.now()*1e6)),true);return 0},
 fd_close:()=>8,fd_seek:()=>8,fd_write:()=>8,poll_oneoff:()=>52};
 const instance=new WebAssembly.Instance(new WebAssembly.Module(decode(base64)),{wasi_snapshot_preview1:callbacks,env:{cycle:()=>{count++}}});
 const lib=instance.exports;memory=lib.memory;lib._initialize();
 const i=lib.malloc(2048),o=lib.malloc(65536*56),d=lib.malloc(80),r=lib.malloc(64),hit=lib.malloc(56);
 const f32=s=>new Float32Array(decode(s).buffer), input=f32(mb),rack=f32(shelf);
 const rows=[];
 for(let idx=0;idx<num;idx++){
  if(!(idx%100))console.log(idx);
  const label=idx?'emh'[Math.floor((idx-1)/600)]+String((idx-1)%600+1).padStart(4,'0'):'rack';
  const x=idx?input.subarray((idx-1)*253,idx*253):rack;
  const n=(x.length-28)/15,p=i+112;
  new Float32Array(memory.buffer,i,x.length).set(x);
  const allowed=lib.valid(i,p,n)&&lib.valid(i+56,p,n);
  const row={id:label,allowed};
  if(allowed){
   count=0;
   const k=lib.plan(1,i,i+56,1,p,n,65536,o,d);
   const status=lib.audit(o,k,p,n,i,r,hit);
   const stats=new Float64Array(memory.buffer,d,4),[samples,length,seg,t,position,ends]=new Float64Array(memory.buffer,r,6);
   const bytes=new Uint8Array(memory.buffer,o,Math.max(0,k)*56);
   let bin='';for(const u of bytes)bin+=String.fromCharCode(u);
   const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),t=>t.toString(16).padStart(2,'0')).join('');
   Object.assign(row,{points:k,used:stats[2],result:status,samples,length,position,ends,sha256,count,bin:btoa(bin)});
   if(status!=1)console.log(label,status,k,stats[2]);
  }
  rows.push(row)
 }
 return rows;
},{base64:raw(kind+'.wasm'),mb:raw('mb.f32'),shelf:raw('case.bin'),num:Number(limit)});
fs.writeFileSync(kind+'-chrome.json',JSON.stringify(data));
console.log(data.length,data.filter(x=>x.result===1).length);
}finally{await browser.close()}
})()
