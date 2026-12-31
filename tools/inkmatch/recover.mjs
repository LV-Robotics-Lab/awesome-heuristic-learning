// A controlled network failure exercises manual ZIP selection. No gallery
// code ever reads the expected predictions used by this Playwright harness.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {archives,omni} from '../../docs/lab/inkmatch/hashes.js';
import {launch} from './server.mjs';

const inputs=process.env.INK_DATA;
assert.ok(inputs,'Set INK_DATA to the original Omniglot ZIP directory');
process.env.INK_BLOCK_ARCHIVES='1';
const records=new Map();
for(const name of ['numpy','arm64']){
  const file=name==='numpy'?'queries.csv':'queries-arm64.csv';
  const override=process.env[name==='numpy'?'INK_RECORDS':'INK_ARM_RECORDS'];
  const [head,...rows]=readFileSync(override||new URL(file,import.meta.url),'utf8').trim().split('\n');
  const cols=head.split(',');
  for(const line of rows){
    const row=Object.fromEntries(line.split(',').map((x,i)=>[cols[i],x]));
    records.set([name,row.split,row.episode,row.query].join(),row);
  }
}
await launch('.',async(page,base,browser)=>{
  page.setDefaultTimeout(16000);
  const data={browser,errors:[],local:[],rejected:0,retries:0,unexpectedRequests:0};
  const rawHost='raw.githubusercontent.com',cdnHost='cdn.jsdelivr.net';
  let downloads=0;
  page.on('request',r=>{
    const url=new URL(r.url());
    if([rawHost,cdnHost].includes(url.host))downloads++;
    if(r.method()!=='GET'||r.postDataBuffer())data.unexpectedRequests++;
  });
  page.on('pageerror',err=>data.errors.push(err.message));
  const root=page.locator('.bench.inkmatch');
  const get=sel=>root.locator(sel);
  const visible=async(name)=>{
    const modal=get('.im-recover');
    await modal.waitFor();
    assert.equal(await modal.locator('code').textContent(),archives[name][1]);
    assert.ok(!(await modal.textContent()).includes(name),'Do not show the local cache alias');
    const link=await modal.locator('a').getAttribute('href');
    assert.equal(link,'https://github.com/brendenlake/omniglot/blob/'+omni+'/'+archives[name][0]);
    assert.equal(await get('.step').isDisabled(),true);
    assert.equal(await get('.rv-end').isDisabled(),true);
    assert.equal(await root.getAttribute('data-winner'),'');
    assert.ok(await modal.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    const p=process.env.INK_SCREEN;
    if(p)await root.screenshot({path:resolve(p,'open-'+name+'.png')});
  };
  const choose=async(name,bad)=>{
    const path=resolve(inputs,name);
    const bytes=readFileSync(path);
    if(bad==='wrong-size'){
      await get('.im-file').setInputFiles({name,mimeType:'application/zip',buffer:bytes.subarray(0,512)});
    }else if(bad==='wrong-digest'){
      bytes[Math.floor(bytes.length/2)]^=1;
      await get('.im-file').setInputFiles({name,mimeType:'application/zip',buffer:bytes});
    }else{
      const chooser=page.waitForEvent('filechooser');
      await get('.im-file-open').click();
      await (await chooser).setFiles(path);
    }
    if(bad){
      await get('.im-recover[data-result=rejected]').waitFor();
      assert.equal(await get('.im-file-open').isEnabled(),true);
      assert.equal(await get('.rv-end').isDisabled(),true);
      assert.equal(await root.getAttribute('data-archive'),'');
      assert.equal(await root.getAttribute('data-answer'),'');
      assert.equal(await root.getAttribute('data-winner'),'');
      data.rejected++;
    }
  };
  async function decide(pow,set,ep,item){
    await page.waitForSelector('.bench.inkmatch[data-archive="file"][data-set="'+set+'"][data-episode="'+ep+'"][data-item="'+item+'"]');
    assert.equal(await get('.im-recover').count(),0);
    const row=records.get([pow,set,ep,item].join());
    if(await root.getAttribute('data-decided')!=='true')await get('.rv-end').click();
    await page.waitForSelector('.bench.inkmatch[data-decided=true]');
    const observed=await root.evaluate(n=>({...n.dataset}));
    assert.equal(observed.pow,pow);
    assert.equal(observed.operation,'review');
    assert.equal(observed.answer,row.truth);
    assert.equal(observed.flag,String(row.browser_keep==='0'));
    assert.equal(observed.archive,'file');
    const a=[];
    for(const [i,m] of ['pocket','full','lite'].entries()){
      await get('.im-method').selectOption(String(i));
      const winner=await root.getAttribute('data-winner');
      assert.equal(winner,row['browser_'+m]);
      a.push(+winner);
    }
    data.local.push({pow,set,episode:ep,item,answer:+row.truth,winners:a});
  }
  try{
    for(const [lang,width,set,ep,item,mode,file] of [
      ['en',1380,'fresh',1,5,'numpy','omni_eval.zip'],
      ['zh',320,'official',1,1,'arm64','episodes.zip']
    ]){
      await page.setViewportSize({width,height:920});
      await page.goto(base+'/?lang='+lang+'&split='+set+'&episode='+ep+'&item='+item+'&pow='+mode+'#inkmatch',{waitUntil:'domcontentloaded'});
      await visible(file);
      const first=await get('.im-recover').elementHandle();
      await get('.im-retry').click();await first.waitForElementState('hidden');
      await visible(file);data.retries++;
      await choose(file,'wrong-size');
      await choose(file,'wrong-digest');
      const count=downloads;
      await choose(file);await decide(mode,set,ep,item);
      if(set==='fresh'){
        await get('.im-suite').selectOption('expanded');
        await decide(mode,'expanded',1,1);
      }else{
        await get('.im-next').click();await decide(mode,'official',1,2);
      }
      assert.equal(downloads,count,'A loaded ZIP must satisfy subsequent requests');
    }
    assert.equal(data.unexpectedRequests,0);
    assert.deepEqual(data.errors,[]);
    assert.equal(downloads,8);
    data.blockedImageRequests=downloads;
    console.log(JSON.stringify(data,null,2));
  }catch(e){
    if(process.env.INK_SCREEN)await page.screenshot({path:resolve(process.env.INK_SCREEN,'recover-error.png')});
    console.error(data);
    throw e;
  }
});
