// Block both local fixtures and network source requests. A changed file must
// be rejected. Only a digest-matched official source can unblock the worker.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {launch} from './serve.mjs';
const folder=process.argv[2];
if(!folder)throw Error('node offline.mjs unitree');
await launch(folder,async(page,origin,chrome)=>{
  await page.route('**/media/sources/365b*.py.txt*',r=>r.abort());
  const cases=[];
  for(const [grip,name] of [['seven','365b.py'],['noesis-wide','365b-thick.py']]){
    await page.goto(origin+'/?grip='+grip+'#pen');
    const raw=readFileSync(join(folder,name)),bad=Buffer.from(raw);
    bad[7]^=1;
    const status=page.locator('.pp-offline');
    await status.waitFor({state:'visible',timeout:45000});
    const input=status.locator('input');
    await input.setInputFiles({name,mimeType:'text/plain',buffer:bad});
    await page.waitForFunction(()=>document.querySelector('.pp-offline')?.textContent.includes('differs'));
    assert.equal(await page.locator('.stage[data-pp-op]').count(),0);
    await input.setInputFiles({name,mimeType:'text/plain',buffer:raw});
    await page.waitForSelector('.stage[data-pp-grip="'+grip+'"]');
    assert.equal(await status.count(),0);
    assert.equal(await page.locator('.viewport .failure').count(),0);
    cases.push({grip,name,rejectedMutation:true,acceptedOriginal:true});
  }
  console.log(JSON.stringify({chrome,cases},null,2));
});
