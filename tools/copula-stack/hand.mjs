// Copula Lab test-hand.mjs uses the same word, seed, reset and model as
// the fixture matrix, and releases the pointer before its first physics tick.
// The browser policy is resumed with the actual post-drop camera exposures.
import {open} from './server.mjs';
import {reference} from './reference.mjs';
import {writeFileSync,renameSync} from 'node:fs';
import assert from 'node:assert/strict';
const [docs,letters,out,ids]=process.argv.slice(2);
assert(docs&&letters&&out);
const src=reference(letters);
const official=JSON.parse(src.get('/drops.json'));
const cases=[];
for(let i=0;i<4;i++)for(let j=-1;j<4;j++)if(i!==j)cases.push(['JEPA',i,j,50]);
for(const [offset,word] of ['EE','AA','PP','II'].entries())cases.push([word,1,0,54+offset]);
assert.deepEqual(official.map(r=>[r.word,r.i,r.j]),cases.map(c=>c.slice(0,3)));
const {site,page,errors,version,close}=await open(docs);
try{
  await page.goto(site+'/camera-test.html');
  const versionMJ=await page.evaluate(async()=>{
    const [{physics},{PlaygroundView},{createTask},{Runner}]=await Promise.all([
      import('/lab/solve/index.js'),import('/lab/copula/stack/live/letter-hand.js'),
      import('/lab/copula/stack/task.js'),import('/lab/runner.js?v=traffic1')]);
    const mj=await physics(),view=new PlaygroundView(document.querySelector('canvas'),()=>{});
    await view.ready;
    window.drop=(word,i,j,index)=>{
      const task=createTask(mj,view,{index,single:false},en=>en,{});
      const run=new Runner(task),s=task.sim;
      const tick=()=>{while(run.next()){}};
      const round=x=>Math.round(1000*x)/1000;
      try{
        if(s.word!==word)throw Error('Mismatched word');
        while(!run.done)tick();
        if(!s.success)throw Error('Expected a settled word before intervention');
        const before=s.count;
        run.clear();
        const {x,y,hand}=task.shortDrop(i,j);
        if(s.count!==before||!hand.open)throw Error('Gesture must release before integration');
        let peak=0,ticks=0;
        while(s.hand&&ticks++<65){
          // Measure height at exactly the author's 10-step boundaries.
          for(let k=0;k<10&&s.hand;k++)tick();
          peak=Math.max(peak,s.p[i][2]);
        }
        if(s.hand||run.event.key!=='drop')throw Error('Drop did not settle');
        const dropped=s.count;
        const camera=task.latest.count;
        const dropCalls=run.ops.map(v=>v.owner);
        if(camera!==dropped||!dropCalls.some(v=>/LetterEye.observe/.test(v)))
          throw Error('Missing post-drop measurement');
        let normal=0;
        const cs=s.data.contact;
        for(let n=0;n<s.data.ncon;n++){
          const c=cs.get(n),pair=[s.geomBodies[c.geom1],s.geomBodies[c.geom2]];
          if(pair.includes(19+i)&&pair.includes(j<0?0:19+j)&&c.efc_address>=0)
            normal+=s.data.efc_force[c.efc_address];
          c.delete();
        }
        cs.delete();
        if(task.record.support.normal!==normal)throw Error('Load display mismatch');
        const sample={word,i,j,peakMm:round(peak*1000),heightMm:round(s.p[i][2]*1000),
          aimMm:round(Math.hypot(x-hand.x,y-hand.y)*1000),
          errorMm:round(Math.hypot(hand.x-s.p[i][0],hand.y-s.p[i][1])*1000),
          normalN:round(normal),support:s.lastDrop.j};
        while(!run.done)tick();
        const outcome={...sample,success:s.success,placed:s.placed,reason:s.failed||null};
        return {index,outcome,before,dropped,camera,after:s.count,
          aligned:task.record.result.aligned,loadedLifts:[...task.record.seen]};
      }finally{run.clear();task.dispose()}
    };
    return mj.mj_versionString();
  });
  const result={browser:version,engine:versionMJ,seed:3632321,rows:[]};
  for(const n of ids?ids.split(',').map(Number):cases.keys()){
    const trial=await page.evaluate(input=>window.drop(...input),cases[n]);
    const r=trial.outcome,diff=Object.keys(official[n]).filter(k=>r[k]!==official[n][k]);
    trial.referenceDifferences=diff;
    trial.reference=Object.fromEntries(diff.map(k=>[k,official[n][k]]));
    result.rows.push(trial);
    writeFileSync(out+'.part',JSON.stringify(result,null,2)+'\n');
    renameSync(out+'.part',out);
    console.log(n,r.word,r.i,'→',r.j,r.heightMm,'mm',r.normalN,'N',r.success,diff.join(','));
    assert.deepEqual(errors,[]);
    const msg=JSON.stringify(trial);
    assert.ok(r.peakMm>30&&r.normalN>.002&&r.aimMm<=18&&r.errorMm<2&&r.j===r.support,msg);
    assert.ok(Math.abs(r.heightMm-(r.j<0?5:15))<.5,msg);
    assert.ok(r.success&&r.placed===r.word.length,msg);
  }
}finally{await close()}
