/** Exhaustive comparison of the unmodified author WebAssembly. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const args=process.argv.slice(2),option=k=>args.includes(k)?args[args.indexOf(k)+1]:undefined;
const root=option('--idx'),count=Number(option('--count')||10000);
assert.ok(root&&count>0&&count<=10000,'Pass --idx /directory/containing/official/idx/files');
const source=new URL('../../docs/lab/ftlc/',import.meta.url);
const hash=buf=>createHash('sha256').update(buf).digest('hex');
function read(key,expected,header){
  const raw=readFileSync(join(root,'t10k-'+key+'-ubyte.gz'));
  assert.equal(hash(raw),expected);
  const data=gunzipSync(raw);
  assert.equal(data.readInt32BE(4),10000);
  assert.equal(data.length,header+10000*(header===16?784:1));
  return data.subarray(header);
}
const images=read('images-idx3','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6',16);
const labels=read('labels-idx1','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6',8);
const published={
  stroke:'055ae478b7533618a96929d2b27695f76e9b1613c40c4b33be389668bd21ebfa',
  jointspin:'0f319e4eb2d119e538e9893a46aab4ae3a34cc5e882569235560aff5182a8ac0'
};
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
    '--disable-component-update','--disable-gpu','--renderer-process-limit=1']});
const result={chrome:browser.version(),count,rows:[],closed:false};
try{
  const page=await browser.newPage();
  const host='http://127.0.0.1:4311/';
  await page.route(/^http:\/\/127\.0\.0\.1:4311\//,route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if(!path)return route.fulfill({body:'<!doctype html><title>FTLC comparison</title>',contentType:'text/html'});
    if(path==='pixels')return route.fulfill({body:images,contentType:'application/octet-stream'});
    if(['source.js','pixels.js'].includes(path))return route.fulfill({body:readFileSync(new URL(path,source)),contentType:'text/javascript'});
    return route.abort();
  });
  await page.goto(host);
  for(const id of ['stroke','jointspin']){
    await page.evaluate(async id=>{
      const {obtain}=await import('./source.js');
      const {rotate}=await import('./pixels.js');
      const pair=await obtain(id);
      const {instance}=await WebAssembly.instantiate(pair.wasm);
      const m=instance.exports;
      m._initialize();
      const PixelType=id==='stroke'?Uint8Array:Int32Array;
      const input=new PixelType(m.memory.buffer,m.pixels.value,784);
      const pixels=new Uint8Array(await(await fetch('./pixels')).arrayBuffer());
      window.evaluate=({angle,pivot,count})=>{
        const labels=[],begin=performance.now();
        let clipped=0;
        for(let i=0;i<count;i++){
          const orig=pixels.subarray(i*784,(i+1)*784);
          const x=rotate(orig,angle,pivot);
          clipped+=Number(x.clipped);
          input.set(x.pixels);
          const y=m.f(m.pixels.value);
          if(y<0||y>9)throw Error('Output range');
          labels.push(y);
        }
        return {labels,clipped,ms:performance.now()-begin};
      };
    },id);
    let baseline;
    const trials=[[0,13.5]];
    if(id==='jointspin'&&!args.includes('--upright-only')){
      for(const pivot of [13.5,14])for(const angle of [90,180,270])trials.push([angle,pivot]);
    }
    for(const [angle,pivot]of trials){
      const q=await page.evaluate(o=>window.evaluate(o),{angle,pivot,count});
      const y=Buffer.from(q.labels);
      const sha256=hash(y);
      if(!angle)baseline=y;
      let correct=0,changed=0;
      const sixNine={sixCorrect:0,nineCorrect:0,sixAsNine:0,nineAsSix:0};
      for(let i=0;i<count;i++){
        const a=labels[i],b=y[i];
        correct+=Number(a===b);changed+=Number(baseline[i]!==b);
        if(a===6&&b===6)sixNine.sixCorrect++;
        if(a===9&&b===9)sixNine.nineCorrect++;
        if(a===6&&b===9)sixNine.sixAsNine++;
        if(a===9&&b===6)sixNine.nineAsSix++;
      }
      const row={id,angle,pivot,cap:255,correct,changed,clipped:q.clipped,sha256,...sixNine};
      result.rows.push(row);
      console.log(id,angle,pivot,correct,changed,sha256,(q.ms/1000).toFixed(2)+' s');
      if(count===10000){
        assert.equal(sha256,published[id]);assert.equal(correct,id==='stroke'?9912:9641);
        if(id==='jointspin')assert.deepEqual(sixNine,{sixCorrect:863,nineCorrect:915,sixAsNine:64,nineAsSix:56});
      }
      assert.equal(changed,0);
    }
  }
}finally{
  await browser.close();result.closed=true;
}
if(args.includes('--save')&&count===10000&&result.rows.length===8)writeFileSync(new URL('rotations.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
