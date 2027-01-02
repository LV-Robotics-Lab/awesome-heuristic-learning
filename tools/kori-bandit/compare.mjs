// Serve docs/ on localhost before running. Native reference and WebAssembly
// use the same external reward stream but independent builds of the policy.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pins,names,revision,schedule,published} from '../../docs/lab/kori-bandit/engine.js';

const [dir,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const oracle=resolve(dir,'oracle');
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
const means=()=>Array.from({length:6},()=>Array(4).fill(0));
const native=means(),chrome=means();
const {cases,means:archive}=published(await readFile(new URL('../../docs/lab/kori-bandit/scores.csv',import.meta.url),'utf8'));
const pairs=[],digest=createHash('sha256');
const bad=[];
const mean=a=>names.map((_,m)=>a.slice(0,6).reduce((n,r)=>n+r[m],0)/6);
let samePublished=0,archiveWins=0,liveWins=0;

try{
  let data;
  const page=await browser.newPage();
  await page.route('**/bandit-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Bandit</title>'}));
  await page.route('**/last-native-run',r=>r.fulfill({contentType:'application/octet-stream',body:data}));
  await page.goto(new URL('bandit-test',base).href);
  await page.evaluate(async()=>{
    const {init}=await import('./lab/kori-bandit/engine.js');
    const engine=await init();
    window.run=async([p,seed,ref])=>{
      engine.start(p,seed);
      const results=engine.seek(20000).players;
      const log=engine.log();
      const hash=await crypto.subtle.digest('SHA-256',log);
      const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      const mismatch=[];
      if(ref!==actual){
        const native=new Uint32Array(await (await fetch('/last-native-run',{cache:'no-store'})).arrayBuffer());
        const browser=new Uint32Array(log.buffer);
        for(let m=0;m<4;m++){
          let first=0,count=0;
          for(let i=m*4;i<browser.length;i+=16){
            if(browser[i]!==native[i]||browser[i+1]!==native[i+1]||browser[i+2]!==native[i+2]||browser[i+3]!==native[i+3]){
              first ||= 1+(i>>4);
              count++;
            }
          }
          if(count)mismatch.push({m,first,count});
        }
      }
      return {actual,values:results.map(x=>[x.paid,x.regret,x.resets]),mismatch};
    };
  });
  for(let p=0;p<6;p++){
    for(let seed=9600;seed<9728;seed++){
      data=execFileSync(oracle,[String(p),String(seed)],{maxBuffer:1.4e6});
      if(data.length!==1280000)throw Error('Wrong length');
      const hash=createHash('sha256').update(data).digest('hex');
      const {actual,values,mismatch}=await page.evaluate(args=>window.run(args),[p,seed,hash]);
      digest.update(actual);
      if(hash!==actual)bad.push({p,seed,mismatch});
      const records=cases[p+'-'+seed];
      archiveWins+=Number(records[0].regret<records[1].regret);
      liveWins+=Number(values[0][1]<values[1][1]);
      for(let m=0;m<4;m++){
        const end=data.length-64+m*16;
        const [paid,regret,resets]=values[m];
        native[p][m]+=data.readUInt32LE(end+8)/128000;
        chrome[p][m]+=regret/128;
        const row=records[m];
        samePublished+=Number(paid===row.reward&&regret===row.regret&&resets===row.resets);
      }
      pairs.push([p,seed,...values.flat()]);
    }
    console.log('P'+p,chrome[p],bad.length);
  }
  const result={
    revision,pins,schedule,browser:browser.version(),host:process.platform+' '+process.arch,
    nativeCompiler:execFileSync(process.env.CXX||'clang++',['--version'],{encoding:'utf8'}).split('\n')[0],
    wasiSdk:(await readFile(resolve(process.env.WASI_SDK_PATH,'VERSION'),'utf8')).trim().split('\n')[0],
    policies:names,problems:[0,1,2,3,4,5],seeds:[9600,9727],horizon:20000,
    policyRuns:pairs.length*4,pullsCompared:pairs.length*80000,checks:['arm','reward','total reward','regret × 1000','resets'],
    digestOfBrowserDigests:digest.digest('hex'),different:bad,
    recordedMeanRegret:mean(archive),nativeMeanRegret:mean(native),chromeMeanRegret:mean(chrome),
    recordedByProblem:archive,chromeByProblem:chrome,nativeByProblem:native,
    recordedA2BeatsGlobal:archiveWins,chromeA2BeatsGlobal:liveWins,samePublished,
    format:'problem, seed, then (paid, regret, resets) for each listed policy in Chrome',pairs
  };
  console.log(result.recordedMeanRegret,result.chromeMeanRegret,liveWins,archiveWins,samePublished,bad.slice(0,2));
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify(result)+'\n');
  if(bad.length)throw Error(bad.length+' native/Wasm stream mismatches');
}finally{await browser.close()}
