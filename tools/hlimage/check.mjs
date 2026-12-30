// Compare labels *after* inference. The worker receives only JPEG bytes.
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [archive,output,origin='http://127.0.0.1:4214/']=process.argv.slice(2);
if(!archive||!output)throw Error('Expected the Stanford ZIP and the output CSV path');
const base=new URL('lab/hlimage/',origin);
const rows=(await readFile(new URL('predictions.csv',import.meta.url),'utf8'))
  .trimEnd().split('\n').slice(1).map(r=>r.split(','));
assert.equal(rows.length,4000);
const unpack=spawnSync('python3',['-c',`
import sys, base64, zipfile, hashlib
with open(sys.argv[1],"rb") as f:
    assert hashlib.file_digest(f,"sha256").hexdigest()=="6198c8ae015e2b3e007c7841da39ec069199b9aa3bfa943a462022fe5e43c821"
with zipfile.ZipFile(sys.argv[1]) as z:
    for line in sys.stdin:
        path=line.strip()
        data=z.read(f"tiny-imagenet-200/train/{path.split('_')[0]}/images/{path}")
        print(base64.b64encode(data).decode('ascii'))
`,archive],{encoding:'utf8',maxBuffer:48*1024*1024,input:rows.map(r=>r[1]).join('\n')});
assert.equal(unpack.status,0,unpack.stderr);
const images=unpack.stdout.trimEnd().split('\n');
assert.equal(images.length,rows.length);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
const lines=['filename,base_rerank,full,swaps,rgb_sha256'];
const totals={train:[0,0],val:[0,0]};
try{
  const page=await browser.newPage();
  console.log('Engine',browser.version());
  page.on('console', message=>console.log(message.text()));
  page.on('requestfailed', r=>console.warn(r.url(),r.failure()?.errorText));
  await page.goto(new URL('source.json',base).href);
  await page.evaluate(()=>{
    const w=new Worker('./worker.js',{type:'module'});
    window.evaluateImage=image=>new Promise((resolve,reject)=>{
      let timer;
      const watch=()=>{
        clearTimeout(timer);
        timer=setTimeout(()=>reject(Error('Prediction timeout')),300000);
      };
      watch();
      w.onerror=e=>reject(Error(e.message));
      w.onmessage=({data:d})=>{
        if(['source','packages','progress','importing','ready'].includes(d.type))watch();
        if(d.type==='progress')console.log('Python dependencies',d.n,'/',d.total);
        if(d.type==='ready')window.versions=d.versions;
        if(d.type==='error')reject(Error(d.message));
        if(d.type==='result'){
          clearTimeout(timer);
          resolve([d.before,d.label,d.trace.filter(e=>e[2]).map(e=>e[0]).join('|'),d.rgb]);
        }
      };
      w.postMessage({type:'predict',fast:true,image:Uint8Array.from(atob(image),v=>v.charCodeAt(0))});
    });
  });
  for(let start=0;start<images.length;start+=25){
    const batch=await page.evaluate(async batch=>{
      const result=[];
      for(const image of batch)result.push(await window.evaluateImage(image));
      return result;
    },images.slice(start,start+25));
    if(!start)console.log('OpenCV, NumPy, Python',await page.evaluate(()=>window.versions));
    for(const [j,[before,after,swaps,rgb]] of batch.entries()){
      const [split,file,,first,final]=rows[start+j];
      totals[split][0]+=Number(first===before);
      totals[split][1]+=Number(final===after);
      lines.push([file,before,after,swaps,rgb].join(','));
    }
    if((start+batch.length)%100===0||start===0)console.log(new Date().toISOString(),start+batch.length,totals);
  }
  assert.deepEqual(totals,{train:[2000,2000],val:[2000,2000]});
  const csv=lines.join('\n')+'\n';
  await writeFile(output,csv);
  console.log(createHash('sha256').update(csv).digest('hex'),totals);
}finally{
  await browser.close();
}
