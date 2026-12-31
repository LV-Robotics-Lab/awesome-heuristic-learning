// The official 0.0.7 package embeds WebAssembly as a base64 literal in JS.
// Extract it losslessly for lazy delivery. No binary sections are rewritten.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';

const root=process.argv[2];
if(!root)throw Error('node tools/solve/engine.mjs /path/to/node_modules/mujoco-js [--write]');
const dst=fileURLToPath(new URL('../../docs/lab/solve/vendor/',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const meta=JSON.parse(readFileSync(join(root,'package.json')));
assert.deepEqual([meta.name,meta.version,meta.license],['mujoco-js','0.0.7','Apache-2.0']);
const source=readFileSync(join(root,meta.main),'utf8');
assert.equal(hash(source),'e15bc5597a75e3e893692b878ac74aa69081b489b88812452147d1fb91854d42');
const match=/return base64Decode\('([A-Za-z0-9+/=]+)'\);/.exec(source);
assert.ok(match);
const wasm=Buffer.from(match[1],'base64');
assert.equal(hash(wasm),'a6036fb18586ae3173f4cb4daf4abc6c6866942c826f5b89bffc0e8f48c0f691');
const header='// Google DeepMind · mujoco-js 0.0.7 · Apache-2.0, see MuJoCo-LICENSE.txt\n'+
  '// Gallery change: read the same WASM bytes from moduleArg.wasmBinary instead of an inline literal.\n';
const binding=header+source.replace(match[0],'return new Uint8Array(wasmBinary);')
  .split('\n').map(line=>line.trimEnd()).join('\n').trimEnd()+'\n';
if(process.argv.includes('--write')){
  mkdirSync(dst,{recursive:true});
  writeFileSync(join(dst,'init.js'),binding);
  writeFileSync(join(dst,'mujoco.bin'),gzipSync(wasm,{level:9}));
}
assert.equal(readFileSync(join(dst,'init.js'),'utf8'),binding);
const packed=readFileSync(join(dst,'mujoco.bin'));
assert.deepEqual(gunzipSync(packed),wasm);
console.log(meta.name,meta.version,hash(wasm),wasm.length,packed.length);
