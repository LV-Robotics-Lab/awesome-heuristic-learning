// HP_BROWSER=chrome node tools/imagenet/check.mjs v2-head.tar results.csv [base URL]
import {readFile,writeFile,appendFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [archive,output,root='http://127.0.0.1:4214/']=process.argv.slice(2);
const base=new URL('lab/imagenet/',root);
const local=path=>new URL(path,import.meta.url);
const raw=await readFile(archive);
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(raw),'bf7781ccf2a9086a18d4d7153ab7e3e645e28f54fee8fe875e37a9289e2eedcd');
const native=(await readFile(local('native.csv'),'utf8')).trim().split('\n').slice(1).map(r=>r.split(','));
const pixelsOnly=!!process.env.PIXELS_ONLY;
assert.equal(native.length,90);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  // No page request carries the true class or the stored predictions.
  await page.goto(new URL('image.js',base).href);
  console.log(browser.version(),base.href);
  if(process.env.WEIGHTS){
    await page.route('https://media.githubusercontent.com/**/imagenet/6.3/model/data.pt',r=>
      r.fulfill({path:process.env.WEIGHTS,headers:{'access-control-allow-origin':'*'}}));
  }
  await page.evaluate(async pixelsOnly=>{
    const {decode,rectangle,digest}=await import('./image.js');
    const {load,run,inspect}=await import('./engine.js');
    const e=pixelsOnly?null:await load(n=>{if(n%25===0)console.log('Weights '+n+'%')});
    window.audit=label=>{
      let total=0,pieces=0;
      const first=inspect(e,label,0);
      for(let k=0;k<992;k++){
        const d=inspect(e,label,k);
        const indices=new Set();
        let part=0;
        for(const item of d.terms){
          const code=(item.byte>>item.shift)&((1<<item.bits)-1);
          if(code!==item.code||Math.fround(item.q*item.weight)!==item.term)throw Error('Weight mismatch');
          const f=Math.f16round;
          if(f){
            const scale=f(f(f(d.scale/80)*item.step)/48);
            const value=f((code-(item.bits===1?.5:1.5))*scale);
            if(value!==item.weight)throw Error('Unpacking mismatch');
          }
          indices.add(item.feature);
          part=Math.fround(part+item.term);
          pieces++;
        }
        if(part!==d.contribution||indices.size!==241)throw Error('Pattern contribution mismatch');
        total+=part;
      }
      return [pieces,Math.fround(Math.fround(total)*first.gain)===first.raw];
    };
    window.predict=async base64=>{
      const {rgb,width,height}=await decode(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)));
      const image=rectangle(rgb,width,height);
      const hashes=[await digest(rgb),await digest(image.data)];
      if(pixelsOnly)return {hashes};
      let top5,pre;
      for(const ev of run(e,image,true)){
        if(ev.pre)pre=ev.pre.map(x=>x.id);
        if(ev.final)top5=ev.final.map(x=>x.id);
      }
      return {hashes,top5,pre};
    };
  },pixelsOnly);
  let one=0,five=0,ordered=0,localOne=0,localFive=0;
  if(!pixelsOnly)await writeFile(output,'filename,before,after,top1_agrees,same_five,five_agree_in_order,cpu_top1_agrees,cpu_five_agree_in_order\n');
  for(const [index,row] of native.entries()){
    const [name,start,length,sha,,,,rgb,crop,published,cpu]=row;
    const data=raw.subarray(+start,+start+Number(length));
    assert.equal(hash(data),sha);
    const {hashes,top5,pre}=await page.evaluate(s=>window.predict(s),data.toString('base64'));
    assert.deepEqual(hashes,[rgb,crop],name+' pixels');
    if(pixelsOnly)continue;
    assert.equal(new Set(top5).size,5);
    if([0,10,27,53,89].includes(index))assert.deepEqual(await page.evaluate(id=>window.audit(id),top5[0]),[239072,true]);
    const match=(expected,got)=>[
      +(got[0]===Number(expected.split(' ')[0])),
      +expected.split(' ').every(i=>got.includes(Number(i))),
      +(expected===got.join(' '))];
    const [hit,same,all]=match(published,top5);
    const [first,,last]=match(cpu,top5);
    one+=hit;five+=same;ordered+=all;localOne+=first;localFive+=last;
    const r=[name,pre.join(' '),top5.join(' '),hit,same,all,first,last];
    await appendFile(output,r.join(',')+'\n');
    if(!all||(index+1)%5===0)console.log(index+1,one,five,ordered,localOne,localFive);
  }
  assert.deepEqual(errors,[]);
  console.log('All 90 RGB inputs and crops matched.');
  if(!pixelsOnly)console.log('Published top one, same five, ordered',one,five,ordered,'CPU',localOne,localFive);
}finally{await browser.close()}
