// Build only in a private working directory. The gallery distributes neither
// the program sources from Muse Rover nor a prebuilt copy of the application.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {instrument} from '../../docs/lab/rover/instrument.js';
import {build} from '../../docs/lab/rover/compile.js';

const here=fileURLToPath(new URL('../../docs/lab/rover/', import.meta.url));
const [input,work,update]=process.argv.slice(2);
if(!input||!work)throw Error('Expected a pinned Go checkout and private scratch directory');
const rev='926487d835343f091473aa0fb015751df260526f';
const hash=x=>createHash('sha256').update(x).digest('hex');
const manifest={rev,go:'1.27.5',files:{},assets:{},local:{},output:''};
const source={},tool={};
for(const file of ['policy/policy.go','policy/v17.go','policy/v20.go','policy/hybrid.go','sim/sim.go']){
  const text=fs.readFileSync(path.resolve(input,file),'utf8');
  manifest.files[file]=hash(text);
  source[file]=text;
}
for(const file of ['policy/probe.go','main/bridge.go']){
  const name=path.basename(file)+'.txt';
  const text=fs.readFileSync(here+name,'utf8');
  manifest.local[file]=hash(text);source[file]=text;
}
for(const name of ['compile','link','stdlib']){
  const b=fs.readFileSync(here+'go/'+name+'.bin');
  manifest.assets[name]=[hash(b),b.length];
  tool[name]=gunzipSync(b);
}
for(const n of ['plain','trace']){
  const target=path.resolve(work,n);
  fs.mkdirSync(target,{recursive:true});
  fs.copyFileSync(path.resolve(input,'go.mod'),path.join(target,'go.mod'));
  const pieces=instrument(source,n==='trace');
  for(const [k,v] of Object.entries(pieces)){
    fs.mkdirSync(path.dirname(path.join(target,k)),{recursive:true});
    fs.writeFileSync(path.join(target,k),v);
  }
  const bytes=await build(tool,pieces);
  fs.writeFileSync(path.join(target,'app.wasm'),bytes);
  if(n==='trace')manifest.output=hash(bytes);
  console.log(n,hash(bytes),bytes.length);
}
const contents=JSON.stringify(manifest,null,2)+'\n';
if(update==='--pin')fs.writeFileSync(here+'pins.json',contents);
else if(contents!==fs.readFileSync(here+'pins.json','utf8'))throw Error('Build fingerprint changed');
