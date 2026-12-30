// Check actual gallery messages, the adaptive branch and the paired counterfactuals.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4291/']=process.argv.slice(2);
const output=process.env.SNAPSHOTS;
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1380,height:920},reducedMotion:'reduce'});
  p.setDefaultTimeout(30000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(s.load)window.latest={...s.load,line:s.line,trace:s.trace,done:s.done,time:s.time,pose:s.pose};
        });
      }
    };
  });
  const q=s=>p.locator('.bench '+s);
  const ready=()=>q('.step:enabled').waitFor();
  const inspect=()=>p.evaluate(()=>window.latest);
  const choose=async(s,v)=>{await q(s+' select').selectOption(v);await ready()};
  const capture=async key=>{
    if(output)await p.locator('.bench').screenshot({path:output+'/'+key+'.png'});
  };
  async function geometry(){
    for(const width of [1380,940,785,490,390,350,320]){
      await p.setViewportSize({width,height:940});
      const bad=await p.locator('.stage').evaluate(el=>{
        const isVisible=e=>e.clientWidth&&e.clientHeight;
        const bounds=el.getBoundingClientRect();
        const problems=[];
        for(const row of ['.stage-head>*','.load-decision,.pen-grip','.measure>span','.pool-finish,.home']){
          let right=bounds.left;
          const items=[...el.querySelectorAll(row)].filter(isVisible).sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);
          for(const item of items){
            const r=item.getBoundingClientRect();
            if(r.left<right-.6||r.right>bounds.right+.6||item.scrollWidth>item.clientWidth+1)problems.push([row,item.className,r.x,r.right,right,bounds.right]);
            right=r.right;
          }
        }
        return problems;
      });
      assert.deepEqual(bad,[],'width '+width+' '+JSON.stringify(bad));
    }
    await p.setViewportSize({width:1380,height:920});
  }
  for(const lang of ['en','zh']){
    await p.goto(new URL('?lang='+lang+'#pen',base).href,{waitUntil:'domcontentloaded'});
    await ready();
    await choose('.pen-grip','17.5');
    assert.equal(await q('.seed select').inputValue(),'23660003');
    assert.equal(await q('.target-group>span').count(),176);
    assert.equal(await p.locator('.lab-tabs a[href="#kori-load"]').count(),0);
    for(const [g,mode,blend,passed] of [['17.5','record',true,true],['70','record',false,true],
        ['70','smooth',true,false],['17.5','slow',false,false],['35','sensor',false,true]]){
      if(await q('.pen-grip select').inputValue()!==g)await choose('.pen-grip',g);
      if(await q('.load-rule select').inputValue()!==mode)await choose('.load-rule',mode);
      if(mode==='sensor'){
        await q('.step').click();
        await p.waitForFunction(()=>window.latest?.line===0);
        for(let i=0;i<19;i++)await q('.step').click();
        await p.waitForFunction(()=>window.latest.k>0);
      }
      await q('.load-decision').click();
      await p.waitForFunction(()=>window.latest?.step===192&&window.latest.blend!==null);
      await ready();
      const s=await inspect();
      assert.equal(s.blend,blend);assert.equal(s.k,48);
      assert.equal(s.time,'0.960 s');
      assert.equal(await q('.seed select').inputValue(),'23660003');
      if(s.median!=null){
        assert.equal(s.median<.0025,blend);
        assert.ok(JSON.stringify(s.trace).includes(mode==='sensor'?'residual':'recorded_residual'));
        assert.ok((await q('.load-decision').textContent()).includes((1000*s.median).toFixed(3)));
      }
      if(g==='17.5'&&mode==='record'){
        await capture(lang+'-decision');await geometry();
        await q('[data-version="guide"]').click();
        assert.equal(await q('.guide-text .sensors').count(),1);
        await q('[data-version="raw"]').click();
        assert.ok((await q('.compact').innerText()).includes('def schedule(cycle, median)'));
        await q('[data-version="trace"]').click();
      }
      await q('.pool-finish').click();
      await p.waitForFunction(()=>window.latest.done);
      const end=await inspect();
      assert.equal(end.step,12000);
      assert.equal(end.passed,passed);
      assert.equal(JSON.stringify(end.trace).includes('mj_step'),true);
      if(mode==='sensor'||mode==='smooth'){await capture(lang+'-'+mode);await geometry()}
      console.log(lang,g,mode,blend,end.ground,end.net.toFixed(4),end.passed);
      await q('.reset').click();await p.waitForFunction(()=>window.latest.step===0&&window.latest.blend===null);
    }
    await choose('.seed','23660063');
    await choose('.pen-grip','70');
    assert.equal(await q('.seed select').inputValue(),'23660063');
    assert.equal(await q('.load-rule select').inputValue(),'sensor');
    await choose('.pen-grip','adjusted');
    assert.equal(new URL(p.url()).hash,'#pen');
    assert.equal(new URL(p.url()).searchParams.get('grip'),'adjusted');
    for(const key of ['mass','motion','seed'])assert.equal(new URL(p.url()).searchParams.has(key),false);
    await p.goto(new URL('experiments/?test=load&lang='+lang,base).href);
    await p.locator('#weight').selectOption('2');
    const href=await p.locator('.comparison a[href*="kori-load"]').evaluate(a=>a.href);
    assert.equal(new URL(href).searchParams.get('mass'),'70');
  }
  assert.deepEqual(errors,[]);
  console.log('Controls, calls, time, paired outcomes, load links, both languages and seven widths passed.');
}finally{await browser.close()}
