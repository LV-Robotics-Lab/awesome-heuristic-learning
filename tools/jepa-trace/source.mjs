// node tools/jepa-trace/source.mjs http://127.0.0.1:8000/ [id ...]
// Point at the site root. Use real worker responses and unmodified source text.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,...requested]=process.argv.slice(2);
const defaults=['jepa2265','jepa1593','jepa-jiufeng','jepa4948','demoparty','code2jepa','jepa999','jepa4868','jepa-fivecpu','myjepa'];
const remote={
  jepa4868:'30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee',
  'jepa-fivecpu':'96839327792851d4e457a3b5ea1794e51f61de9f4692d459daf263ef77f8f49f',
  myjepa:'e2f128a720fc85d0e6719d0d0ec71f152efdc6dbaad2a094aa4a1419ca9caeab'
};
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});

function install(){
  // Observe, never replace, any message in either direction.
  const WorkerBase=window.Worker;
  window.framesSeen=0;
  window.Worker=class extends WorkerBase {
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.problem=s.error;
        if(!s.trace)return;
        if(s.start)window.original=s.raw;
        window.framesSeen++;window.latest=s;
      });
    }
  };
}
function check(id){
  const q=s=>document.querySelector(s),raw=q('.compact'),s=window.latest;
  if(raw.hidden)throw Error('Step switched away from Original');
  if(raw.firstChild.data!==window.original)throw Error('The displayed source changed');
  const p=s.paired||s.piper||s.robot5||s.yam;
  if(!p){
    const highlighted=CSS.highlights.get('contact-wait')||CSS.highlights.get('contact-lines');
    if(s.python?.lines?.length&&!highlighted?.size)throw Error('Missing interpreter marks');
    return highlighted?.size?'contact':'';
  }
  const line=p.line??p.visits?.at(-1);
  const highlight=CSS.highlights.get('piper-current');
  if(!line){
    if(highlight?.size)throw Error('Stale source selection');
    return '';
  }
  if(highlight?.size!==1)throw Error('Missing Python focus');
  const rawText=window.original;
  const [filename,fragment]=(()=>{
    if(s.piper&&rawText.startsWith('# tracking.py\n')){
      const [tracking,policy]=rawText.slice('# tracking.py\n'.length).split('\n# policy.py\n');
      return line<0?['tracking.py',tracking]:['policy.py',policy];
    }
    if(s.robot5||s.yam){
      const other=s.robot5?'eye.py':'judge.py';
      const [first,second]=rawText.split('\n\n# '+other+'\n');
      return line<0?[other,second]:[s.robot5?'brain.py':'policy.py',first];
    }
    if(id==='jepa2265')return [document.documentElement.lang==='zh-CN'?'明文':'Unpacked',rawText];
    return [id==='jepa1593'?'compact.py':'policy.py',rawText];
  })();
  const [range]=highlight;
  if(range.startContainer!==raw.firstChild||range.toString()!==fragment.split('\n')[Math.abs(line)-1])
    throw Error('Wrong source row for '+filename+' '+line);
  const value=filename+' · L'+Math.abs(line);
  if(q('.watch output').textContent!==value)throw Error('Incorrect source label');
  return filename;
}

try{
  console.log('Chrome',browser.version());
  for(const [i,id] of (requested.length?requested:defaults).entries()){
    const page=await browser.newPage({viewport:{width:i%2?390:1366,height:882},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(install);
    const lang=i%3===1?'zh':'en';
    await page.goto(base+'?calls=1&lang='+lang+'#'+id,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.framesSeen||window.problem);
    assert.equal(await page.evaluate(()=>window.problem),undefined,id);
    const button=page.locator('[data-version=raw]');
    await button.click();
    const raw=page.locator('.compact');
    await raw.locator('button').waitFor();
    const source=await raw.evaluate(e=>e.firstChild.data);
    const sha=createHash('sha256').update(source).digest('hex');
    if(remote[id]){
      assert.equal(sha,remote[id]);
      assert.ok(source.length>1000);
      console.log(id,Buffer.byteLength(source),sha);
    }else{
      const files=new Set();
      assert.equal(source,await page.evaluate(()=>window.original));
      await page.evaluate(check,id);
      for(let k=0;k<10;k++){
        const before=await page.evaluate(()=>window.framesSeen);
        await page.locator('.step').click();
        await page.waitForFunction(n=>window.framesSeen>n,before);
        const name=await page.evaluate(check,id);
        if(name)files.add(name);
      }
      const token=await page.evaluate(()=>window.framesSeen);
      await page.waitForTimeout(160);
      assert.equal(await page.evaluate(()=>window.framesSeen),token,'Unrequested step');
      await page.locator('.reset').click();
      await page.waitForFunction(()=>window.latest.trace.seq===0);
      await page.evaluate(check,id);
      assert.ok(files.size>0,id);
      if(id==='demoparty')assert.deepEqual([...files],['policy.py','judge.py']);
      if(id==='jepa4948')assert.deepEqual([...files],['brain.py','eye.py']);
      console.log(id,Buffer.byteLength(source),sha,[...files].join(' + '));
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close()}
