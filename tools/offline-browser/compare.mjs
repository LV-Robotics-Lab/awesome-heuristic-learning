// Compare three independent executions. The expected records stay in Node
// and are never sent to the program, iframe or Python worker.
import {resolve} from 'node:path';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {isDeepStrictEqual as same} from 'node:util';
import {launch} from './server.mjs';
import {commit,pins,planPath,variants} from '../../docs/lab/offline-browser/sources.js';

const [src,nativeFile,output]=process.argv.slice(2);
if(!nativeFile)throw Error('node compare.mjs <records/browser> <native.jsonl> [browser.json]');
const work=resolve(src);
const read=path=>readFileSync(path,'utf8');
const parseLog=path=>read(path).trim().split(/\n/).map(s=>JSON.parse(s));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const [path,digest] of Object.entries(pins))assert.equal(sha(readFileSync(resolve(work,path))),digest,path);
const plan=JSON.parse(read(resolve(work,planPath)));
const stages={baseline:'02',before_compaction:'03',frozen:'frozen'};
const selected=(process.env.HCU_STAGES||'baseline,before_compaction,frozen').split(',');
const seeds=process.env.HCU_SEEDS?.split(',').map(Number);
const native=nativeFile==='-'?null:parseLog(resolve(nativeFile));
if(native)assert.equal(native.length,288);
const metrics=['spec','task','answer','events','downloads','error','actions','moves','commands'];
const verdicts=metrics.slice(0,6);
const group=names=>Object.fromEntries(names.map(k=>[k,[]]));
const comparisons={};
let version,environment;
const pathsByTrial=[];
const sourceFor=key=>resolve(work,'evidence/holdout/'+key);
const summary={commit,pairing:'seed, variant',native:native?.[0].versions,comparisons};
async function entry({seed,stage,prefix,debug}){
  const driver=window.hcu,root=document.querySelector('main');
  const m=await driver.reset(seed,stage,prefix);
  const {task,spec}=m,moves=[],views=[],packets=[],scans=[];
  const {frame}=driver.page;
  if(root.childElementCount!==1||frame.contentDocument!==null||
     frame.sandbox.value!=='allow-scripts allow-forms'||frame.src!=='')throw Error('Isolation check failed');
  const canonical=a=>JSON.stringify(a,(_,obj)=>obj&&typeof obj==='object'&&!Array.isArray(obj)?
    Object.fromEntries(Object.keys(obj).sort().map(k=>[k,obj[k]])):obj);
  const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
  async function mask(png){
    const img=new Image();
    img.src='data:image/png;base64,'+png;await img.decode();
    const c=document.createElement('canvas');
    c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const data=ctx.getImageData(0,0,c.width,c.height).data;
    const match=new Uint8Array(c.width*c.height),rgb=new Uint8Array(match.length*3);
    const color=parseInt(task.color.slice(1),16);
    let count=0;
    for(let i=0;i<match.length;i++){
      const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
      rgb[i*3]=r;rgb[i*3+1]=g;rgb[i*3+2]=b;
      if((r<<16|g<<8|b)===color){match[i]=1;count++}
    }
    return {size:[c.width,c.height],count,maskSHA256:await digest(match),rgbSHA256:await digest(rgb)};
  }
  function check(condition,msg){
    if(!condition)throw Error(stage+' '+seed+' '+msg);
  }
  let e,board=null,surface='',sourceCalls=0,markers=0,request=null;
  for(let n=0;n<73;n++){
    e=n?await driver.next():m;
    const source=driver.files[e.file].split('\n');
    check(source[e.pos-1]?.trim(),'Source location '+e.file+' '+e.pos);
    check(e.lines.every(n=>source[n-1]?.trim()),'Trace addresses');
    check(e.state.html&&e.state.html.indexOf('<script')<0,'Snapshot containment');
    packets.push([e.op,e.pos,e.owner,e.action]);markers+=e.lines.length;
    if(e.args){
      moves.push([e.op,...e.args]);
      check(e.owner.endsWith('UI.'+e.op)&&source[e.pos-1].includes('ui.'+e.op+'('),'Actual operation line '+JSON.stringify(packets.at(-1)));
      check(e.calls.some(x=>x.path===e.owner),'Call path');
      if(e.op==='view'){
        views.push(canonical(e.result));
        request=e.result;
        check(sameIDs(e.state.controls,request.controls),'Control visibility');
      }
      if(e.op==='canvas'){scans.push(e.result);surface=e.surface}
      if(['fill','select','click'].includes(e.op)){
        const k=request.controls.find(c=>c.ref===e.args[0]);
        check(k&&!k.disabled&&e.before&&e.anchor.name===k.name,'Control '+JSON.stringify([k,e.anchor]));
      }
      if(e.op==='tap'){
        check(e.before&&e.scan.best>0&&sameIDs(e.scan.point,e.args,true),'Tap');
      }
      sourceCalls++;
    }
    check(e.action===moves.length,'Action count');
    if(e.last)break;
  }
  check(e?.op==='grade'&&packets.at(-2)[0]==='finish','Grade after return');
  const files=[];
  for(const f of e.state.files)files.push(await digest(Uint8Array.from(atob(f.data),x=>x.charCodeAt(0))));
  if(scans.length){
    check(scans.length===1,'Board count');
    board=await mask(scans[0]);
    check(e.scan.rgbSHA256===board.rgbSHA256,'PNG and Pillow disagree');
  }
  const signatures=[];
  for(const text of views)signatures.push(await digest(new TextEncoder().encode(text)));
  return {spec,task,answer:e.answer,events:e.events,downloads:e.downloads,error:e.error,actions:e.action,moves,
    views:signatures,files,board,surface,markers,packets,sourceCalls,last_view:e.last_view??null,
    ...(debug?{observed:views.map(s=>JSON.parse(s))}:{})};
  function sameIDs(a,b,direct=false){
    return a.length===b.length&&a.every((x,i)=>direct?x===b[i]:x.ref===b[i].ref&&x.name===b[i].name&&x.disabled===b[i].disabled);
  }
}

