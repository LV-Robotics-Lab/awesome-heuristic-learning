// Run with Playwright installed and the project docs folder served at the supplied origin.
const {chromium}=require('playwright');
const expected=require('./verified.json');
const assert=require('node:assert/strict');
const origin=process.argv[2]||'http://127.0.0.1:4325/';
(async()=>{
 const b=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});
 try{
  const page=await b.newPage();
  await page.goto(new URL('lab/kori-digits/runtime.js',origin).href);
  const output=await page.evaluate(async()=>{
    async function verify(site){
      const {boot}=await import(site+'kori-digits/runtime.js');
      const {dataset}=await import(site+'mnist/test-set.js');
      const [{py},data]=await Promise.all([boot(),dataset(new AbortController().signal)]);
      py.FS.writeFile('x.bin',data.images);
      py.runPython(`import numpy as np
import observe
images=np.fromfile('x.bin',np.uint8).reshape(-1,28,28).astype(float)`);
      const result={};
      for(const [key,i,j] of [['up',-2,0],['down',2,0],['left',0,-2],['right',0,2]]){
        py.runPython('z=observe.center.move(images,'+i+','+j+')\nzc=observe.center.center(z)');
        for(const n of [147,154])for(const c of [0,1]){
          const out=new Uint8Array(10000);
          for(let k=0;k<10000;k+=1000){
            py.runPython("np.asarray([observe.compute("+n+",x) for x in "+(c?'zc':'z')+"["+k+":"+(k+1000)+"]],np.uint8).tofile('out.bin')");
            out.set(py.FS.readFile('out.bin'),k);
          }
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',out)),x=>x.toString(16).padStart(2,'0')).join('');
          result[n+'_'+key+c]=hash;
        }
      }
      return result;
    }
    const source='('+verify.toString()+')('+JSON.stringify(new URL('../',location.href).href)+').then(postMessage.bind(self),e=>postMessage(String(e)))';
    const worker=new Worker(URL.createObjectURL(new Blob([source],{type:'text/javascript'})),{type:'module'});
    return new Promise((res,rej)=>{worker.onmessage=e=>res(e.data);worker.onerror=e=>rej(Error(e.message))});
  });
  if(typeof output==='string')throw Error(output);
  assert.equal(Object.keys(output).length,16);
  for(const [key,digest] of Object.entries(output)){
    const [size,view]=key.split('_');
    assert.equal(digest,expected[size].views[view].labelSHA256,key);
  }
  console.log('All 160,000 predictions matched native NumPy in 16 ordered batches.');
 }finally{await b.close()}
})()
