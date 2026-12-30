// Verify every stroke, warped coordinate and output pixel from the same noise.
// Reference binaries are only supplied to the test page. The site never gets them.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const [data,site='http://127.0.0.1:4176/']=process.argv.slice(2);
assert(data,'Pass the output directory of reference.py and optionally a site URL');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true});
try{
  const page=await browser.newPage();
  const base=new URL('lab/ink396/',site).href;
  const files=['dev1','dev2','dev3','dev4','test4'];
  await page.route(base+'__probe',r=>r.fulfill({body:'<title>Digit check</title>',contentType:'text/html'}));
  for(const p of files){
    await page.route(base+'__'+p,r=>r.fulfill({path:join(data,p+'.bin'),contentType:'application/octet-stream'}));
  }
  await page.goto(base+'__probe');
  const stats=await page.evaluate(async files=>{
    const {revision,generate}=await import('./engine.js');
    const manifest=await (await fetch('./programs.json')).json();
    const read=async path=>new Float64Array(await(await fetch(path)).arrayBuffer());
    const stats=[];
    for(const name of files){
      const split=name.slice(0,-1),model=revision(manifest.programs[Number(name.at(-1))-1]);
      const expected=await read('__'+name),noise=await read(split+'.bin');
      const err={noise:0,curve:0,coordinates:0,pixels:0};
      let offset=0, grayDiff=0, nonblank=0;
      function check(key,v){
        const ref=expected[offset++];
        if(key==='pixels'&&Math.floor(v*255)!==Math.floor(ref*255))grayDiff++;
        err[key]=Math.max(err[key],Math.abs(v-ref));
      }
      for(let i=0;i<1000;i++){
        const s={},src=noise.subarray(i*21,i*21+21);
        const events=[...generate(s,model,Math.floor(i/100),src)];
        if(events.length!==23||events.at(-1).line!==12||s.output.length!==784)throw Error('Missing events');
        for(const v of s.x)check('noise',v);
        for(const [a,b] of s.q){check('curve',a);check('curve',b)}
        for(const [a,b] of s.z){check('coordinates',a);check('coordinates',b)}
        for(const v of s.output)check('pixels',v);
        nonblank+=Number(s.output.some(x=>x>0));
      }
      if(offset!==expected.length||noise.length!==21000)throw Error('Reference shape');
      stats.push({name,nonblank,grayDiff,err});
    }
    return stats;
  },files);
  for(const s of stats){
    console.log(s.name,s.nonblank,s.grayDiff,s.err.pixels);
    assert.equal(s.nonblank,1000);
    assert.equal(s.grayDiff,0);
    for(const e of Object.values(s.err))assert(Number.isFinite(e)&&e<2e-12);
    s.nativeSHA256=createHash('sha256').update(readFileSync(join(data,s.name+'.bin'))).digest('hex');
  }
  if(process.argv.includes('--save'))writeFileSync(new URL('./browser.json',import.meta.url),
    JSON.stringify({browser:browser.version(),images:5000,pixels:3920000,stats},null,2)+'\n');
}finally{await browser.close()}
