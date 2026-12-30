// Chrome runs alone. Only after the solve do we compare to either CSV
// and to the two 68-scalar plans. No stored controls enter the page.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,base='http://127.0.0.1:4291/',out]=process.argv.slice(2);
if(!root)throw Error('Choose a legacy/864 checkout');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
const summary={},csv=['set,shot,author,native,chrome,first_max_abs,final_max_abs,bounce_ms,impact_after_bounce_ms,collision_ms,net_m,landing_x,landing_y,frames,trace_events'];
const local=path=>readFile(join(root,path));
const log=async path=>(await local(path)).toString().trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
try{
  const page=await browser.newPage();
  if(new URL(base).hostname==='127.0.0.1')
    await page.route('**/media/sources/tiny-return/match_data.csv',r=>r.fulfill({path:join(root,'match_data.csv')}));
  await page.goto(new URL('lab/tt864/trace.js',base).href);
  await page.evaluate(async base=>{
    const lab=new URL('lab/',base);
    const [engine,trace,runner]=await Promise.all(['tt864/engine.js','tt864/trace.js','runner.js'].map(f=>import(new URL(f,lab))));
    const signal=new AbortController().signal;
    const [mj,shots]=await Promise.all([engine.physics(signal),engine.fetchLog(signal)]);
    globalThis.play=(set,i)=>{
      const t=trace.controller(mj,shots[set][i],x=>x),r=new runner.Runner(t);
      let count=0,ldlt=0,commit=0,read=0,steps=0,audits=0,invalid=0,elapsed=0;
      while(!r.done){
        if(!r.next())continue;
        const s=t.detail(),e=s.event,op=r.ops.at(-1);
        count++;
        const ends=name=>op.calls?.filter(x=>x.path.endsWith(' › '+name)).reduce((n,x)=>n+x.n,0)||0;
        if(s.ms<elapsed||s.op!==e.op||!op.owner.includes('rally'))throw Error('Trace at '+i);
        elapsed=s.ms;
        if(e.op==='solve' && (ends('residual')!==17||ends('LDLT')!==1))throw Error('Missing Jacobian');
        if(e.op==='test'&&!Number.isFinite(e.loss))invalid++;
        ldlt+=ends('LDLT');commit+=ends('commit');read+=ends('read_bounce');
        steps+=ends('servo');audits+=ends('mj_fwdPosition');
      }
      const s=t.detail();
      if(ldlt!==36||commit!==2||read!==1||audits!==(s.audited??0)||steps!==s.frames.length)
        throw Error('Call totals '+[set,i,ldlt,commit,read,audits,s.audited,steps,s.frames.length]);
      const pack=p=>[...s.frames[0].slice(0,8),p.length,...p.flatMap(k=>[k.start,k.width,k.rise,...k.gain])];
      return {plans:[pack(s.initial),pack(s.moves)],count,steps,audits,invalid,
        row:[s.shot.ms,s.moves[3].start,s.result,s.hit,s.offset,s.clearance,...(s.landing?.slice(0,2)||[null,null]),
          s.peakSpeed,s.impactSpeed??null,...(s.contact||[null,null,null]),s.collision,...s.ratios]};
    };
  },base);
  for(const set of ['pro','elite']){
    const source=await log('results/'+set+'.csv'),native=await log('build/'+set+'.csv');
    const plans=await local('build/'+set+'_flat.bin');
    const stats={total:native.length,legal:0,matches:0,impactTimes:0,collisionTimes:0,alignment:0,
      maxGainChange:[0,0],maxPositionDelta:0,maxMetricDelta:0,steps:0,audited:0,events:0,invalid:[]};
    for(let lo=0;lo<native.length;lo+=10){
      const block=await page.evaluate(([set,lo,hi])=>Array.from({length:hi-lo},(_,j)=>play(set,lo+j)),
        [set,lo,Math.min(native.length,lo+10)]);
      for(const [j,res] of block.entries()){
        const i=lo+j,q=res.row,ref=native[i],published=source[i];
        const delta=res.plans.map((p,k)=>Math.max(...p.map((v,j)=>Math.abs(v-plans.readDoubleLE(((2*i+k)*68+j)*8)))));
        for(let k=0;k<2;k++)stats.maxGainChange[k]=Math.max(stats.maxGainChange[k],delta[k]);
        stats.legal+=+(q[2]==='in');
        stats.matches+=+(q[2]===ref[6]&&ref[6]===published[6]);
        stats.impactTimes+=+(q[3]===Number(ref[7])&&q[3]===Number(published[7]));
        stats.collisionTimes+=+(q[13]===Number(ref[17])&&q[13]===Number(published[17]));
        stats.alignment+=+(q[0]===Number(ref[4])&&q[1]===Number(ref[5]));
        stats.steps+=res.steps;stats.audited+=res.audits;stats.events+=res.count;
        if(res.invalid)stats.invalid.push([i,res.invalid]);
        for(let c=4;c<q.length;c++){
          const x=Number(ref[c+4]),y=q[c];
          if(Number.isNaN(x)&&y==null)continue;
          assert.ok(Number.isFinite(x)&&Number.isFinite(y),[set,i,c,x,y].join());
          const err=Math.abs(x-y);
          if([4,5,6,7,10,11,12].includes(c))stats.maxPositionDelta=Math.max(stats.maxPositionDelta,err);
          stats.maxMetricDelta=Math.max(stats.maxMetricDelta,err);
        }
        csv.push([set,i,published[6],ref[6],q[2],...delta,q[0],q[3],q[13],q[5],q[6],q[7],res.steps,res.count].join(','));
      }
    }
    console.log(set,JSON.stringify(stats));
    summary[set]=stats;
  }
  if(out){
    await mkdir(out,{recursive:true});
    await writeFile(join(out,'results.csv'),csv.join('\n')+'\n');
    await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  }
  for(const row of Object.values(summary)){
    for(const name of ['matches','impactTimes','collisionTimes','alignment'])assert.equal(row[name],row.total,name);
    assert.ok(Math.max(...row.maxGainChange)<1e-5&&row.maxMetricDelta<1e-5);
  }
}finally{await browser.close()}
