import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [base,directory,output]=process.argv.slice(2);
const folder=resolve(directory);
const load=name=>readFileSync(join(folder,name));
const expected=load('reference.jsonl').toString().trim().split('\n').map(JSON.parse);
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run',
  '--disable-sync','--renderer-process-limit=1','--num-raster-threads=1'
]});
try{
  console.log('Chrome',browser.version());
  const p=await browser.newPage();
  await p.route('**/myjepa-validation.html',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>MyJEPA</title>'}));
  await p.goto(new URL('myjepa-validation.html',base).href);
  let i=0,failures=0;
  writeFileSync(output,'');
  await p.exposeFunction('acceptFrame',({task,index,j,name,step},encoded)=>{
    const reference=load(task+'-'+index+'-'+j+'.rgb'),actual=Buffer.from(encoded,'base64');
    assert.equal(reference.length,actual.length);
    let different=0,absolute=0,worst=0;
    for(let k=0;k<actual.length;k++){
      const e=Math.abs(actual[k]-reference[k]);
      if(e){different++;absolute+=e;worst=Math.max(worst,e)}
    }
    const checked=[];
    if(name.startsWith('wrist')){
      for(let id=0;id<4;id++){
        let sampleErrors=0;
        for(let j=-8;j<=8;j++){
          const h=j/8*(id?11:26)-64;
          const row=Math.trunc(72-122*(-.888*h-46.46)/(89.688-.46*h));
          for(let x=94;x<98;x++){
            const off=(192*row+x)*3;
            if(reference[off]!==actual[off]||reference[off+1]!==actual[off+1]||reference[off+2]!==actual[off+2])sampleErrors++;
          }
        }
        checked.push(sampleErrors);
      }
    }
    return {name,step,different,absolute,worst,channels:actual.length,checked};
  });
  await p.exposeFunction('acceptResult',(row,encoded)=>{
    const before=expected[i++],prefix=row.task+'-'+row.index;
    assert.equal(row.seed,before.seed);
    const actions=load(prefix+'.commands'),actual=Buffer.from(encoded,'base64');
    let max=0;
    for(let k=0;k<Math.min(actions.length,actual.length);k+=8)
      max=Math.max(max,Math.abs(actions.readDoubleLE(k)-actual.readDoubleLE(k)));
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const equalActions=actions.length===actual.length;
    const equalShots=equal(row.shots,before.shots);
    const equalErrors=equal(row.errors,before.errors);
    const equalOutcome=row.ok===before.ok;
    const equalGrip=equal(row.lifted,before.lifted)&&equal(row.arms,before.arms);
    const equalSteps=Math.abs(row.time-before.time)<.0001;
    if(!equalActions||!equalShots||!equalErrors||!equalOutcome||!equalGrip||!equalSteps)failures++;
    const votes=row.events.filter(x=>x[0]==='votes').map(x=>'JEPA'.indexOf(x[1][0]));
    let changedSamples=0;
    for(const frame of row.pixels)if(frame.name.startsWith('wrist')){
      const j=votes.shift();
      assert.ok(j>=0);
      changedSamples+=frame.checked[j];
    }
    row.changedSamples=changedSamples;
    const sameRGB=row.digests.filter((d,i)=>d===before.frames[i]?.[2]).length;
    const linear=[],angular=[];
    for(let k=0;k<Math.min(actions.length,actual.length);k+=8){
      const err=Math.abs(actions.readDoubleLE(k)-actual.readDoubleLE(k));
      ((k/8)%5===3?angular:linear).push(err);
    }
    const maxLinear=Math.max(0,...linear),maxAngular=Math.max(0,...angular);
    Object.assign(row,{maxLinear,maxAngular,sameRGB,max,equalActions,equalShots,equalErrors,equalOutcome,equalGrip,equalSteps});
    appendFileSync(output,JSON.stringify(row)+'\n');
    console.log(prefix,row.n,row.shots.length,max,row.ok,row.errors.join('/'),failures);
  });
  await p.evaluate(async({url,cases})=>{
    const {run}=await import(url);
    function base64(bytes){
      let text='';
      for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));
      return btoa(text);
    }
    await run(cases,async(row,data,images)=>{
      row.pixels=[];
      for(const {j,name,step,pixels} of images){
        row.pixels.push(await acceptFrame({task:row.task,index:row.index,j,name,step},base64(pixels)));
      }
      await acceptResult(row,base64(new Uint8Array(data)));
    });
  },{url:new URL('tools/myjepa/probe.mjs',base).href,cases:expected.map(({task,index})=>({task,index}))});
  assert.equal(i,expected.length);assert.equal(failures,0);
}finally{await browser.close()}
