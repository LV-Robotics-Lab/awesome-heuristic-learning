// Verify the compiled WASM-side model itself, after all of the Python edits.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,reference]=process.argv.slice(2);
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base))throw Error('Use a loopback HTTP server');
const source=readFileSync(new URL('models.py',import.meta.url),'utf8');
const expected=JSON.parse(readFileSync(reference));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--no-first-run']});
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base)return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>SO-101 model</title>'});
    if(url.startsWith(base+'lab/'))return r.continue();
    return r.abort();
  });
  await page.goto(base);
  const measured=await page.evaluate(async source=>{
    const {install}=await import('./lab/so101/runtime.js');
    const {py,glue}=await install(new AbortController().signal);
    try{return JSON.parse(py.runPython(source+'\nconfig()'))}
    finally{glue.clear()}
  },source);
  assert.deepEqual(Object.keys(measured),Object.keys(expected));
  const summary={};
  for(const [trial,row] of Object.entries(expected)){
    const other=measured[trial],delta={};let count=0;
    assert.deepEqual(Object.keys(other),Object.keys(row));
    for(const [key,value] of Object.entries(row)){
      const a=[].concat(value),b=[].concat(other[key]);
      assert.equal(a.length,b.length,key);
      const worst=Math.max(0,...a.map((x,i)=>Math.abs(x-b[i])));
      if(worst)delta[key]=worst;
      count+=a.length;
    }
    summary[trial]={count,delta,timestep:other['opt.timestep'],impratio:other['opt.impratio'],noslip:other['opt.noslip_iterations']};
  }
  console.log(JSON.stringify(summary,null,2));
  for(const x of Object.values(summary))assert(Object.values(x.delta).every(n=>n<1e-9),'Model mismatch');
}finally{await browser.close()}
