import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4216/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined});
const errors=[];
const sizes=[320,375,810,1360];
try{
  for(const lang of ['en','zh'])for(const [path,n,key,group] of [
    ['experiments',39,'Adroit','hands'],['jepa',null,'Zenghao','first']
  ]){
    const p=await browser.newPage({viewport:{width:1360,height:945}});
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
    await p.goto(new URL(path+'/'+(lang==='zh'?'?lang=zh':''),base).href);
    const total=n??await p.evaluate(()=>window.catalog.entries.filter(e=>e.topic==='solved-jepa').length);
    assert.equal(await p.locator('.entry').count(),total);
    assert.equal(await p.locator('html').getAttribute('lang'),lang==='en'?'en':'zh-CN');
    if(path==='jepa'){
      assert.equal(await p.locator('tbody tr').count(),9);
      const intact=p.locator('#intact5kb');
      assert.equal(await intact.getAttribute('data-group'),'runs');
      const runner=new URL(await intact.locator('a.run').getAttribute('href'),p.url());
      assert.equal(runner.hash,'#jepa-jiufeng');
      assert.equal(runner.searchParams.get('task'),'tracking');
      assert.equal(runner.searchParams.get('revision'),'scheduled');
      assert.equal(runner.searchParams.get('layout'),'40100');
      assert.equal(runner.searchParams.get('lang'),lang==='zh'?'zh':null);
      const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('a[href]')).flatMap(a=>{
        const u=new URL(a.href);
        if(u.origin!==location.origin||!u.hash||u.pathname===location.pathname)return [];
        const id=u.hash.slice(1);
        if(['collection','citation'].includes(id))return [];
        const found=id.startsWith('notes-')?window.catalog.entries.some(e=>e.id===id.slice(6)):window.labCases[id];
        return found?[]:[a.href];
      }));
      assert.deepEqual(bad,[]);
    }
    for(const width of sizes){
      await p.setViewportSize({width,height:960});
      await p.evaluate(()=>document.fonts.ready);
      const over=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.table-wrap,.tools,.entry,.bar,.panel')]
        .filter(node=>node.scrollWidth-node.clientWidth>2).map(n=>[n.tagName,n.id,n.className,n.scrollWidth,n.clientWidth]));
      assert.deepEqual(over,[],path+' '+lang+' '+width+' '+JSON.stringify(over));
      if(dir&&(width===1360||width===375))await p.screenshot({path:dir+'/'+path+'-'+lang+'-'+width+'.png'});
    }
    const field=p.locator('input[type=search]');
    await field.fill('!no-such-policy!');
    assert.equal(await p.locator('.entry:visible').count(),0);
    assert.ok(await p.locator('#empty').isVisible());
    await field.fill(key);
    await p.locator('.tools select').selectOption(group);
    const found=await p.locator('.entry:visible').count();assert.ok(found>0&&found<total);
    const url=await p.locator('.lang').getAttribute('href');assert.equal(new URL(url).searchParams.get('q'),key);
    await p.reload();
    assert.equal(await p.locator('.entry:visible').count(),found);
    if(path==='experiments'){
      await p.locator('[value=load]').click();await p.locator('#weight').selectOption('2');
      assert.equal(await p.locator('.metric').nth(1).innerText(),'47 / 64');
      await p.locator('[value=gate]').click();assert.equal(await p.locator('.metric').last().innerText(),'26 / 32');
    }
    console.log(lang,path,total,'rows',sizes.join('/'),'px');await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
