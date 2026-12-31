// Compare with fresh runs of the upstream harness on the same machine. No
// reference inputs, trajectories or labels are transmitted to the webpage.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder,...args]=process.argv.slice(2);
if(!base||!folder)throw Error('check.mjs http://127.0.0.1:PORT/ /path/to/native-records [key …]');
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base))throw Error('Use a loopback HTTP server');
const audit=readFileSync(new URL('./audit.py',import.meta.url),'utf8');
const all=(name,count,extra='')=>Array.from({length:count},(_,i)=>name+'-'+i+extra);
const keys=args.length?args:[...all('swap',20),...all('stack',24),...all('swap',20,'-0.15'),...all('stack',4,'-5')];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--no-first-run']});
function compare(name,n,b,frame,trace){
  assert.equal(b.mode,n.mode);assert.equal(b.seed,n.seed);assert.equal(b.param,n.param);
  assert.equal(n.versions.mujoco,b.versions.mujoco);assert.equal(n.stride,b.stride);
  b.trajectorySha256=createHash('sha256').update(trace).digest('hex');
  const first=inflateSync(readFileSync(join(folder,name+'.bgr')));
  assert.equal(first.length,frame.length);assert.equal(first.length,1280*720*3);
  let sum=0,max=0,same=0,close=0;
  for(let i=0;i<first.length;i+=3){
    let d=0;
    for(let k=0;k<3;k++){const v=Math.abs(frame[i+k]-first[i+k]);d=Math.max(d,v);sum+=v}
    if(!d)same++;if(d<=1)close++;max=Math.max(max,d);
  }
  const native=readFileSync(join(folder,name+'.f64')),stride=n.stride;
  assert.equal(trace.length,b.count*stride*8);assert.equal(native.length,n.count*stride*8);
  assert.equal(n.frames[0][0],'top');assert.equal(b.frames[0][0],'top');
  const end=Math.min(n.count,b.count),prefix=Math.min(n.frames[0][2],b.frames[0][2]);
  let worst=0,drive=0,pre=0,preDrive=0,div=null,shift=null,pose=0;
  for(let i=0;i<end;i++){
    const k=i*stride;
    const diff=j=>Math.abs(native.readDoubleLE((k+j)*8)-trace.readDoubleLE((k+j)*8));
    if(diff(0)>1e-8&&shift===null)shift=i+1;
    for(let j=1;j<stride;j++){
      const delta=diff(j);assert(Number.isFinite(delta));
      if(j<=6){
        drive=Math.max(drive,delta);
        if(i<prefix)preDrive=Math.max(preDrive,delta);
        if(delta>1e-6&&div===null)div=i+1;
      }else{
        worst=Math.max(worst,delta);
        if(j<13)pose=Math.max(pose,delta);
        if(i<prefix)pre=Math.max(pre,delta);
      }
    }
  }
  const values=x=>x.results.map(r=>Boolean(r.ok));
  return {firstImage:{mae:sum/first.length,max,same,close,total:first.length/3},
    controls:{firstImageTick:[n.frames[0][2],b.frames[0][2]],beforeFirstCameraTicks:prefix,
      preQpos:pre,preCtrl:preDrive,firstCtrlOver1eMinus6Rad:div,pairedTicks:end,firstTimeShift:shift,
      maxCtrl:drive,maxArm:pose,maxQpos:worst},native:values(n),browser:values(b)};
}
async function open(){
  const page=await browser.newPage();
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base)return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>SO-101 benchmark</title>'});
    if(url.startsWith(base+'lab/'))return r.continue();
    return r.abort();
  });
  await page.goto(base);
  await page.evaluate(async code=>{
    const {install}=await import('./lab/so101/runtime.js');
    const {py,mj,glue}=await install(new AbortController().signal);
    if(mj.mj_versionString()!=='3.17.0')throw Error('Wrong engine');
    py.runPython(code);
    const test=py.globals.get('run_case');
    function copy(value){
      const view=value.getBuffer('u8');
      try{return view.data.slice()}finally{view.release()}
    }
    async function encode(data){
      const bytes=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return btoa(s);
    }
    globalThis.runSO=async ({mode,seed,param})=>{
      let photo,motion;
      glue.validation=(a,b)=>{photo=copy(a);motion=copy(b)};
      try{
        const rec=JSON.parse(test(mode,seed,param??-1));
        return {rec,frame:await encode(photo),trace:await encode(motion)};
      }finally{glue.clear();delete glue.validation}
    };
  },audit);
  return page;
}
let page;
try{
  let loaded=0;
  console.log(browser.version());
  for(const key of keys){
    const out=join(folder,key+'.chrome.json');
    if(existsSync(out)&&!process.env.REDO)continue;
    if(!page||loaded>=5){await page?.close();page=await open();loaded=0}
    const [mode,seed,option]=key.split('-');
    const param=option?Number(option):mode==='swap'?null:2;
    const now=Date.now();
    const {rec,frame,trace}=await page.evaluate(opts=>globalThis.runSO(opts),{mode,seed:Number(seed),param});
    const native=JSON.parse(readFileSync(join(folder,key+'.json')));
    const result=compare(key,native,rec,inflateSync(Buffer.from(frame,'base64')),inflateSync(Buffer.from(trace,'base64')));
    rec.versions.browser=browser.version();
    writeFileSync(out,JSON.stringify({browser:rec,delta:result})+'\n');
    console.log(key,result.native.map(Number).join(''),result.browser.map(Number).join(''),
      rec.count,rec.frames.length,result.firstImage.mae.toFixed(4),result.controls.firstCtrlOver1eMinus6Rad,((Date.now()-now)/1000).toFixed(2));
    loaded++;
  }
}finally{await browser.close()}
