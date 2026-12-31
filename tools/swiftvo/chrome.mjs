import {launch,base,arg} from './tools.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileSHA} from '../../docs/lab/swiftvo/pin.js';
const shot=arg('--screens');
const browser=await launch();
const errors=[],results={browser:browser.version(),layout:[],rejected:0};
try{
 const page=await browser.newPage({viewport:{width:1360,height:1000},reducedMotion:'reduce'});
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='HEAD')errors.push(r.method()+' '+r.url())});
 const el=selector=>page.locator('.swiftvo '+selector),bench=page.locator('.bench.swiftvo');
 const data=()=>bench.evaluate(x=>({...x.dataset}));
 const wait=async css=>{
   await page.waitForSelector('.swiftvo'+css+', .swiftvo .rv-wait small',{timeout:40000});
   if(await el('.rv-wait small').count())throw Error(await el('.rv-wait').innerText());
 };
 const click=s=>el(s).click(),tab=n=>click('[data-tab="'+n+'"]');
 const show=async i=>{
   await el('.rv-seek').evaluate((x,i)=>{x.value=i;x.dispatchEvent(new Event('input',{bubbles:true}))},i);
   assert.equal(+(await data()).cursor,i);
 };
 const capture=async name=>{if(shot)await bench.screenshot({path:shot+'/'+name+'.png'})};
 const check=async (line,frame,poses)=>{
   const d=await data();
   assert.equal(d.voLine,''+line);assert.equal(d.voFrame,''+frame);assert.equal(d.voPoses,''+poses);
   assert.equal(await el('.rv-row.on').getAttribute('data-pos'),String(line));
   assert.equal(await el('.rv-location').textContent(),'L'+line);
   assert.equal(await el('.exec-no').textContent(),'#'+(+d.cursor+1));
   assert.equal(await el('.vo-frame').inputValue(),String(frame));
   if(frame<poses)assert.equal(await el('.vo-foot output').getAttribute('title').then(s=>s.split(' / ').length),3);
 };
 async function layouts(lang){
   for(const w of [320,390,720,840,1100,1360]){
     await page.setViewportSize({width:w,height:970});
     for(let n=0;n<4;n++){
       await tab(n);
       const x=await bench.evaluate(box=>{
         const sel=['.stage','.stage-head','.rv-main','.vo-wrap','.vo-tabs','.vo-bar','.vo-pick','.vo-camera',
           '.vo-foot','.vo-read','.vo-path','.vo-cal','.vo-help','.editor-head','.tools','.measure','.vo-terms','.vo-heads'];
         const bad=[];
         for(const s of sel){
           const el=box.querySelector(s);
           if(!el||el.clientWidth===0)continue;
           if(el.scrollWidth>el.clientWidth+1)bad.push([s,el.scrollWidth,el.clientWidth]);
           if(['.vo-path','.vo-camera'].includes(s)&&el.scrollHeight>el.clientHeight+1)bad.push([s,el.scrollHeight,el.clientHeight]);
         }
         for(const s of ['.vo-view','.vo-charts canvas']){
           const e=box.querySelector(s);if(!e.clientWidth)continue;
           if(e.clientWidth<110||e.clientHeight<65)bad.push([s,e.clientWidth,e.clientHeight]);
           if(s==='.vo-view'&&Math.abs(e.clientWidth-e.clientHeight*16/9)>2)bad.push(['aspect',e.clientWidth,e.clientHeight]);
         }
         return bad;
       });
       if(x.length)errors.push([lang,w,n,x]);
       if([320,1360].includes(w)&&n<3)await capture(lang+w+'-'+n);
     }
     results.layout.push(lang+w);
   }
   await tab(0);
 }
 await page.goto(new URL('#swiftvo',base).href);
 await wait('[data-vo-frame="0"][data-cursor="-1"]');
 assert.equal((await data()).voLive,'true');
 for(const [i,line]of [9,31,31,31,52,70,94,179,179,216,222].entries()){
   await click('.step');await wait('[data-cursor="'+i+'"]');await check(line,0,i===10?1:0);
   if(i>=1&&i<=3){
     assert.equal((await data()).voLag,''+[0,1,4,12][i]);assert.match(await el('.vo-pair').innerText(),/padded/);
   }
 }
 await click('.toggle');await wait('[data-vo-frame="1"]');await click('.toggle');
 const paused=await data();await page.waitForTimeout(180);assert.equal((await data()).cursor,paused.cursor);
 await click('.rv-end');await wait('[data-done="true"]');await check(222,24,25);
 assert.equal((await data()).cursor,'274');
 const v=async()=>el('.vo-foot output').getAttribute('title').then(s=>s.split(' / ').map(Number));
 const end=await v();
 for(const [i,t]of [-.019472508649532524,.0261857517364188,-.5310185353211468].entries())assert.ok(Math.abs(end[i]-t)<1e-12);
 results.end=end;
 for(let k=0;k<25;k++){
    for(const [i,l]of [9,31,31,31,52,70,94,179,179,216,222].entries()){
      await show(k*11+i);await check(l,k,i===10?k+1:k);
      if(i===5||i===10)assert.equal((await data()).voLag,'0');
    }
 }
 await click('.exec-button');assert.equal(await el('.exec-list li').count(),275);
 await el('.exec-list li button').nth(12*11+3).click();
 await check(31,12,12);assert.equal((await data()).voLag,'12');
 if(await el('.exec-list').isVisible())await click('.exec-button');
 await click('.vo-old');assert.equal((await data()).voSeen,'0');
 await click('.vo-old');assert.equal((await data()).voSeen,'12');
 await show(12*11+10);
 const middle=await v();
 for(const lag of [1,4,12,0]){
   await el('.vo-lag').selectOption(String(lag));
   await click('.vo-old');assert.equal(+(await data()).voSeen,12-(lag||1));
   await click('.vo-old');assert.equal(+(await data()).voSeen,12);
 }
 const before=await data();
 await el('.vo-view').click({position:{x:115,y:92}});
 const matched=await data();assert.notEqual(before.voCell,matched.voCell);
 await el('.vo-view').press('ArrowRight');assert.equal(+(await data()).voCell,+matched.voCell+1);
 assert.deepEqual(await v(),middle);
 await tab(2);
 for(const [head,size]of [465,354,246].entries()){
    await click('[data-head="'+head+'"]');const s=el('.vo-terms input');assert.equal(await s.getAttribute('max'),String(size-1));
    await click('.vo-ahead');assert.equal(await s.inputValue(),'1');
    await s.press('End');assert.equal(await s.inputValue(),String(size-1));
    assert.equal(await el('.vo-at').textContent(),size+' / '+size);
    assert.ok(await el('.vo-coeff tr:nth-child(3) td:nth-child(2)').getAttribute('title'));
 }
 await click('.vo-source');assert.equal((await data()).mode,'raw');assert.equal(await el('.rv-srcrow.rv-hot i').innerText(),'216');
 const txt=await el('.rv-srcrow code').evaluateAll(ns=>ns.map(n=>n.textContent===' '?'':n.textContent).join('\n'));
 assert.equal(createHash('sha256').update(txt).digest('hex'),fileSHA);
 await click('[data-version=guide]');assert.match(await el('.rv-guide .rv-hot h4').innerText(),/^L222/);
 await click('[data-version=trace]');await tab(0);
 await show(274);await layouts('en');
 await el('.vo-frame').selectOption('12');await wait('[data-vo-detail=true][data-vo-frame="12"][data-cursor="-1"]');
 assert.equal(new URL(page.url()).searchParams.get('voFrame'),'442');
 await click('.step');await wait('[data-cursor="0"]');assert.equal((await data()).voPoses,'12');
 await click('.rv-end');await wait('[data-done=true]');await check(222,12,13);assert.deepEqual(await v(),middle);
 results.detail=1+ +(await data()).cursor;assert.equal(results.detail,661);
 await click('.exec-button');assert.equal(await el('.exec-list li').count(),661);await click('.exec-button');
 await click('.reset');await wait('[data-cursor="-1"]');
 await click('.step');await wait('[data-cursor="0"]');assert.equal((await data()).voPoses,'12');
 await el('.vo-mode').selectOption('stream');await wait('[data-vo-detail=false][data-cursor="-1"]');
 assert.ok(!new URL(page.url()).searchParams.has('voFrame'));
 const upload=async files=>el('.vo-file').setInputFiles(files);
 const paths=Array.from({length:13},(_,i)=>fileURLToPath(new URL('../../docs/lab/swiftvo/vbr/'+(442-i)+'.png',import.meta.url)));
 await upload([paths[0]]);await el('.vo-error').waitFor({state:'visible'});results.rejected++;
 assert.equal(await el('.vo-frame option').count(),25);
 await upload(paths);await el('.vo-origin').filter({hasText:'430.png'}).waitFor();
 await click('.rv-end');await wait('[data-done=true]');await check(222,12,13);assert.deepEqual(await v(),middle);
 await tab(1);assert.ok(await el('.vo-gtname').isHidden());await tab(3);await click('.vo-restore');
 await el('.vo-origin').filter({hasText:'Campus'}).waitFor();
 await wait('[data-cursor="-1"]');assert.equal(await el('.vo-frame option').count(),25);
 await page.goto(new URL('?lang=zh&voFrame=454#swiftvo',base).href);
 await wait('[data-vo-detail=true][data-vo-frame="24"]');await click('.rv-end');await wait('[data-done=true]');
 await check(222,24,25);assert.deepEqual(await v(),end);assert.equal(await el('[data-tab="0"]').innerText(),'相机');
 await layouts('zh');
 await tab(1);
 assert.equal(await el('.vo-positions tr').last().locator('td').nth(2).innerText(),(-.414906373139*180/Math.PI).toFixed(3)+'°');
 await tab(0);await el('.vo-lag').selectOption('12');await click('.vo-old');await capture('lag12');
 assert.deepEqual(errors,[]);console.log(JSON.stringify(results,null,2));
}finally{await browser.close()}