const prepared=a=>{
  const {moves}=a;
  let i=0;
  const beforeAction=[],dispatchViews=[];
  if(a.views)for(const [j,op] of moves.entries())if(op[0]==='view'){
    if(!['wait','view'].includes(moves[j+1]?.[0])){
      beforeAction.push(a.views[i]);
      if(j+1<moves.length)dispatchViews.push(a.views[i]);
    }
    i++;
  }
  return {...a,last_view:a.last_view??null,beforeAction,dispatchViews,commands:moves.filter(([op])=>!['wait','view'].includes(op)),
    rgb:a.board?.rgbSHA256??null,mask:a.board?.maskSHA256??null};
};
function compare(trial,reference,fields,diff){
  for(const key of fields)if(!same(trial[key],reference[key]))diff[key].push(trial.spec.seed);
}

await launch(work,async(page,origin,chrome)=>{
  version=chrome;
  await page.goto(origin+'/empty');
  environment=await page.evaluate(async()=>{
    const {session}=await import('/lab/offline-browser/session.js');
    window.hcu=await session({host:document.querySelector('main'),signal:new AbortController().signal});
    const {python,pillow,jspi}=window.hcu.info;
    return {python,pillow,jspi};
  });
  summary.browser={chrome,...environment,path:environment.jspi&&!process.env.HCU_PREFIX?'JSPI':'prefix'};
  console.error(summary.browser);
  for(const name of selected){
    const stage=stages[name],base=sourceFor(name);
    assert(stage,'Unknown version '+name);
    const release=parseLog(resolve(base,'trials.jsonl')),score=JSON.parse(read(resolve(base,'score.json')));
    const audit=native?.filter(r=>r.stage===name);
    assert.equal(score.policy_sha256,pins[variants[stage]]);
    assert.deepEqual(release.map(r=>r.spec),plan);
    if(native)assert.deepEqual(audit.map(r=>r.spec),plan);
    const special=['views','beforeAction','dispatchViews','files','rgb','mask','last_view'];
    const res=comparisons[name]={
      release:{chromium:score.chromium,passes:score.passed,actions:score.actions},
      source:variants[stage],sourceHash:pins[variants[stage]],
      trials:0,passes:0,actions:0,checkedCalls:0,observations:0,actionInputs:0,files:0,boards:{},failures:[],
      passedByKind:{ticket:0,lookup:0,export:0,tap:0},passedMissing:0,passedRemix:0,
      versusRelease:group(metrics),versusNative:audit?group([...metrics,...special]):undefined,rows:[]
    };
    let rawCount=0,nativeActions=0;
    for(const [i,spec] of plan.entries()){
      if(seeds&&!seeds.includes(spec.seed))continue;
      const a=prepared(await page.evaluate(entry,{seed:spec.seed,stage,prefix:!!process.env.HCU_PREFIX,debug:!!process.env.HCU_DIAG}));
      const published=prepared(release[i]),b=audit&&prepared(audit[i]);
      if(process.env.HCU_LOGFILE)appendFileSync(process.env.HCU_LOGFILE,JSON.stringify({name,...a})+'\n');
      assert.deepEqual(a.spec,spec);
      compare(a,published,metrics,res.versusRelease);
      if(b){compare(a,b,[...metrics,...special],res.versusNative);nativeActions+=b.actions}
      res.trials++;
      if(!a.error){
        res.passes++;res.passedByKind[spec.kind]++;
        if(spec.missing)res.passedMissing++;
        if(spec.remix)res.passedRemix++;
      }else res.failures.push(spec.seed);
      res.actions+=a.actions;res.checkedCalls+=a.sourceCalls;res.observations+=a.views.length;res.actionInputs+=a.dispatchViews.length;
      res.files+=a.files.length;
      if(a.surface)res.boards[a.surface]=(res.boards[a.surface]||0)+1;
      const signature=sha(JSON.stringify(verdicts.map(k=>a[k])));
      const row={seed:spec.seed,kind:spec.kind,success:!a.error,actions:a.actions,published:published.actions,
        native:b?.actions,result:signature};
      res.rows.push(row);
      pathsByTrial.push([stage,spec.seed,a.packets]);rawCount+=a.markers;
      if(res.trials%16===0||seeds)console.error(name,res.trials,'seed',spec.seed,'passed',res.passes);
    }
    if(!res.trials)throw Error('No matching seeds');
    res.outerLineRecords=rawCount;
    if(audit)res.nativeActions=nativeActions;
    for(const [k,v] of Object.entries({published:res.versusRelease,native:res.versusNative})){
      if(v)console.error(name,k,Object.fromEntries(Object.entries(v).map(([f,list])=>[f,list.length])));
    }
  }
  await page.evaluate(()=>window.hcu.close());
});
summary.traceHash=sha(JSON.stringify(pathsByTrial));
const result=JSON.stringify(summary,null,2)+'\n';
if(output)writeFileSync(output,result);
else process.stdout.write(result);
for(const record of Object.values(comparisons)){
  assert.equal(record.actions,record.checkedCalls);
  for(const diff of [record.versusRelease,record.versusNative].filter(Boolean)){
    for(const field of verdicts)assert.deepEqual(diff[field],[],field);
  }
}
