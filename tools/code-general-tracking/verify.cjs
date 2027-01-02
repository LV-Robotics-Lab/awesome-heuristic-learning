// Run with Playwright and local sources, or against the public page without a mirror.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=process.argv[2],base=process.argv[3]||'http://127.0.0.1:4325/';
const load=f=>JSON.parse(fs.readFileSync(path.join(dir,f+'.json')));
const payload=['../../docs/lab/code-general-tracking/trace.py.txt','probe.py']
  .map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n');

function compare(a,b){
  const max=[0,0,0],when=[0,0,0];
  assert.equal(a.length,400);
  for(let i=0;i<a.length;i++)for(let p=0;p<3;p++){
    const q=a[i][p];assert.equal(q.length,[36,35,29][p]);
    for(let j=0;j<q.length;j++){
      const d=Math.abs(q[j]-b[i][p][j]);
      if(d>max[p]){max[p]=d;when[p]=i+1}
    }
  }
  return {pose:max[0],velocity:max[1],targetRad:max[2],targetStep:when[2]};
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    const url=new URL('lab/code-general-tracking/',base);
    await page.goto(new URL('pins.js',url).href);
    page.on('console',e=>console.log(e.text().slice(-128)));
    const result=await page.evaluate(({src,script})=>{
      const js=`import {init} from '${src}';
        try{
          const {py}=await init(new AbortController().signal);
          const raw=py.runPython(${JSON.stringify(script)});
          postMessage({value:JSON.parse(raw)});
        }catch(e){postMessage({error:e.stack||String(e)})}`;
      return new Promise((resolve,reject)=>{
        const worker=new Worker(URL.createObjectURL(new Blob([js],{type:'text/javascript'})),{type:'module'});
        worker.onerror=e=>reject(Error(e.message));
        worker.onmessage=e=>{worker.terminate();resolve(e.data)};
      });
    },{src:new URL('runtime.js',url).href,script:payload});
    if(result.error)throw Error(result.error);
    const chrome=result.value;
    fs.writeFileSync(path.join(dir,'chrome.json'),JSON.stringify(chrome));
    const native=load('native'),strict=load('strict');
    const report={
      source:'https://github.com/wangjingbo1219/Code-General-Tracking/tree/'+
        fs.readFileSync(path.resolve(__dirname,'../../docs/lab/code-general-tracking/pins.js'),'utf8').match(/[a-f0-9]{40}/)[0],
      backend:browser.version(),durationSeconds:8,dtSeconds:.02,steps:400,worldSubsteps:4000,
      addedMassKg:2,controlValuesPerRun:11600,unchangedWithTrace:chrome.traceUnchanged&&native.traceUnchanged&&strict.traceUnchanged
    };
    for(const [key,added] of [['example',0],['lateral',.15]]){
      const [c,n,s]=[chrome[key],native[key],strict[key]];
      report[key]={extraLateralVelocity:added,chrome:c.summary,native:n.summary,strict:s.summary,
        vsNative:compare(c.rows,n.rows),vsStrict:compare(c.rows,s.rows)};
    }
    console.log(report.example.vsStrict);
    if(process.argv.includes('--write'))fs.writeFileSync(path.join(__dirname,'verified.json'),JSON.stringify(report,null,2)+'\n');
    assert.equal(report.unchangedWithTrace,true);
    assert(report.example.chrome.worstAxisMm<2);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
