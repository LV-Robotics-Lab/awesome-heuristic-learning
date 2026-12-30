// HP_BROWSER=chrome node tools/gallery.mjs [site URL]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const tasks=['pen','ball','go63','fivedemos','mnist','cifar100','langid','commands','pybot','classic','flow','tanks','envpool'];
const choices=[
  ['#pen','6,144'],['#ball','210,000'],['#go63','105,412'],['#fivedemos','3,072'],
  ['#mnist','50,000'],['#imagenet','32,997'],['#hlimage','4,000'],['#cifar100','110,000'],['#langid','2,368'],['#commands','6,835'],
  ['#pybot','11,155'],['#classic','287,049'],['#flow','7.425'],['#tanks','0.218923'],['#envpool','2,339,427'],
  ['#go','545,534'],['?player=62-selected#go63','106,219'],['?player=63-start#go-check','100,987'],
  ['?player=62-start#go-check','120,951'],['?grip=adjusted#pen','17.6'],
  ['#ant','5,000'],['?control=gait#ant','50,000'],['?control=cheetah&policy=staged#envpool','5,000'],
  ['?control=cheetah&policy=envpool#envpool','2,816']
];
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader']});
let count=0;
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const width of [1440,375,320]){
    await page.setViewportSize({width,height:width===1440?920:810});
    const zh=width!==1440;
    for(const [route,expected] of width===320?choices.slice(0,4):choices){
      const url=new URL(route,base);
      if(zh)url.searchParams.set('lang','zh');
      await page.goto('about:blank');
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const button=page.locator('button.check-toggle');
      assert.equal(await button.textContent(),zh?'复现核对':'Verification');
      const tabs=page.locator('.lab-tabs a');
      assert.deepEqual(await tabs.evaluateAll(aa=>aa.map(a=>a.hash.slice(1))),tasks);
      assert.equal(await tabs.evaluateAll(aa=>new Set(aa.map(a=>a.offsetTop)).size),1);
      assert.equal(await button.getAttribute('aria-expanded'),'false');
      await button.click();
      const box=page.locator('#run-checks');
      await box.waitFor();
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      assert.ok((await box.textContent()).includes(expected),route);
      const links=await box.evaluate(el=>{
        if(el.scrollWidth>el.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)
          throw Error('Horizontal overflow on '+location.href);
        return [...el.querySelectorAll('a')].map(a=>a.href);
      });
      assert.equal(links.length,3);
      const prefix='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/';
      for(const u of links)
        assert.ok(u.startsWith(prefix)&&existsSync(new URL('../'+u.slice(prefix.length).split('#')[0],import.meta.url)),u);
      await button.press('Escape');
      await box.waitFor({state:'hidden'});
      count++;
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Verified',count,'routes and widths with one row of',tasks.length,'tasks.');
}finally{await browser.close()}
