// Use the official test harness and its own scene on the reference side.
// The serving shim below only handles npm aliases and JSON module syntax.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const pins=JSON.parse(readFileSync(new URL('upstream.json',import.meta.url)));
export function reference(root){
  const prefix='experiments/letters/';
  const files=new Map();
  for(const [path,digest] of Object.entries(pins.sha256)){
    if(!path.startsWith(prefix))continue;
    const name=path.slice(prefix.length);
    const bytes=readFileSync(resolve(root,name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,path);
    files.set('/'+name,bytes);
  }
  const js=p=>files.get(p).toString();
  const source=js('/test-stack.mjs');
  const setup=source.slice(source.indexOf('const cases=[]'),source.indexOf('const server='));
  const run=source.slice(source.indexOf('    window.run='),source.indexOf('\n  })\n  while(queue.length)'));
  // Suspend after ten ticks so the independent checker never needs to retain
  // more than a batch of full-size framebuffers. No decisions are injected.
  const body=run.replace('window.run=({','export function* reference(mj,v,tap,{')
    .replace('dx=0})=>{','dx=0}){')
    .replace('while(!s.done){','tap(s)\n        while(!s.done){')
    .replace('s.advance(10)','s.advance(10)\n          yield s');
  assert(body.includes('export function* reference(')&&body.includes('yield s'));
  const module=[
    "import {Simulation} from '/src/physics.js'",
    "import {seeded} from '/src/challenge.js'",
    "import {compileStart} from '/src/starts.js'",
    "import {letterCamera} from '/src/letter-camera.js'",
    "import {stackedStart} from '/src/letter-start.js'",
    "export {View} from '/src/view.js'",
    setup,'export {cases}',body
  ].join('\n');
  files.set('/reference.js',Buffer.from(module));
  files.set('/piper.bin.gz',files.get('/public/piper.bin.gz'));
  files.set('/src/view.js',Buffer.from(js('/src/view.js').replace(/from '(\.\/[^']+\.json)'/g,"from '$1' with {type:'json'}")));
  return files;
}
