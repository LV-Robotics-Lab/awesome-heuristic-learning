// Browser smoke tests for the static index. Supply a URL ending in /docs/wsp/.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const url=process.argv[2]||'http://127.0.0.1:8000/docs/wsp/';
const {works,categories}=JSON.parse(readFileSync(new URL('../../data/wsp.json',import.meta.url),'utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run','--disable-sync',
  '--renderer-process-limit=1','--num-raster-threads=1'
]});
try{
  const page=await browser.newPage({acceptDownloads:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(14000);
  const shown=page.locator('.entry:not([hidden])');
  const group=k=>page.locator('.choices button[value="'+k+'"]');
  const field=page.locator('input[type=search]');
  const measure=async()=>{
    const bad=await page.evaluate(()=>[...document.querySelectorAll('html,.entry:not([hidden]),.choices,.criteria,.tools')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className||e.tagName));
    assert.deepEqual(bad,[]);
  };
  for(const [width,height] of [[320,740],[390,844],[834,920],[1366,840]]){
    await page.setViewportSize({width,height});
    for(const lang of ['en','zh']){
      await page.goto(url+(lang==='zh'?'?lang=zh':''));
      await page.waitForSelector('#manicycle');
      assert.equal(await shown.count(),works.length);
      await measure();
      await page.locator('.criteria summary').click();
      await measure();
      await page.locator('.criteria summary').click();
      const rows=await shown.evaluateAll(nodes=>nodes.map(n=>({
        id:n.id,heading:n.querySelector('h3').textContent,
        reason:n.querySelector('.rationale p').textContent,
        refs:[...n.querySelectorAll('.links a')].map(a=>a.getAttribute('href')),
        relatives:[...n.querySelectorAll('.relation')].map(a=>a.hash.slice(1))
      })));
      const byId=new Map(rows.map(row=>[row.id,row]));
      for(const row of works){
        const actual=byId.get(row.id);
        assert.equal(actual.heading,row.title);
        assert.equal(actual.reason,row.reason[lang==='zh'?1:0]);
        assert.deepEqual(actual.refs,[...new Set([row.source,row.evidence,row.material].filter(Boolean))]);
        if(row.duplicateOf){
          assert.deepEqual(actual.relatives,[row.duplicateOf]);
          assert.ok(byId.get(row.duplicateOf).relatives.includes(row.id));
        }
      }
      for(const key of Object.keys(categories)){
        await group(key).click();
        assert.equal(await shown.count(),works.filter(item=>item.category===key).length);
        assert.equal(new URL(page.url()).searchParams.get('group'),key);
      }
      await group('').click();
      await field.fill('ManiCycle 实机');
      assert.ok(await page.locator('#manicycle').isVisible());
      await field.fill('WSP-no-match-000000');
      assert.equal(await shown.count(),0);
      await page.locator('.reset').click();
      assert.equal(await shown.count(),works.length);
      assert.ok(await field.evaluate(e=>e===document.activeElement));
      await group('cross').click();
      await field.fill('weightcode');
      assert.equal(await shown.count(),1);
      await shown.locator('h3 a').click();
      await page.waitForURL(u=>u.hash==='#weightcode');
      await page.locator('.lang').click();
      await page.waitForSelector('#weightcode');
      assert.equal(await field.inputValue(),'weightcode');
      assert.equal(await shown.count(),1);
      assert.equal(await page.getAttribute('html','lang'),lang==='en'?'zh-CN':'en');
      await page.locator('#weightcode .relation').click();
      await page.waitForURL(u=>u.hash==='#weightcode-2');
      await page.locator('#weightcode-2 .relation').click();
      await page.waitForURL(u=>u.hash==='#weightcode');
      assert.ok(await page.locator('#weightcode').isVisible());
    }
    console.log(width+' × '+height+' · both languages and all groups passed');
  }
  await page.goto(url+'?lang=zh&group=core&q=wrong#weightcode');
  await page.waitForSelector('#weightcode');
  assert.ok(await page.locator('#weightcode').isVisible());
  assert.equal(await shown.count(),works.length);
  await page.goto(url+'?group=__proto__&q=%3Csvg');
  assert.equal(await shown.count(),0);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('a[download]').click()]);
  assert.deepEqual(readFileSync(await download.path()),readFileSync(new URL('../../docs/wsp/works.csv',import.meta.url)));
  assert.deepEqual(errors,[]);
  console.log('Source links, reasons, version pairs, deep links and CSV verified');
}finally{await browser.close()}
