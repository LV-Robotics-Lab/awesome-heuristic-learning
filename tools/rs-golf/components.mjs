// A second, uninstrumented Python check. The evaluator downloads observations
// alone. It reads the paired native references only after play() has returned.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,site} from '../mw-golf/context.mjs';

const [native,out]=process.argv.slice(2);
if(!out)throw Error('node tools/rs-golf/components.mjs native-directory output.json');
const report=JSON.parse(await readFile(new URL('./checks.json',import.meta.url)));
const files=JSON.parse(await readFile(new URL('./files.json',import.meta.url)));
const driver=`
import {fixed} from './lab/jepa2265/simulation.js';
import {loadPy312} from './lab/py312.js';
let py,evaluate;
async function prepare(){
  py=await loadPy312();
  py.runPython(\`
import numpy as np
assert np.__version__ == '1.26.4'
def evaluate(values, width):
    o = np.asarray(values.to_py(), dtype=np.float64).reshape(-1, width)
    return np.asarray([play(row.copy()) for row in o], dtype=np.float64).ravel()
\`);
  evaluate=py.globals.get('evaluate');
}
const read=async url=>new Float64Array(await (await fetch(url,{cache:'no-store'})).arrayBuffer());
function stats(){return {changed:0,components:Array(7).fill(0),max:Array(7).fill(0),sign:Array(7).fill(0)}}
let raw,clip;
onmessage=async({data:{path,digest,width}})=>{
  try{
    if(path){
      if(!py)await prepare();
      py.runPython(await fixed(new URL('./lab/rs-golf/'+path+'.txt',import.meta.url),digest));
      raw=stats();clip=stats();return postMessage({loaded:path});
    }
    const x=await read('__obs.bin'),proxy=evaluate(x,width);
    const y=proxy.toJs();proxy.destroy();
    const target=await read('__ref.bin');
    if(x.length/width*7!==y.length||y.length*2!==target.length)throw Error('Action width');
    for(let i=0;i<y.length;i+=7)for(const m of [raw,clip]){
      let changed=false;
      for(let j=0;j<7;j++){
        const value=m===raw?y[i+j]:Math.max(-1,Math.min(1,y[i+j]));
        const other=target[2*i+j+7*(m===clip)],d=Math.abs(value-other);
        if(!Number.isFinite(d))throw Error('Nonfinite output');
        if(d){m.components[j]++;m.max[j]=Math.max(m.max[j],d);changed=true}
        if(Math.sign(value)!==Math.sign(other))m.sign[j]++;
      }
      m.changed+=+changed;
    }
    postMessage({raw,clip});
  }catch(e){postMessage({error:e.stack||String(e)})}
};`;
const {browser,page,errors}=await launch();
const result={chrome:browser.version(),axes:['x','y','z','rx','ry','rz','gripper'],tasks:{}};
const run=q=>page.evaluate(q=>new Promise((ok,fail)=>{
  const w=window.testWorker??=new Worker('__components.js',{type:'module'});
  const timer=setTimeout(()=>fail(Error('Worker timeout')),90000);
  w.onmessage=({data})=>{
    clearTimeout(timer);
    if(data.error)fail(Error(data.error));
    else ok(data);
  };
  w.onerror=e=>{clearTimeout(timer);fail(Error(e.message))};w.postMessage(q);
}),q);
try{
  let obs,ref;
  await page.route('**/__components.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Actions</title>'}));
  await page.route('**/__components.js',r=>r.fulfill({contentType:'text/javascript',body:driver}));
  await page.route('**/__obs.bin',r=>r.fulfill({contentType:'application/octet-stream',body:obs}));
  await page.route('**/__ref.bin',r=>r.fulfill({contentType:'application/octet-stream',body:ref}));
  await page.goto(new URL('__components.html',site).href);
  for(const [task,t] of Object.entries(report.tasks)){
    const path=task+'.py',digest=files['tasks/'+path];
    assert.equal((await run({path,digest})).loaded,path);
    let action,width,decisions=0;
    for(let start=report.first;start<=report.last;start+=25){
      const inputs=[],targets=[];
      for(let seed=start;seed<=Math.min(start+24,report.last);seed++){
        const file=join(native,task,String(seed));
        const {nq,nv,no,result:r}=JSON.parse(await readFile(file+'.json'));
        const source=await readFile(file+'.f64'),record=(no+nq+nv+35)*8;
        width??=no;assert.equal(width,no);assert.equal(r.seed,seed);
        assert.equal(source.length,r.steps*record);
        for(let k=0;k<source.length;k+=record){
          inputs.push(source.subarray(k,k+no*8));
          targets.push(source.subarray(k+no*8,k+(no+14)*8));
        }
        decisions+=r.steps;
      }
      obs=Buffer.concat(inputs);ref=Buffer.concat(targets);
      action=await run({width});
    }
    assert.equal(decisions,t.nativeDecisions);
    for(const field of ['raw','clip']){
      assert.equal(action[field].changed,field==='raw'?t.fixedDifferent:t.fixedClippedDifferent);
      assert.equal(Math.max(...action[field].max),t.maxima['same_'+field].value);
    }
    result.tasks[task]={decisions,digest,...action};
    console.log(task,decisions,action.raw.components.join(' '),action.clip.components.join(' '));
  }
  assert.deepEqual(errors,[]);
  await writeFile(out,JSON.stringify(result,null,2)+'\n');
}finally{await browser.close()}
