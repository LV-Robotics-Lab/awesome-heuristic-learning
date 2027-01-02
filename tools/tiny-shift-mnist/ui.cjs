const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:4325/';
const save=process.argv[3];
(async()=>{
 const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
 try{
 for(const width of [1310,375,320,865,1050]){
 const page=await b.newPage({viewport:{width,height:920},reducedMotion:'reduce'});
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>console.error(e.stack));
 const $=s=>page.locator(s).first();
 const q=s=>$('.ts-'+s);
 const done=()=>$('.bench[data-done=true]').waitFor();
 const capture=async name=>{if(save)await $('.bench').screenshot({path:save+'/'+width+'-'+name+'.png'})};
 await page.goto(url+'?tsImage=259'+([320,865].includes(width)?'&lang=zh':'')+'#tiny-shift-mnist',{waitUntil:'domcontentloaded'});
 await $('.bench[data-shift="0,0"]').waitFor();
 await $('.rv-end').click();
 await done();
 assert.equal(await $('.bench').getAttribute('data-hits'),'72');
 assert.equal(await $('.bench').getAttribute('data-scored'),'81');
 await capture('done');
 await q('jump').click();
 assert.equal(await $('.bench').getAttribute('data-prediction'),'0');
 assert.equal(await $('.bench').getAttribute('data-shift'),'0,-4');
 await capture('lost');
 await $('.rv-seek').fill('9');
 await capture('dials');
 assert.equal(await $('.bench').getAttribute('data-prediction'),'');
 assert.equal(await $('.bench').getAttribute('data-scored'),'0');
 assert.equal(await page.locator('.ts-grid button[data-verdict=ok],.ts-grid button[data-verdict=miss]').count(),0);
 await $('.rv-seek').fill('8');await capture('edge');
 await q('inspect').click();await q('position input').fill('179');
 assert.equal(await page.locator('.ts-bytegrid>div').count(),10);
 await capture('weights');await page.keyboard.press('Escape');
 await $('.ts-grid button[data-at="0"]').click();
 assert.equal(await $('.bench').getAttribute('data-prediction'),'6');
 const overflow=await page.evaluate(()=>[...document.querySelectorAll('.ts-study,.ts-line,.ts-actions,.ts-transform,.ts-trials,.ts-grid,.stage-head')].filter(el=>el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2).map(el=>[el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]) );
 console.log(width,'max box overflow',JSON.stringify(overflow));assert.deepEqual(overflow,[]);
 await $('button[data-version="raw"]').click();assert.equal((await page.locator('.rv-raw pre code').allTextContents()).join('\n').length,358);
 await $('button[data-version="trace"]').click();
 await q('image').selectOption('241');await $('.rv-end').click();await done();
 assert.equal(await $('.bench').getAttribute('data-hits'),'0');
 if(width===1310||width===320){
   for(const [size,label] of [[299,0],[260,6],[339,6],[358,6]]){
     await q('model').selectOption(String(size));
     await q('image').selectOption('259');
     await $('.rv-end').click();await done();
     assert.equal(await $('.ts-centre').textContent(),String(label));
   }
   await q('draw').click();const input=await q('input').boundingBox();
   await page.mouse.move(input.x+input.width*.5,input.y+input.height*.26);
   await page.mouse.down();await page.mouse.move(input.x+input.width*.5,input.y+input.height*.75,{steps:10});await page.mouse.up();
   await $('.rv-end').click();await done();
   await capture('ink');
   assert.equal(await $('.bench').getAttribute('data-scored'),'81');
   await q('image').selectOption('3');await $('.rv-end').click();await done();
   assert.equal(await $('.bench').getAttribute('data-hits'),'81');
 }
 await page.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
