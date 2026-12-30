// Independently inspect the asset boundary. Work entirely on local files.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {exact,pinned} from '../../docs/lab/jepa2265/simulation.js';
import {fixtures} from '../../docs/lab/kori/fixtures.js';
import {releases} from '../../docs/lab/gain/source.js';

const digest=b=>createHash('sha256').update(b).digest('hex');
const [project,act]=process.argv.slice(2);
assert.ok(project&&act,'Pass the jepa-hl and 11M-ACT checkout paths.');
const dir=new URL('../../docs/lab/gain/',import.meta.url);
const local=filename=>readFileSync(new URL(filename,dir));
const source=local('source.js').toString('utf8');
assert.ok(source.includes(digest(local('bridge.py'))));
const manifest=readFileSync(resolve(project,'heldout/manifest.json'));
assert.ok(source.includes(digest(manifest)));
const files=JSON.parse(manifest).files;
assert.ok(source.includes(digest(readFileSync(resolve(project,'arena.py')))));
const [size,sha,pieces]=fixtures.meshes;
const assets=gunzipSync(local('../kori/lod.bin'));
assert.equal(assets.length,size);
assert.equal(digest(assets),sha);
let n=0;
for(const [name,bytes] of Object.entries(pieces)){
  const buf=readFileSync(resolve(act,'sim/lod',name));
  assert.equal(digest(buf),files['scene/lod/'+name]);
  assert.ok(assets.subarray(n,n+bytes).equals(buf));
  n+=bytes;
}
assert.equal(n,size);
for(const [key,x] of Object.entries(fixtures.tasks)){
  const xml=readFileSync(resolve(act,'sim',key+'.xml'));
  assert.equal(digest(xml),files['scene/'+key+'.xml']);
  assert.equal(x.xml,files['scene/'+key+'.xml']);
  assert.ok(source.includes(key+':'+xml.length));
}
const signal=new AbortController().signal;
globalThis.location=new URL('https://example.invalid/');
for(const [name,size,sha] of Object.values(releases)){
  const bytes=readFileSync(resolve(project,name));
  assert.equal(bytes.length,size);
  assert.equal(digest(bytes),sha);
  const stream=b=>new Blob([b]).stream();
  assert.deepEqual(Buffer.from(await exact(stream(bytes),size,sha)),bytes);
  const changed=Buffer.from(bytes);
  changed[0]^=1;
  const spec={repo:'HHFBM/jepa-hl',rev:'090defc19af493f9e28f71e0b68d6b7ea2cd863d',path:name,size,sha};
  for(const bad of [changed,bytes.subarray(1),Buffer.concat([bytes,Buffer.alloc(1)])]){
    let calls=0;
    globalThis.fetch=async(url,opts)=>{
      calls++;
      assert.ok(url.includes(spec.rev)&&url.endsWith('/'+name));
      assert.equal(opts.credentials,'omit');
      assert.equal(opts.referrerPolicy,'no-referrer');
      return new Response(bad);
    };
    await assert.rejects(pinned(spec,signal));
    assert.equal(calls,2);
  }
  let failed=false;
  globalThis.fetch=async()=>{
    if(!failed){failed=true;return new Response(changed)}
    return new Response(bytes);
  };
  assert.deepEqual(Buffer.from(await pinned(spec,signal)),bytes);
}
console.log('Verified three policies, evaluator, manifest, adapter, four XML scenes, ten meshes and bad-download rejection.');
