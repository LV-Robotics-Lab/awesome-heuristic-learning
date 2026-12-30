// Full gallery test. Optional EVO_IMAGES saves private inspection screenshots.
import {launch} from './harness.mjs';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const {origin,page,close,errors}=await launch();
function check(test,label){if(!test)throw Error(label)}
const images=process.env.EVO_IMAGES;
async function shot(name){
  if(!images)return;
  mkdirSync(images,{recursive:true});
  await page.locator('.bench').screenshot({path:join(images,name+'.png')});
}
const click=s=>page.locator(s).click();
const visible=s=>page.locator(s).waitFor({state:'visible'});
async function waitText(selector,text){
  await page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[selector,text]);
}
async function ready(size){
  await visible('.evojepa .evo-jump');
  await visible('.evojepa .toggle:enabled');
  await waitText('.program-size',size);
  check(await page.locator('.table-source').inputValue()==='evojepa','Gallery route');
}
async function rgb(){
  return page.evaluate(async()=>{
    const c=document.querySelector('.evo-rgb'),ctx=c.getContext('2d');
    const p=ctx.getImageData(0,0,c.width,c.height).data;
    const data=new Uint8Array(c.width*c.height*3);
    for(let i=0,j=0;i<p.length;i+=4){data[j++]=p[i];data[j++]=p[i+1];data[j++]=p[i+2]}
    const h=await crypto.subtle.digest('SHA-256',data);
    return [...new Uint8Array(h)].map(n=>n.toString(16).padStart(2,'0')).join('');
  });
}
async function checkWidth(width){
  await page.setViewportSize({width,height:900});
  const bad=await page.evaluate(()=>{
    const clipped=[];
    for(const el of document.querySelectorAll('.evojepa .stage-head,.evojepa .stage-head select,.evo-view,.evo-toolbar,.evo-summary')){
      if(!el.offsetWidth)continue;
      const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();
      if(a.left<b.left-2||a.right>b.right+2||a.top<b.top-2||a.bottom>b.bottom+2||
          (el.tagName!=='SELECT'&&el.scrollWidth>el.clientWidth+2))clipped.push(el.className);
    }
    return clipped;
  });
  check(!bad.length,'Clipping at '+width+' in '+bad);
}
try{
  page.setDefaultTimeout(28000);
  await page.goto(origin+'/?task=push&layout=524206873208239#evojepa');
  await ready('2,867 B');await shot('start');
  await click('.evo-jump');await waitText('.evo-when','1.02 s');
  check(!(await page.locator('.measure').textContent()).includes('Pass'),'Early success');
  const first=await rgb();
  await click('.evo-image');
  await click('[data-version="raw"]');await waitText('.watch output','eye.py · L7');
  for(const line of [69,7,10,21]){
    await click('.step');await waitText('.watch output','solution.py · L'+line);
  }
  await shot('source');
  await click('[data-version="trace"]');await click('.exec-button');
  const paths=await page.locator('.exec-list').textContent();
  check(paths.includes('Camera.view › Sensor.render › sensor.observe')&&
    paths.includes('Policy.command › observe › polyfit'),'Measured call paths');
  await click('.exec-button');
  await click('[data-version="guide"]');
  await waitText('.guide-text','120 ms');
  await click('[data-version="raw"]');
  for(let i=0;i<3;i++)await click('.step');
  for(const line of [23,27,30,31,32,34,36,46,49,79]){
    await click('.step');await waitText('.watch output','solution.py · L'+line);
  }
  await waitText('.evo-summary','29/150');
  await shot('planning');
  await click('[data-version="trace"]');await click('.exec-button');
  await waitText('.exec-list','joints ×29');
  await shot('calls');
  await click('.exec-button');
  await click('.evo-close');
  await click('.evo-jump');await waitText('.evo-when','4.14 s');
  const second=await rgb();check(first!==second,'Distinct RGB frames');
  await click('.pool-finish');await waitText('.measure','Pass');
  await shot('complete');
  await click('.evo-image');
  await click('.evo-photo:first-child');check(first===await rgb(),'First RGB after finish');
  await click('.evo-photo:nth-child(2)');check(second===await rgb(),'Second RGB after finish');
  await click('.evo-mode');
  check(!(await page.locator('.evo-overlay').isVisible())&&second===await rgb(),'Raw view');
  await click('.evo-mode');
  for(const w of [1360,1030,820,412,360,320])await checkWidth(w);
  await shot('compact');
  await click('.evo-close');await click('.reset');await waitText('.elapsed','0.000');
  check(!(await page.locator('.evo-view').isVisible()),'Fresh camera');
  await page.locator('.table-revision').selectOption('v1');await ready('2,673 B');
  check((await page.locator('.table-layout').inputValue())==='524206873208239','Paired layout');
  await click('.pool-finish');await waitText('.measure','Pass');await waitText('.evo-when','4.02 s');
  const earlier=await rgb();check(earlier!==second,'Second-image timing');
  await click('.evo-image');await click('.evo-photo:first-child');
  check(first===await rgb(),'Shared first exposure');
  await checkWidth(390);
  await page.goto(origin+'/?lang=zh&task=late&layout=205199938079091&revision=v1#evojepa');
  await ready('2,673 B');await waitText('.evo-jump','第 1 帧');
  await page.locator('.speed select').selectOption('2');await click('.toggle');
  await waitText('.evo-when','1.02 s');await shot('zh-active');
  await waitText('.measure','通过');await waitText('.evo-when','4.02 s');
  await click('.evo-image');await checkWidth(360);await shot('zh-complete');
  await click('.evo-close');await page.locator('.table-task').selectOption('plain');
  await ready('2,673 B');
  check((await page.locator('.table-layout').inputValue())==='168837878600555','Task reset');
  await click('.pool-finish');await waitText('.measure','通过');
  check(!errors.length,'Console errors '+errors.join(' | '));
  console.log('Verified desktop and mobile, English and Chinese, both releases, all modes.');
  console.log(JSON.stringify({first,second,earlier}));
} catch(e){
  console.log('State',await page.locator('.watch').textContent().catch(()=>''),errors);
  await shot('error');throw e;
} finally{await close()}
