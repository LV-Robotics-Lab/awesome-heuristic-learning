// Compare the actual trace runner with Copula Lab's uninstrumented
// Simulation.advance(10), one test at a time. Keep published scores in Node.
import {reference} from './reference.mjs';
import {open} from './server.mjs';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [docs,letters,out,ids]=process.argv.slice(2);
assert(docs&&letters&&out);
const ref=readFileSync(resolve(letters,'results.json'));
const pins=JSON.parse(readFileSync(new URL('upstream.json',import.meta.url)));
assert.equal(createHash('sha256').update(ref).digest('hex'),pins.sha256['experiments/letters/results.json']);
const official=JSON.parse(ref);
const chosen=ids?ids.split(',').map(Number):official.map(r=>r.index);
const pairAll=process.env.PAIR_ALL!=='0';
const {site,page,errors,version,close}=await open(docs,820,480,reference(letters));
try{
  await page.goto(site+'/camera-test.html');
  const engine=await page.evaluate(async()=>{
    const original=await import('/reference.js');
    const [{physics},{PlaygroundView},{cases},{createTask},{Runner}]=await Promise.all([
      import('/lab/solve/index.js'),import('/lab/copula/stack/live/letter-hand.js'),
      import('/lab/copula/stack/cases.js'),import('/lab/copula/stack/task.js'),import('/lab/runner.js?v=traffic1')]);
    const mj=await physics(),refEngine=await physics();
    const view=new PlaygroundView(document.querySelector('canvas'),()=>{});
    const other=document.createElement('canvas');
    other.width=820;other.height=480;
    other.style.cssText='position:absolute;left:0;top:0;width:820px;height:480px';
    document.body.append(other);
    const author=new original.View(other,()=>{});
    await Promise.all([view.ready,author.ready]);
    const must=(ok,why)=>{if(!ok)throw Error(why)};
    const rgba=a=>new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4);
    // Refuse index drift if either the gallery inputs or the published
    // fixture order changes. Both scenes use their own render target.
    must(JSON.stringify(original.cases)===JSON.stringify(cases),'fixture order');
    window.run=function(index,paired){
      const spec=cases[index],single=spec.test==='original';
      const images=[],commands=[];
      let top=0,side=0,values=0,compared=0,frames=0,refSteps=0,refFrames=0;
      let api,finalQ,finalV;
      const tap=orig=>{
        const read=orig.readFrame,command=orig.eye.control;
        orig.readFrame=function(){
          const input=read.call(this);
          const fs=single?[input]:input.left?[input.top,input.left,input.right]:[input.top];
          for(const f of fs){
            images.push({count:orig.count,data:rgba(f).slice()});refFrames++;
          }
          return input;
        };
        orig.eye.control=function(...args){
          const a=command.apply(this,args);
          const d=orig.data;
          commands.push({at:orig.count,a:Float64Array.from(a),q:d.qpos.slice(),v:d.qvel.slice()});
          refSteps++;
          return a;
        };
      };
      const task=createTask(mj,view,{single,index},(en,zh)=>en,{});
      const runner=new Runner(task);
      const s=task.sim;
      if(paired)api=original.reference(refEngine,author,tap,{index,...original.cases[index]});
      const check=(a,b,what)=>{
        must(a.length===b.length,'length '+what);
        for(let k=0;k<a.length;k++){
          if(a[k]!==b[k])throw Error(what+' mismatch at '+s.count+' index '+k+' '+a[k]+' vs '+b[k]);
        }
      };
      function camera(frame){
        if(paired){
          const expected=images.shift();
          must(expected&&expected.count===s.count,'exposure time '+s.count+' expected '+expected?.count);
          check(expected.data,rgba(frame),'RGB');
        }
        must(frame.byteLength===1440*800*4,'camera dimensions');
        frames++;
      }
      const types={},owners={};
      let last='';
      try{
        while(!runner.done){
          if(paired&&s.count%10===0){
            const step=api.next();
            must(!step.done,'early reference end');
            const orig=step.value;
            if(orig.done){finalQ=orig.data.qpos.slice();finalV=orig.data.qvel.slice()}
          }
          while(runner.next()){
            const {key}=runner.event;
            const op=runner.ops.at(-1);
            types[key]=(types[key]||0)+1;
            if(!owners[key])owners[key]={owner:op.owner,calls:op.calls};
            if(key==='capture'){
              top++;camera(task.latest.top);
              if(task.sides?.count===s.count){
                camera(task.sides.left);camera(task.sides.right);side+=2;
              }
            }
            if(key==='write'){
              if(paired){
                const cmd=commands.shift();
                must(cmd&&cmd.at===s.count,'control time');
                check(cmd.a,s.data.ctrl,'control');
                check(cmd.q,s.data.qpos,'qpos');check(cmd.v,s.data.qvel,'qvel');
                values+=s.data.qpos.length+s.data.qvel.length;
                compared++;
              }
              last=key;
            }
            if(key==='physics'){must(last==='write','no preceding control');last=key}
          }
        }
        if(paired){
          must(frames===refFrames&&compared===refSteps&&!images.length&&!commands.length,'number of RGB or joint calls');
          const end=api.next();
          must(end.done,'late reference end');
          const {trace,...summary}=end.value;
          for(const [key,val] of Object.entries(summary))
            must(JSON.stringify(val)===JSON.stringify(task.record.result[key]),'local score '+key);
          check(finalQ,s.data.qpos,'final qpos');check(finalV,s.data.qvel,'final qvel');
          values+=finalQ.length+finalV.length;
        }
        must(s.count===(types.write||0)&&s.count===(types.physics||0),'step count');
        must((types.result||0)===1,'no final verdict');
        return {outcome:task.record.result,steps:s.count,exposures:{top,side},
          equality:paired?{allRGBPixels:frames*1440*800,commands:compared,controlValues:compared*14,stateValues:values}:null,
          visits:types,owners:index===49||index===48?owners:undefined};
      }finally{api?.return();runner.clear();task.dispose()}
    };
    return mj.mj_versionString();
  });
  const results={ref:pins.ref,browser:version,engine,seed:3632321,rows:[]};
  for(const index of chosen){
    const paired=pairAll||[0,28,46,47,48,49,50].includes(index);
    const row=await page.evaluate(([n,p])=>window.run(n,p),[index,paired]);
    const expected=official[index];
    row.referenceDifferences=Object.keys(expected).filter(k=>JSON.stringify(row.outcome[k])!==JSON.stringify(expected[k]));
    row.reference=Object.fromEntries(row.referenceDifferences.map(k=>[k,expected[k]]));
    results.rows.push(row);
    const {outcome:r}=row;
    console.log(index,r.test,r.word,r.time,r.aligned,'retries',r.misses,'cameras',row.exposures.top,
      row.exposures.side,paired?'paired':'',row.referenceDifferences.join(','));
    assert.deepEqual(errors,[]);
    writeFileSync(out+'.part',JSON.stringify(results,null,2)+'\n');
    renameSync(out+'.part',out);
  }
}finally{await close()}
