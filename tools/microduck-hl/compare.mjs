import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const browser=await start();
try{
  const page=await browser.newPage();
  page.on('pageerror',err=>console.error(err.message));
  page.on('console',m=>console.log(m.text().slice(0,400)));
  const root=new URL('lab/microduck-hl/',process.env.BASE||'http://127.0.0.1:4325/').href;
  if(process.env.CONSTANTS)await page.route('**/night01_main/constants.bin*',r=>r.fulfill({
    headers:{'access-control-allow-origin':'*'},path:process.env.CONSTANTS,contentType:'application/octet-stream'}));
  await page.goto(root+'pin.js');
  const {spawnSync}=await import('node:child_process');
  const {strict:assert}=await import('node:assert');
  const ref=JSON.parse(readFileSync('native.json'));
  const checks={commit:ref.commit,chrome:browser.version(),results:{}};
  await page.evaluate(async root=>{
    const {download}=await import(root+'archive.js');
    const {build}=await import(root+'engine.js');
    window.engine=await build(await download(new AbortController().signal));
    window.assess=(await import(root+'judge.js')).assess;
  },root);
  const ids=Object.keys(ref.results);
  for(const [id,push] of [...ids.map(id=>[id,0]),['r000000',.9],['r000000',-.9],['r000000',0]]){
    const {js,raw,task,regions,tick100}=await page.evaluate(async({id,push})=>{
      await engine.reset(id,push);
      const y=[];let regions=0,tick100;
      for(;;){
        const r=engine.next();y.push(r.row);
        if(r.tick===100)tick100={regions:r.regions,calls:r.calls};
        if(r.regions.length)regions++;
        if(r.stop)break;
      }
      const task=engine.info.cases[id].task;
      const bytes=new Uint8Array(y[0].buffer,y[0].byteOffset,768*y.length);
      let raw='';
      for(let i=0;i<bytes.length;i+=12288)raw+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)));
      return {js:assess(y,task),raw,task,regions,tick100};
    },{id,push});
    const proc=spawnSync(process.env.PY||'python3',[process.cwd()+'/score.py',task],{
      cwd:process.env.SRC,input:Buffer.from(raw,'base64'),encoding:'utf8'});
    if(proc.status!==0)throw Error(proc.stderr);
    const py=JSON.parse(proc.stdout);
    for(const key of ['hard','errors','ticks','success','final_x','final_y',...(task==='long'?['advanced30']:[])])assert.deepEqual(js[key],py[key]);
    for(const [a,b] of [['tilt','tilt'],['slip','slip'],['brake','stop'],['steps','alternations'],['peak','peak_lateral'],['yaw95','yaw95']]){
      if(py[b]!=null)assert.ok(Math.abs(js[a]-py[b])<1e-8,a);
    }
    assert.ok(regions>0&&tick100.calls.some(c=>c.path.endsWith(' › nearest')));
    const key=id+(push?'/push'+push:'');
    if(checks.results[key])assert.equal(checks.results[key].sha256,py.sha256);
    checks.results[key]={...js,sha256:py.sha256,scorerMatches:true,regionTicks:regions};
    if(key==='r000000')checks.tick100=tick100;
    console.log(key,js.ticks,js.final_x,js.success,js.errors,js.hard);
  }
  writeFileSync('checks.json',JSON.stringify(checks,null,2)+'\n');
}finally{await browser.close()}
