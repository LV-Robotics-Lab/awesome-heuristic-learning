// Usage: SITE=http://127.0.0.1:8080/ node tools/missfive/check.mjs UPSTREAM OUT
// OUT/native.jsonl comes from native.py. Do not place OUT under docs/.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [source,out]=process.argv.slice(2);
const root=new URL('lab/missfive/',process.env.SITE||'http://127.0.0.1:8080/');
const local=f=>new URL(f,import.meta.url);
const sources=JSON.parse(readFileSync(local('sources.json')));
const code=readFileSync(join(source,'src/five/live/five.worker.ts'),'utf8');
assert.equal(createHash('sha256').update(code).digest('hex'),sources['src/five/live/five.worker.ts']);
const body=code.split('py.runPython('+String.fromCharCode(96))[1].split(String.fromCharCode(96)+')')[0];
assert(body.includes("exec(compile(policy,'<controller>','exec'),scope)"));
let sync=execFileSync(process.execPath,[fileURLToPath(local('build.mjs')),source,'--direct'],{encoding:'utf8'});
const worker=readFileSync(local('trial.js'),'utf8');
const native=readFileSync(join(out,'native.jsonl'),'utf8').trim().split('\n').map(line=>JSON.parse(line));
const sample=process.env.SAMPLE==='1';
assert.equal(native.length,sample?500:33);
const clips=join(out,'views');
mkdirSync(clips,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const context=await browser.newContext();
  const routes=[['trial.js',worker]];
  const upstream=process.env.THREE_BUILD;
  if(upstream){
    for(const [name,sha] of [
      ['three.module.js','39285d39d35cc2200d6f702a4ecdd72289ee905fdc47efee823b3b254221e25d'],
      ['three.core.js','d1b39908842386771ba74ea324af1e0e9778f9c3667a95fb2e4bef07038519a7']]){
      const text=readFileSync(join(upstream,name),'utf8');
      assert.equal(createHash('sha256').update(text).digest('hex'),sha);
      routes.push(['upstream/'+name,text]);
    }
    for(const name of ['sensor.js','cpu.js']){
      const text=readFileSync(local('../../docs/lab/missfive/'+name),'utf8');
      routes.push(['upstream/'+name,text.replace('../vendor/three.module.min.js','./three.module.js')]);
      sync=sync.replaceAll('./'+name,'./upstream/'+name);
    }
  }
  routes.push(['synchronous.js',sync]);
  for(const [name,script] of routes){
    await context.route(new URL(name,root).href,route=>route.fulfill({contentType:'text/javascript',body:script}));
  }
  const page=await context.newPage();
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,400))});
  await page.goto(new URL('sources.js',root).href);
  await page.evaluate(script=>{
    const test=new Worker(script,{type:'module'});
    window.trial=request=>new Promise((resolve,reject)=>{
      test.onmessage=({data:{error,row,data,versions}})=>{
        if(error)return reject(Error(error));
        let encoded;
        if(data){
          let chars='';
          for(let i=0;i<data.length;i+=8192)chars+=String.fromCharCode(...data.subarray(i,i+8192));
          encoded=btoa(chars);
        }
        resolve({row,encoded,versions});
      };
      test.onerror=e=>reject(Error(e.message+' '+e.filename));
      test.postMessage(request);
    });
  },new URL('trial.js',root).href);
  const {versions}=await page.evaluate(init=>trial({init}),body);
  console.log(browser.version(),versions,'reference Three.js',upstream?'r188':'gallery');
  for(const fixture of (process.env.BACKENDS||(sample?'auto':'auto,software')).split(',')){
    const dataFile=join(out,fixture+'.jsonl');
    const offset=Number(process.env.START||0),stop=Number(process.env.STOP||native.length);
    if(!offset)writeFileSync(dataFile,'');
    else assert.equal(readFileSync(dataFile,'utf8').trim().split('\n').length,offset);
    for(let i=offset;i<stop;i++){
      const {task,shifted,seed,revision}=native[i];
      const options={task,shift:Number(shifted),layout:String(seed),revision,fixture};
      const {row,encoded}=await page.evaluate(job=>trial(job),{options,capture:true,compare:!sample});
      const {result:r}=row;
      assert.equal(row.policy_sha256,native[i].policy_sha256);
      assert.equal(r.camera_backend,fixture==='software'?'software':'webgl2');
      console.log(fixture,i,task,+shifted,seed,revision,r.ok?'pass':'miss',r.moves,r.views,r.seconds.toFixed(2));
      writeFileSync(join(clips,fixture+'-'+i+'.rgb.gz'),Buffer.from(encoded,'base64'));
      appendFileSync(dataFile,JSON.stringify(row)+'\n');
    }
  }
}finally{await browser.close()}
