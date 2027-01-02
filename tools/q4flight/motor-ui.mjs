// Check the motor display against the real worker packets. Only a passive
// listener is added. The page uses the same controller and renderer as usual.
import assert from 'node:assert/strict';
import {runBrowser} from './harness.mjs';

const cases=[
  ['tuned',2687],['slit',2193],['slot',1754],['gate',1438],['inverted',2930],
  ['forwardRoll',1825],['front',725],['back',725],['roll',725]
];

await runBrowser(async({summary,page,bench,el,go,click,status,photo,ready})=>{
  await page.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(url,...options){
        super(url,...options);
        if(String(url).includes('/q4flight/worker.js'))this.addEventListener('message',e=>{
          if(e.data.state)window.q4Cycle=e.data.state.trace;
        });
      }
    };
  });
  for(const [n,[mode,ms]] of cases.entries()){
    const lang=n%2?'zh':'en';
    await go('?lang='+lang+'&q4Mode='+mode+'&q4At='+ms+'#q4flight');
    const checked=await bench.evaluate(b=>{
      const trace=window.q4Cycle;
      const $=s=>b.querySelector(s),all=s=>Array.from(b.querySelectorAll(s));
      const check=(ok,why)=>{if(!ok)throw new Error(why+' | '+b.dataset.line+' @ '+b.dataset.view)};
      const eq=(a,c,why)=>check(JSON.stringify(a)===JSON.stringify(c),why+' '+JSON.stringify(a)+' vs '+JSON.stringify(c));
      const rows=()=>all('.exec-list li button');
      const motors=all('[data-motor]');
      const cells=s=>motors.map(m=>m.querySelector(s).textContent);
      const fmt=arr=>Array.from(arr,x=>x==null?'—':x.toFixed(5));
      const force=()=>cells('output'),queued=()=>cells('.q4-control');
      const active=()=>motors.findIndex(m=>m.classList.contains('q4-selected'));
      const view=(i,op)=>{
        if($('.exec-list').hidden)$('.exec-button').click();
        const row=rows()[i];
        const e=trace.ops[i];
        check(e.key===op&&row.querySelector('b').textContent==='L'+op.slice(1),'source');
        row.click();
        check(+b.dataset.view===i&&b.dataset.line===op&&b.dataset.activeLine===op,'cursor');
        check(!$('.q4-motors').hidden,'motor visibility');
        const dt=+b.dataset.time-trace.states[e.frame].ms;
        check(Math.abs(dt)<1e-7,'timestamp');
        return e.value;
      };
      const end=trace.states.at(-1);
      const steps=[],mean=end.force,request=end.request;
      eq(cells('span'),fmt(request),'request');
      eq(force(),fmt(mean),'mean');
      check($('.q4-motors').dataset.force==='mean','mean label');
      const last=queued(),visits=[];
      let step=0,channel=0,prefix=Array(4).fill(null),current=trace.states[0].force;
      for(const [i,{key}] of trace.ops.entries()){
        if(key==='c98'){
          const [j]=view(i,key);
          eq(cells('span'),fmt(request.map((v,k)=>k<=j?v:null)),'lag per motor');
          check(active()===j,'selected lag');
        }else if(key==='p58'){
          view(i,key);eq(cells('span'),fmt(request),'actuate');
        }else if(key==='m103'){
          const [s,j,f]=view(i,key);
          visits.push(i);
          check(s===step&&j===channel++&&active()===j,'rotor sequence');
          check(Math.abs(+b.dataset.time-(trace.tick-1+.25*step))<1e-7,'pose changed during write');
          prefix[j]=f;
          eq(queued(),fmt(prefix),'prefix');
          eq(force(),fmt(current),'prior applied force');
          eq(cells('span'),fmt(request),'request while applying');
          eq(all('.q4-queued').length,channel,'written count');
          const out=$('.rv-row.on output').textContent;
          check(out.includes('M'+(j+1))&&out.includes(f.toFixed(5)+' N'),'source force '+out);
        }else if(key==='m105'){
          const [s,time,...ctrl]=view(i,key);
          check(s===step&&channel===4&&active()===-1,'step sequence');
          check(Math.abs(+b.dataset.time-(trace.tick-1+.25*(step+1)))<1e-7,'integrator time');
          check(Math.abs(+b.dataset.time-time*1000)<1e-7,'MuJoCo time');
          eq(ctrl,prefix,'integrator inputs');
          eq(trace.states[trace.ops[i].frame].force,ctrl,'applied force');
          eq(force(),fmt(ctrl),'applied display');
          eq(queued(),['—','—','—','—'],'queue cleared');
          steps.push(ctrl);current=ctrl;prefix=Array(4).fill(null);step++;channel=0;
        }
      }
      eq(steps.length,4,'integrations');
      eq(last,fmt(current),'fourth step');
      eq(mean,mean.map((_,k)=>steps.reduce((sum,x)=>sum+x[k]/4,0)),'time average');
      for(let k=3;k>=0;k--){
        motors[k].querySelector('button').click();
        check(+b.dataset.view===visits[12+k]&&b.dataset.line==='m103'&&active()===k,'motor button');
      }
      return {tick:trace.tick,writes:visits.length,integrations:steps.length,request,applied:steps,mean};
    });
    assert.equal(checked.tick,ms);
    summary.runs.push({mode,lang,...checked});
    console.log(mode,lang,ms,checked.writes,checked.integrations);
    if(mode==='tuned'||mode==='slit'){
      await click('.step');
      assert.equal((await status()).line,'m96');
      await click('.q4-tick');
      assert.equal(await el('.q4-motors').getAttribute('data-force'),'mean');
      await click('[data-motor="3"] button');
      assert.equal((await status()).line,'m103');
      await click('.rv-location');
      await click('.rv-guide .rv-hot .q4-read:first-of-type');
      assert.match(await el('.rv-raw .rv-hot').textContent(),/d.ctrl\[i\]=f/);
      await click('[data-version="trace"]');
      for(const width of [1440,830,390,320]){
        await page.setViewportSize({width,height:950});
        await page.waitForTimeout(75);
        const bounds=await bench.evaluate(b=>{
          const r=b.querySelector('.rv-row.on'),a=r.getBoundingClientRect();
          const s=b.querySelector('.scrollcode').getBoundingClientRect();
          const m=b.querySelector('.q4-hub');
          return [a.top>=s.top-1,a.bottom<=s.bottom+1,!m.hidden,m.textContent];
        });
        assert.deepEqual(bounds,[true,true,true,'M3'],lang+' '+width+' '+JSON.stringify(bounds));
        const over=await el('.q4-motors').evaluate(m=>Array.from(m.querySelectorAll('small,span,output,button'))
          .filter(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1)
          .map(x=>[x.textContent,x.scrollWidth,x.clientWidth,x.scrollHeight,x.clientHeight]));
        assert.deepEqual(over,[],lang+' '+width+' '+JSON.stringify(over));
        summary.widths.push({lang,width,over});
        if(width===1440||width===320)await photo('motor-'+lang+'-'+width);
      }
      await page.setViewportSize({width:1440,height:980});
    }
  }
  // At 94 mm the third integration hits a beam. No fourth write or mean
  // may appear, even while inspecting the last pending force.
  await go('?q4Mode=tight&q4At=1090#q4flight');
  assert.equal((await status()).line,'m137');
  await click('.q4-back');
  const contact=await bench.evaluate(b=>{
    const {ops}=window.q4Cycle;
    return {writes:ops.filter(e=>e.key==='m103').length,applied:ops.filter(e=>e.key==='m105').map(e=>e.value.slice(2)),
      label:b.querySelector('.q4-applied').textContent,time:+b.dataset.time};
  });
  assert.ok(Math.abs(contact.time-1088.75)<1e-7);
  assert.equal(contact.writes,12);
  assert.equal(contact.applied.length,3);
  assert.equal(contact.label,'Applied 3/4');
  const shown=()=>el('[data-motor] output').allTextContents();
  assert.deepEqual(await shown(),contact.applied[2].map(f=>f.toFixed(5)));
  await click('[data-motor="4"] button');
  assert.equal((await status()).line,'m103');
  assert.equal(await el('.q4-input').textContent(),'Queued 3/4');
  assert.deepEqual(await shown(),contact.applied[1].map(f=>f.toFixed(5)));
  await click('.q4-tick');
  assert.equal((await status()).line,'m137');
  assert.equal(await el('.q4-applied').textContent(),'Applied 3/4');
  summary.contact=contact;
  await go('?q4At=0#q4flight');
  assert.equal(await el('.q4-motors button:disabled').count(),4);
  await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.q4').dataset.tick>60);
  await click('[data-motor="2"] button');await ready();
  assert.equal((await status()).line,'m103');
  assert.equal(await el('.q4-selected').getAttribute('data-motor'),'2');
  const stamp=(await status()).time;
  await page.waitForTimeout(150);assert.equal((await status()).time,stamp);
  summary.pauseFromPlayback=true;
});
