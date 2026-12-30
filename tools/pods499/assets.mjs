// Offline integrity tests. Reads an existing pinned checkout, never evaluates
// it and never contacts either source host.
import {strict as assert} from 'node:assert';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {repo,rev,sources,files} from '../../docs/lab/pods499/source.js';
import {runtime} from '../../docs/lab/pods499/engine.js';
import {settings} from '../../docs/lab/pods499/controls.js';

const root=process.argv[2];
assert.ok(root,'Give the path to the pinned upstream git checkout');
const local=new URL('../../docs/lab/pods499/',import.meta.url);
const get=name=>readFile(new URL(name,local));
const sha=b=>createHash('sha256').update(b).digest('hex');
const py=await get('bridge.py');
assert.ok((await get('source.js')).toString().includes(sha(py)));
const bin=await get('engine.bin');
const names=await readdir(local);
assert.deepEqual(names.filter(x=>/\.(py|npz|bin|jsonl|json|xml|mp4)$/.test(x)).sort(),['bridge.py','engine.bin']);
const unzipped=gunzipSync(bin);
assert.ok((await get('engine.js')).toString().includes(sha(unzipped)));
assert.equal(WebAssembly.validate(unzipped),true);

const options=s=>settings(new URLSearchParams(s));
assert.deepEqual(options(''),{split:'dev',seed:3});
assert.deepEqual(options('layout=0'),{split:'dev',seed:0});
assert.deepEqual(options('task=test&layout=30099'),{split:'test',seed:30099});
assert.deepEqual(options('task=stress&layout=30099'),{split:'stress',seed:40000});
assert.deepEqual(options('task=test&layout=30099.5'),{split:'test',seed:30000});
assert.deepEqual(options('task=__proto__&layout=1000'),{split:'dev',seed:3});

const controller=new AbortController(),signal=controller.signal;
const payloads={};
for(const [key,[n,digest]] of Object.entries(files)){
  const data=await readFile(resolve(root,'docklab',key));
  assert.equal(data.length,n);
  assert.equal(sha(data),digest);
  payloads[key]=data;
}
const original=globalThis.fetch;
const raw='https://raw.githubusercontent.com/'+repo+'/'+rev+'/docklab/';
const cdn='https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+'/docklab/';
const policy='characters/policy499.py';
let mode='',attempts=0;
globalThis.location={hostname:'example.invalid'};
globalThis.fetch=async(url,opts)=>{
  if(String(url)===new URL('engine.bin',local).href)return new Response(bin);
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  const prefix=String(url).startsWith(raw)?raw:cdn;
  assert.ok(String(url).startsWith(prefix));
  const name=String(url).slice(prefix.length);
  let bytes=payloads[name];
  assert.ok(bytes);
  if(name===policy){
    attempts++;
    if(mode==='oversize')bytes=Buffer.concat([bytes,Buffer.from([0])]);
    if(mode==='short')bytes=bytes.subarray(1);
    if(mode==='bad'||mode==='one'&&prefix===raw){
      bytes=Buffer.from(bytes);bytes[0]^=64;
    }
  }
  return new Response(bytes);
};
try{
  const {locked,bank}=await sources(signal);
  assert.deepEqual(locked.test,[30000,512,false]);
  assert.deepEqual(locked.stress,[40000,128,true]);
  assert.equal(bank['policy499.py'].length,499);
  const engine=await runtime(signal);engine.close();
  for(const [mutation,msg] of [['oversize',/Oversize/],['short',/Truncated/],['bad',/digest/]]){
    mode=mutation;attempts=0;
    await assert.rejects(sources(signal),msg);
    assert.equal(attempts,2);
  }
  attempts=0;mode='one';
  const retry=await sources(signal);
  assert.equal(attempts,2);assert.deepEqual(retry.bank,bank);
  controller.abort();await assert.rejects(sources(signal),/abort/i);
  console.log('Verified',Object.keys(bank).length,'files,',Object.values(bank).reduce((n,b)=>n+b.length,0),
    'bytes. Checked digest, size, cancellation, source fallback, engine, seed limits and served assets.');
}finally{globalThis.fetch=original;delete globalThis.location}
