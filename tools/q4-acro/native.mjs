// Node >= 24, exact TS plus native MuJoCo or npm's official WASM.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {registerHooks,createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {files,sha} from '../../docs/lab/q4flight/pins.js';
import {acceptance} from '../../docs/lab/q4flight/acceptance.js';
import {batch} from './matrix.mjs';

const [root,out,engine]=process.argv.slice(2),fast=process.argv.includes('--quick');
if(!out||!['native','wasm'].includes(engine))throw Error('node native.mjs CHECKOUT OUTPUT.json native|wasm [--quick]');
const cwd=process.cwd(),up=pathToFileURL(resolve(root)+'/');
const deps=pathToFileURL(cwd+'/scratch.mjs').href;
const req=createRequire(deps);
for(const [dep,v] of [['three','0.188.0'],['@mujoco/mujoco','4.2.0']]){
  if(engine==='native'&&dep!=='three')continue;
  let dir=dirname(req.resolve(dep));
  for(let i=0;i<4;i++){
    try{const info=JSON.parse(readFileSync(join(dir,'package.json')));if(info.name===dep&&info.version===v)break}catch{}
    if(i===3)throw Error('Require '+dep+'@'+v);
    dir=dirname(dir);
  }
}
const known=new Map();
for(const [path,{digest}] of Object.entries(files)){
  const url=new URL(path,up);
  const src=readFileSync(url);
  if(createHash('sha256').update(src).digest('hex')!==digest)throw Error('Check source '+path+' at '+sha);
  known.set(url.href,{path,src:src.toString()});
}
registerHooks({
  resolve(spec,ctx,next){
    if(spec==='@mujoco/mujoco'&&engine==='native')
      return {url:new URL('../q4flight/native-api.mjs',import.meta.url).href,shortCircuit:true};
    if(spec==='three'||spec==='@mujoco/mujoco')return next(spec,{...ctx,parentURL:deps});
    if(ctx.parentURL&&known.has(ctx.parentURL)&&!spec.startsWith('node:')){
      const url=new URL(spec,ctx.parentURL).href;
      if(!known.has(url))throw Error('Unknown import '+url);
      return {url,shortCircuit:true};
    }
    return next(spec,ctx);
  },
  load(url,ctx,next){
    if(!known.has(url))return next(url,ctx);
    const {path,src}=known.get(url);
    return {format:path.endsWith('.ts')?'module-typescript':'module',source:acceptance(path,src,true),shortCircuit:true};
  }
});

const verdict=await import(new URL('tests/verify-mujoco.mjs',up));
let sampling=true;
globalThis.q4Capture=(flight,seed)=>{
  if(sampling&&seed===undefined&&process.argv.includes('--nominal'))
    writeFileSync(out+'.'+flight.mode+'.f64',new Uint8Array(flight.frames.buffer));
  return flight;
};
const support={current:[],negative:[],sensitivity:[]};
for(const {mode} of verdict.configs)support.current.push(verdict.checkedRun(mode,4));
sampling=false;
for(const mode of verdict.gates)support.negative.push(verdict.negative(mode));
for(const mode of [...verdict.gates,'slit']){
  const seed=support.sensitivity.length===3?610:undefined;
  support.sensitivity.push((seed===undefined?[2,4,8]:[2,4,8,16]).map(n=>verdict.checkedRun(mode,n,seed)));
}
const data=await batch(verdict,fast,({mode,completed,total})=>console.log(mode,completed,total,Math.round(performance.now()/1e3)));
writeFileSync(out,JSON.stringify({sha,engine,node:process.versions.node,platform:process.platform,arch:process.arch,
  fast,...support,...data})+'\n');
