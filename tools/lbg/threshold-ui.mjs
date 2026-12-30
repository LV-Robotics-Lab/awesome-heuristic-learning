import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {start} from '../adroit/chrome.mjs';
const base=process.argv[2]||'http://127.0.0.1:4216/';
const out=process.env.SNAPSHOTS;
if(out)mkdirSync(out,{recursive:true});
const {examples}=JSON.parse(readFileSync(new URL('./rounded.json',import.meta.url)));
const browser=await start();
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  page.setDefaultTimeout(24000);
  const snap=async key=>{if(out)await page.locator('.bench').screenshot({path:out+'/'+key+'.png'})};
  for(const lang of ['en','zh']){
    await page.goto(base+'?env=acro&policy=treeyeert&start=1000&lang='+lang+'#classic');
    await page.locator('.classic canvas').waitFor();
    const selectors=page.locator('.cl-controls select');
    assert.equal(await selectors.nth(1).inputValue(),'treeyeert');
    await page.locator('.cl-flip').click();
    assert.match(await page.locator('.elapsed').first().textContent(),/^58 /);
    assert.equal(await page.locator('.measure b').first().innerText(),'1');
    assert.equal(await page.locator('.cl-threshold').getAttribute('data-flip'),'on');
    for(const width of [1366,834,390,320]){
      await page.setViewportSize({width,height:900});
      await page.waitForTimeout(100);
      const fit=await page.evaluate(()=>Array.from(document.querySelectorAll('.classic,.classic>div')).map(a=>[a.className,a.clientWidth,a.scrollWidth,a.clientHeight,a.scrollHeight]));
      assert.ok(fit.every(([,w,v,h,k])=>v<=w+1&&k<=h+1),JSON.stringify(fit));
      await snap(lang+'-flip-'+width);
    }
    await page.setViewportSize({width:1300,height:880});
    await page.locator('.step').click();
    assert.match(await page.locator('.watch output').innerText(),/N·m/);
    await page.locator('.step').click();
    assert.match(await page.locator('.elapsed').first().innerText(),/^59 /);
    await page.locator('.exec-button').click();
    assert.match(await page.locator('.exec-list').innerText(),/acroStep/);
    await page.locator('.exec-button').click();
    await page.locator('[data-version=raw]').click();
    await page.waitForFunction(()=>document.querySelector('.compact')?.textContent?.includes('def action(obs, t)'));
    assert.equal(await page.locator('.compact').evaluate(e=>e.firstChild.textContent),readFileSync(new URL('../../docs/lab/classic/threshold.py.txt',import.meta.url),'utf8'));
    await page.locator('[data-version=trace]').click();
    if(lang==='en'){
      for(const [key,runs] of Object.entries(examples)){
        const [m,k]=key.split('-');
        const rows=await page.evaluate(([motor,limit])=>{
          const [,,seed,threshold,power]=document.querySelectorAll('.classic select');
          const use=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))};
          use(power,motor);use(threshold,limit);
          return Array.from(seed.options,o=>{
            use(seed,o.value);
            document.querySelector('.cl-legend button').click();
            const data=Array.from(document.querySelectorAll('.measure b'),v=>v.textContent);
            return [parseInt(document.querySelector('.stage-head .elapsed').textContent),+data[0],+data.at(-1),document.querySelector('.cl-event').dataset.ok==='true'];
          });
        },[String(Math.round(+m*100)),k==='None'?'off':k]);
        assert.deepEqual(rows,runs.map(r=>[r.steps,r.flips.length,r.score,!!r.terminal]));
        console.log(key,rows.length);
      }
    }
    const changes=page.locator('.cl-threshold select');
    await changes.nth(0).selectOption('52');
    await changes.nth(1).selectOption('110');
    await selectors.nth(2).selectOption('1033');
    await page.locator('.cl-legend button').click();
    assert.match(await page.locator('.elapsed').first().textContent(),/^500 /);
    await snap(lang+'-timeout');
    await changes.nth(0).selectOption('21');
    await page.locator('.cl-legend button').click();
    assert.equal(await page.locator('.cl-event').getAttribute('data-ok'),'true');
    await snap(lang+'-early');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/634,746/);
    await selectors.nth(1).selectOption('improved');
    assert.equal(await page.locator('.cl-flip').isVisible(),false);
    assert.doesNotMatch(page.url(),/power=|threshold=/);
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/287,049/);
    console.log(lang,'interactive and four viewport checks passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
