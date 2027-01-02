import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pins,methods,revision} from '../../docs/lab/kori-blocks/engine.js';

const [dir,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const oracle=JSON.parse(await readFile(resolve(dir,'oracle.json'),'utf8'));
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
  await page.route('**/tower-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>IPC</title>'}));
  await page.goto(new URL('tower-test',base).href);
  const ids=await page.evaluate(async()=>{
    const worker=new Worker('./lab/kori-blocks/worker.js',{type:'module'});
    window.request=id=>new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.type==='error'?reject(Error(data.reason)):resolve(data);
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage({id,seq:id});
    });
    return (await request(0)).choices.map(x=>x[0]);
  });
  if(ids.length!==88)throw Error('Expected 88 cases');
  const totals={},runs=[],lines=new Set(),hash=createHash('sha256');
  let count=0,states=0,actions=0,solutions=0;
  for(const i of ids){
    const {trial}=await page.evaluate(i=>request(i),i);
    for(const k of methods){
      const r=trial.metrics[k],events=trial.runs[k];
      const ref=oracle[i+':'+k]||[],witness=[];
      const m=totals[k]??={solved:0,optima:0,work:0,moves:0};
      m.solved+=r.win;m.optima+=Number(r.macros===r.opt);m.work+=r.work;m.moves+=Math.max(r.macros,0);
      for(const e of events){
        lines.add(e.line);
        if(e.stack[0]!=='bench')throw Error('stack');
        if(e.line===91||e.line===92)witness.push(e.value);
        if(e.state.length!==r.n||e.state.some((x,i)=>x===i||x< -1||x>=r.n))throw Error('invalid relation');
        const taken=e.state.filter(x=>x>=0);
        if(new Set(taken).size!==taken.length)throw Error('occupied twice');
        states++;
      }
      if(JSON.stringify(ref)!==JSON.stringify(witness)||Boolean(r.win)!==!!ref.length)throw Error(i+' '+k+' plan');
      hash.update(JSON.stringify([i,k,witness])+'\n');
      actions+=witness.length;solutions+=r.win;count++;
      runs.push([i,k,r.win,r.work,r.macros,r.opt,events.length]);
    }
    if(count%60===0)console.log(count,states,actions);
  }
  if(count!==528||solutions!==466||Object.keys(oracle).length!==solutions||actions!==40864)throw Error('incomplete');
  const result={revision,pins,ipc:'cf19edf7c53d1540ddbb396c642595e0926ee552',
    native:execFileSync(process.env.PYTHON||'python3',['--version'],{encoding:'utf8'}).trim(),chrome:browser.version(),
    cases:ids.length,count,solutions,states,actions,totals,traceLines:[...lines].sort((a,b)=>a-b),
    witnessDigest:hash.digest('hex'),exactPublishedMetrics:count,exactNativeWitnesses:solutions,
    checks:['input facts and goal labels','all scores except CPU time','single block per support',
      'legal actions and clear supports','exact order and names of all primitive actions','final single tower','per-instance lower bound'],
    format:'instance, method, solved, work, moves (-1 if unsolved), optimal moves, trace length',runs};
  await writeFile(new URL('verified.json',import.meta.url),JSON.stringify(result)+'\n');
  console.log(count,states,actions,totals,result.traceLines);
}finally{await browser.close()}
