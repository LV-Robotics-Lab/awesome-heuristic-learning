// Pass only the original v2-head.tar and data.pt. The test controls delivery
// of those bytes using a loopback server. All computations use the live worker.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const [archive,checkpoint,site='http://127.0.0.1:4214/',captures]=process.argv.slice(2);
const [tar,weights]=await Promise.all([readFile(archive),readFile(checkpoint)]);
const prefix=1272832;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(tar),'bf7781ccf2a9086a18d4d7153ab7e3e645e28f54fee8fe875e37a9289e2eedcd');
assert.equal(sha(weights),'a4464d7572c30c4390dc0676ef354e207d60446f52ada644ebe590c4a21ff001');
assert.equal(sha(weights.subarray(0,prefix)),'7dd536fa5b2dae2886eace5334bac2b22fce76e79afc5723d7e92c69cf571d10');
if(captures)await mkdir(captures,{recursive:true});
let mode='slow',requests=[],releasePrefix,releaseHead;
const dictGate=new Promise(r=>releasePrefix=r),headGate=new Promise(r=>releaseHead=r);
const serve=createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Headers','Range');
  res.setHeader('Cache-Control','no-store');
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
  const offset=Number(req.headers.range?.match(/^bytes=(\d+)-$/)?.[1]||0);
  requests.push({mode,offset});
  const data=weights.subarray(offset);
  if(mode==='slow'){
    res.write(weights.subarray(0,64*1024));
    await dictGate;
    res.write(weights.subarray(64*1024,prefix));
    await headGate;
    res.end(weights.subarray(prefix));return;
  }
  if(mode==='corrupt-dict'||mode==='corrupt-head'){
    const bad=mode==='corrupt-dict'?prefix-1:prefix;
    res.write(weights.subarray(0,bad));
    res.write(Buffer.from([weights[bad]^1]));
    res.end(weights.subarray(bad+1));return;
  }
  if(mode==='resume'&&!offset){
    // A short response must be resumed at the first missing byte.
    res.end(weights.subarray(0,prefix+31337));return;
  }
  if(offset){
    res.writeHead(206,{'Content-Range':'bytes '+offset+'-'+(weights.length-1)+'/'+weights.length});
  }
  res.end(data);
});
await new Promise(resolve=>serve.listen(0,'127.0.0.1',resolve));
const fixture='http://127.0.0.1:'+serve.address().port+'/data.pt';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(45000);
  await page.route('https://huggingface.co/datasets/vaishaal/ImageNetV2/**',async route=>{
    const request=route.request();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'range'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const [,a,b]=request.headers().range.match(/bytes=(\d+)-(\d+)/);
    assert(+b<tar.length);
    await route.fulfill({status:206,body:tar.subarray(+a,+b+1),headers});
  });
  // Change just the resource URL, leaving digest checks and all worker logic intact.
  await page.route('**/lab/imagenet/engine.js*',async route=>{
    // Use the same browser network path as the viewer when checking Pages.
    // Playwright's APIRequestContext can have different proxy settings.
    const tab=await browser.newPage();
    let code;
    try{
      const response=await tab.goto(route.request().url(),{waitUntil:'commit'});
      assert.equal(response.status(),200);
      code=await response.text();
    }finally{await tab.close()}
    const changed=code.replace(/export const weightsURL='[^']+';/,'export const weightsURL='+JSON.stringify(fixture)+';');
    assert.notEqual(code,changed);
    await route.fulfill({status:200,contentType:'text/javascript',body:changed});
  });
  await page.addInitScript(()=>{
    window.events=[];
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        if(!String(args[0]).includes('imagenet'))return;
        this.addEventListener('message',({data:m})=>{
          if(m.ev||m.error||m.pending!==undefined){
            events.push({session:m.session,line:m.ev?.line,pending:m.pending,error:m.error,
              calls:m.ev?.calls?.map(c=>c.path),side:m.ev?.side,n:m.ev?.n});
          }
        });
      }
    };
  });
  const root=page.locator('.bench.imnet'),q=s=>root.locator(s);
  const stage=(n,attr='stage')=>page.waitForFunction(([num,a])=>
    document.querySelector('.imnet')?.dataset[a]===String(num),[n,attr]);
  const until=state=>page.waitForFunction(s=>document.querySelector('.imnet .runstate')?.textContent===s,state);
  const freeze=()=>root.evaluate(el=>JSON.stringify([
    el.dataset.stage,el.dataset.pending,el.innerText,
    ...[...el.querySelectorAll('canvas')].map(c=>c.toDataURL())]));
  const checkHidden=async()=>{
    assert(await q('.im-truth').isHidden());assert(await q('.im-ranks').isHidden());
    assert.equal(await q('.im-ranks li').count(),0);
  };
  const events=()=>page.evaluate(()=>window.events);
  const waitMessage=key=>page.waitForFunction(k=>window.events.some(e=>e.line===k),key);
  const capture=async id=>{if(captures)await root.screenshot({path:captures+'/'+id+'.png'})};
  async function fresh(next){
    mode=next;
    await page.goto('about:blank');
    await page.goto(new URL('?photo=11#imagenet',site).href,{waitUntil:'domcontentloaded'});
    await q('.speed select').selectOption('fast');
  }
  async function answer(){
    await until('Finished');
    assert.equal(await q('.im-ranks li').first().locator('span').textContent(),'giant panda');
  }
  await fresh('slow');
  await stage(4,'pending');
  assert.equal(await root.getAttribute('data-stage'),'3');
  assert.deepEqual((await events()).filter(e=>e.line===3).map(e=>e.n),[480,384,288,204,144,102,72,51,36]);
  assert(!(await events()).some(e=>e.line>=4));
  await checkHidden();await capture('dictionary');
  await q('.toggle').click();
  const frozen=await freeze();
  releasePrefix();await waitMessage(4);
  assert.equal(await freeze(),frozen,'Dictionary finished during pause');
  await q('.step').click();await stage(4);
  await q('.step').click();await stage(5);
  assert.match(await q('.im-layers output').textContent(),/Pattern/);
  await checkHidden();
  await q('.toggle').click();await stage(7,'pending');
  assert.equal(await root.getAttribute('data-stage'),'6');
  assert(!(await events()).some(e=>e.line>6));
  await checkHidden();await capture('classifier');
  await q('.toggle').click();
  const held=await freeze();
  releaseHead();await waitMessage(7);
  assert.equal(await freeze(),held,'Head finished during pause');
  await q('.step').click();await stage(7);
  await checkHidden();await q('.toggle').click();await answer();
  const calls=(await events()).flatMap(e=>e.calls||[]);
  const sequence=['e.scale','digest(dictionary)','engine.unpack','e.assign','e.pool','digest(data.pt)','e.center','e.score','e.final'];
  const indices=sequence.map(name=>calls.findIndex(c=>c.endsWith(' › '+name)));
  assert(indices.every((n,i)=>n>=0&&(!i||n>indices[i-1])),JSON.stringify({indices,calls}));
  assert.equal(requests.length,1);
  console.log('Nine edge scales before prefix, matched patches and pooled features before full data, frozen receivers, scores after verification.');
  await fresh('corrupt-dict');await until('Unavailable');await checkHidden();
  assert.match(await q('.im-progress').getAttribute('title'),/Dictionary digest/);
  assert(!(await events()).some(e=>e.line>=4));
  mode='resume';await q('.toggle').click();await answer();
  assert.deepEqual(requests.filter(r=>r.mode==='resume').map(r=>r.offset),[0,prefix+31337]);
  await fresh('corrupt-head');await until('Unavailable');await checkHidden();
  assert.match(await q('.im-progress').getAttribute('title'),/model digest/);
  assert((await events()).some(e=>e.line===6));
  assert(!(await events()).some(e=>e.line>=7));
  const count=requests.length;
  await q('.im-binary').setInputFiles(checkpoint);await answer();
  assert.equal(count,requests.length);
  assert.deepEqual(errors,[]);
  console.log('Both digest failures, retry, byte range resume and local-file recovery passed.');
}finally{
  releasePrefix();releaseHead();
  await browser.close();serve.closeAllConnections();serve.close();
}
