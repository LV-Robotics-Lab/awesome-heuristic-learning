// Test the browser's Run to end button, including a whole post-catch hour.
// The measured result may depend on the engine. Check the live result
// against the displayed local column, never against a target pass flag.
import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {launch} from './serve.mjs';
const [folder,shots='']=process.argv.slice(2);
if(!folder)throw Error('node hour.mjs unitree [shots]');
if(shots)mkdirSync(shots,{recursive:true});
await launch(folder,async(page,origin,chrome)=>{
  const tick=522,seed=1034200;
  await page.goto(origin+'/?grip=seven-hour-base&seed='+seed+'#pen');
  const base='.stage[data-pp-grip="seven-hour-base"][data-pp-seed="'+seed+'"]';
  const stage=page.locator(base);
  await stage.waitFor({state:'visible'});
  const bench=page.locator('.bench:has(.pp-method)');
  if(await bench.evaluate(el=>el.classList.contains('playing')))await bench.locator('.toggle').click();
  await bench.locator('.pp-jump').click();
  await page.waitForSelector(base+'[data-pp-tick="'+tick+'"][data-pp-op="write"]:has(.pp-jump:enabled)');
  assert.equal(await stage.getAttribute('data-pp-steps'),String(4*tick));
  await bench.locator('.pool-finish').click();
  await page.waitForSelector(base+'[data-pp-op="hour"][data-pp-verdict]:not([data-pp-verdict=""])',{timeout:420000});
  const table=page.locator('.pp-pair:not([hidden])');
  await table.waitFor({state:'visible'});
  const row=table.locator('tr[data-selected] td');
  const verdicts=await row.evaluateAll(nodes=>nodes.map(x=>x.dataset.pass));
  assert.deepEqual(verdicts.slice(0,3),['false','true','true']);
  assert.equal(verdicts[3],await stage.getAttribute('data-pp-verdict'));
  const steps=Number(await stage.getAttribute('data-pp-steps'));
  assert.equal(steps,720000+4*tick);
  assert.equal(await stage.getAttribute('data-pp-measured'),String(steps));
  assert.equal(await bench.locator('.elapsed').innerText(),(steps/200).toFixed(3)+' s');
  const values=await row.allInnerTexts();
  if(shots){
    await table.screenshot({path:join(shots,'hour-table.png')});
    await bench.screenshot({path:join(shots,'hour-end.png')});
  }
  await bench.locator('.reset').click();
  await page.waitForSelector(base+'[data-pp-op="ready"][data-pp-steps="0"]');
  assert.equal(await stage.getAttribute('data-pp-verdict'),'');
  console.log(JSON.stringify({chrome,seed,poses:8,cut:tick,steps,seconds:steps/200,
    labels:['published','Mac','Chrome','current'],values,verdicts,reset:true},null,2));
});
