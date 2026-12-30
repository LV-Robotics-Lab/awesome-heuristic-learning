// Recompute every physics checkpoint in Chrome. The result table and its
// digests remain outside the browser, like the native solver in sweep.py.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('lab/flow/',process.argv[2]||'http://127.0.0.1:4214/');
const ref=(await readFile(new URL('./sweep.csv',import.meta.url),'utf8')).trimEnd()
  .split('\n').slice(1).map(line=>line.split(','));
assert.equal(ref.length,100);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined});
try{
  const page=await browser.newPage();
  console.log('Chromium',browser.version());
  await page.goto(new URL('style.css',base).href);
  await page.evaluate(async()=>{
    const {Basin}=await import('./engine.js');
    const wasm=await WebAssembly.compile(await (await fetch('./mixing.wasm')).arrayBuffer());
    window.verify=async dwell=>{
      const env=new Basin(wasm,dwell);
      const checks=new Uint8Array(3200);
      for(let t=0;t<100;t++){
        env.choose(t);
        if(env.action!==1+Math.floor(t/dwell)%2)throw Error('Incorrect wall action');
        env.solve(250);
        env.score();
        const field=await crypto.subtle.digest('SHA-256',env.fields.slice());
        checks.set(new Uint8Array(field),32*t);
      }
      return [env.total,-env.rewards[99],Array.from(checks)];
    };
  });
  let reward=0,error=0;
  for(let i=0;i<100;i++){
    const [d,n,r,e,hash]=ref[i];
    assert.equal(+d,i+1);
    assert.equal(+n,Math.floor(99/+d));
    const [score,last,checks]=await page.evaluate(d=>window.verify(d),+d);
    assert.equal(createHash('sha256').update(Uint8Array.from(checks)).digest('hex'),hash,'Fields differ at D='+d);
    reward=Math.max(reward,Math.abs(score-Number(r)));
    error=Math.max(error,Math.abs(last-Number(e)));
    if(i<8||(i+1)%10===0)console.log('D='+d,score,last);
  }
  assert.ok(Math.max(reward,error)<1e-12);
  console.log('10,000 field checkpoints match. Max difference in return',reward,'final error',error);
}finally{await browser.close()}
