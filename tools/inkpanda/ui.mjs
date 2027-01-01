import {local} from '../dyno/local.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const [archive,folder,mode='smoke']=process.argv.slice(2);
const out=resolve(folder);
mkdirSync(out,{recursive:true});
const test=await local();
const {page,origin}=test;
page.setDefaultTimeout(60000);
let codeFetches=0;
const pic=path=>page.locator(path).first();
const show=(name,selector='.hl-lab-handwriting')=>pic(selector).screenshot({path:join(out,name+'.png'),timeout:15000});
const data=()=>pic('.hl-lab-handwriting').evaluate(e=>({...e.dataset}));
const inspect=async(label)=>{
  const r=await page.evaluate(()=>({
    width:innerWidth,page:document.documentElement.scrollWidth,
    boxes:[...document.querySelectorAll('.ip-room,.ip-live,.ip-rail,.ip-actions,.ip-paper,.hl-lab-handwriting .stage-head,.hl-lab-handwriting .tools')].map(b=>[b.className,b.clientWidth,b.scrollWidth,b.clientHeight,b.scrollHeight])
  }));
  assert.ok(r.page<=r.width+1,'Page overflow '+JSON.stringify(r));
  for(const [cls,w,sw,h,sh] of r.boxes)assert.ok(sw<=w+2&&sh<=h+2,cls+' overflow '+JSON.stringify(r));
  console.log(label,JSON.stringify(r));
};
async function jump(cue,kind){
  await page.selectOption('.ip-jump',cue);
  await page.waitForFunction(k=>{
    const b=document.querySelector('.hl-lab-handwriting');
    return b?.dataset.step===k&&!b.classList.contains('playing');
  },kind,{timeout:120000});
}
try{
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(origin)){
      if(url.includes('inkpanda/hand.bin'))codeFetches++;
      if(url.includes('/preview.webp')&&mode==='preview')return route.fulfill({status:204});
      return route.continue();
    }
    if(url.startsWith('https://raw.githubusercontent.com/zysilm/')&&mode==='pair'){
      return route.fulfill({status:200,body:readFileSync(archive),headers:{'Access-Control-Allow-Origin':'*'}});
    }
    return route.abort();
  });
  const pair=mode==='pair';
  await page.goto(origin+'/?'+(pair?'lang=zh&inkSeed=810701&inkAt=split':'inkSeed=910000&inkAt=first')+'#hl-lab-handwriting');
  await page.waitForSelector('.ip-go');
  assert.equal(codeFetches,0);
  assert.equal(await pic('.ip-switch .digit-picker').inputValue(),'hl-lab-handwriting');
  if(mode!=='preview')await show(mode+'-intro','.ip-intro');
  if(pair){
    await page.click('.ip-go');
  }else{
    const input=page.locator('.ip-launch input');
    await input.setInputFiles({name:'wrong.zip',mimeType:'application/zip',buffer:Buffer.from('no')});
    await page.waitForFunction(()=>document.querySelector('.ip-status')?.textContent.includes('does not match'));
    assert.equal(codeFetches,0);
    await input.setInputFiles(archive);
  }
  await page.waitForSelector('.hl-lab-handwriting[data-ready="true"]',{timeout:90000});
  await page.waitForFunction(k=>document.querySelector('.hl-lab-handwriting:not(.playing)')?.dataset.step===k,pair?'limits':'ink',{timeout:120000});
  const initial=await data();
  console.log('first stop',initial);
  assert.equal(codeFetches,1);
  if(!pair)assert.equal(initial.ink,'1');
  else assert.equal(initial.tick,'879');
  assert.ok(await pic('.ip-gl').isHidden());
  await inspect(mode+'-desktop');
  await show(mode+'-desktop');
  await page.click('.step');
  await page.waitForFunction(i=>Number(document.querySelector('.bench').dataset.cursor)===i+1,+initial.cursor);
  await page.click('.rv-prev');
  assert.equal((await data()).cursor,initial.cursor);
  if(mode==='preview'){
    await page.selectOption('.ip-camera','arm');
    await page.evaluate(()=>{
      const c=document.querySelector('.ip-world');
      c.style.width='840px';c.style.height='705px';
    });
    await page.waitForFunction(()=>document.querySelector('.ip-world').width>=840);
    for(const angle of ['arm','paper','grip']){
      await page.selectOption('.ip-camera',angle);
      const png=await page.evaluate(()=>document.querySelector('.ip-world').toDataURL('image/webp',.95));
      writeFileSync(join(out,angle+'.webp'),Buffer.from(png.split(',')[1],'base64'));
    }
  }else{
    await page.click('[data-version="raw"]');
    assert.equal(await page.locator('.rv-raw select').inputValue(),pair?'round1/plain.py':'quality.py');
    await page.click('[data-version="guide"]');
    assert.equal(await page.locator('.rv-guide .rv-hot').count(),1);
    await page.click('[data-version="trace"]');
    await page.click('.ip-info');
    assert.equal(await page.locator('.ip-report .ip-item').count(),27);
    await page.click('.ip-return');
    if(pair){
      await page.click('.ip-feedback');
      await show('pair-feedback');
      assert.ok((await page.locator('.ip-report').textContent()).includes('810701'));
      await page.click('.ip-return');
    }
    await page.setViewportSize({width:390,height:932});
    await inspect(mode+'-mobile');
    await show(mode+'-mobile');
    await page.setViewportSize({width:1440,height:925});
    await page.click('.rv-end');
    await page.waitForSelector('.hl-lab-handwriting[data-done=true]',{timeout:165000});
    console.log('result',await page.locator('.ip-line').textContent());
    await show(mode+'-end');
    await page.click('.ip-results');
    assert.ok((await page.locator('.ip-report').textContent()).includes(pair?'poor_match':'Passed'));
    await page.click('.ip-return');
    if(pair){
      await page.click('[data-ink-rev="revised"]');
      await page.waitForFunction(()=>document.querySelector('.bench')?.dataset.file==='plain.py');
      await jump('split','limits');
      assert.equal((await data()).tick,initial.tick);
      await jump('score','done');
      await page.click('.ip-results');
      assert.ok((await page.locator('.ip-report').textContent()).includes('通过'));
      await show('pair-final');
      await page.click('.ip-return');
    }
    await page.selectOption('.ip-target','forest');
    await page.waitForFunction(()=>document.querySelector('.ip-seed')?.value==='910800');
    await jump('plan','order');
    assert.equal((await data()).ink,'0');
    await page.selectOption('.stage-head .digit-picker','mnist');
    await page.waitForFunction(()=>location.hash==='#mnist');
    assert.ok(!page.url().includes('inkSeed'));
  }
  assert.deepEqual(test.errors,[]);
}finally{
  const error=await page.locator('.rv-wait,.ip-status').first().textContent({timeout:350}).catch(()=>null);
  if(error)console.log('status:',error);
  await test.close();
}
