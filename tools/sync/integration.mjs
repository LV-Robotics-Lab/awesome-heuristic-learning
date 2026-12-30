// Visit the real UI and check that a single step advances the trace.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4216/';
const output=process.env.SNAPSHOTS;
if(output)await mkdir(output,{recursive:true});
const ids=process.argv.slice(3);
const routes=ids.length?ids:['jepa-copula','jepa-jiufeng','agendex','backflip','cifar100','codefield','fivedemos'];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:['--enable-unsafe-swiftshader']});
const issues=[];
try{
  const p=await browser.newPage({viewport:{width:1410,height:945},reducedMotion:'reduce'});
  p.on('pageerror',e=>issues.push([p.url(),e.message]));
  for(const id of routes){
    await p.goto('about:blank');
    const url=new URL('#'+id,base);
    await p.goto(url.href,{waitUntil:'domcontentloaded'});
    const bar=p.locator('.exec-bar[data-cycle]');
    try {
      await bar.waitFor({timeout:120000});
      await p.locator('.bench .step:enabled').waitFor();
      const token=()=>bar.evaluate(b=>[b.dataset.cycle,b.dataset.operations,b.dataset.complete].join('/'));
      for(let i=0;i<3;i++){
        const before=await token();
        await p.locator('.bench .step').click();
        await p.waitForFunction(old=>{
          const b=document.querySelector('.exec-bar');
          return [b.dataset.cycle,b.dataset.operations,b.dataset.complete].join('/')!==old;
        },before);
      }
      const progress=await token();
      for(const width of [1410,820,375,320]){
        await p.setViewportSize({width,height:945});
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const bad=await p.locator('.stage-head').evaluate(h=>{
          const r=h.closest('.stage').getBoundingClientRect(),visible=[...h.querySelectorAll('select,button')].filter(e=>e.offsetWidth);
          return visible.filter(e=>{
            const b=e.getBoundingClientRect();
            return b.x<r.x-2||b.right>r.right+2||b.bottom>r.bottom+2||b.y<r.y-2;
          }).map(el=>el.className||el.outerHTML.slice(0,80));
        });
        if(bad.length)issues.push([id,width,bad]);
        assert.equal(await token(),progress);
        if(output&&width!==820)await p.locator('.bench').screenshot({path:output+'/'+id+'-'+width+'.png',animations:'disabled'});
      }
      await p.setViewportSize({width:1410,height:945});
      console.log(id,progress,(await p.locator('.exec-path').innerText()).slice(0,125));
    }catch(e){
      issues.push([id,e.message.slice(0,170),(await p.locator('.bench').innerText()).slice(0,260)]);
      console.error(issues.at(-1));
    }
  }
}finally{await browser.close()}
assert.deepEqual(issues,[]);
