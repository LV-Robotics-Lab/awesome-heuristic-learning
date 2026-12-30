// Physics and data are inputs. The browser never opens a score log or action file.
import {verified,original} from '../upstream.js';

export const sourceSpec={repo:'meiotoufa/tiny-return',sha:'bdf2c6ae5a9c967c038fdf976fdf765585b37f12',
  path:'legacy/864/controller.cpp',file:'tiny-return/controller.cpp',
  digest:'01c77c79a9d011768a89633f3746d996255d138dd1b5c89447bb54ee0ba69ab1'};
const match={repo:'SonyResearch/ace_public',sha:'57ac16a42c25c47bde24cd2a592804f4b800085b',
  path:'data/match_data.csv',file:'tiny-return/match_data.csv',
  digest:'e9ee2fc299b6b2358f4b43ca770cc7201210443f0135934122a5234b7f8860d5'};
export const sourceURL='https://github.com/'+sourceSpec.repo+'/blob/'+sourceSpec.sha+'/'+sourceSpec.path;
export const logURL='https://github.com/'+match.repo+'/tree/'+match.sha+'/data';

export function decodeLog(data) {
  const rows=new TextDecoder().decode(data).trim().split(/\r?\n/).slice(1);
  const shots={pro:[],elite:[]};
  const vector=r=>r.slice(4).map(s=>s.slice(1,-1).trim().split(/\s+/).map(Number));
  let last=null;
  for(const line of rows){
    const row=line.split(','),[player,path,event,time]=row,rally=path.slice(0,path.lastIndexOf('/'));
    if(last && last[0]===player && last[1].slice(0,last[1].lastIndexOf('/'))===rally &&
       last[2]==='shot_p2' && event==='bounce_p1'){
      const dt=1000*(Number(time)-Number(last[3]));
      const ms=dt%1===.5?Math.floor(dt/2+.5)*2:Math.round(dt);
      const stroke=vector(last),bounce=vector(row);
      if(ms<1||ms>2000||![...stroke,...bounce].every(v=>v.length===3&&v.every(Number.isFinite)))
        throw Error('Invalid match event');
      shots[player.startsWith('Pro')?'pro':'elite'].push({stroke,bounce,ms,player,path});
    }
    last=row;
  }
  if(shots.pro.length!==217||shots.elite.length!==393)throw Error('Different event set');
  return shots;
}

const pinned=(descriptor,signal)=>original({...descriptor,signal});
export const fetchLog=signal=>pinned(match,signal).then(decodeLog);


async function inflate(file,digest,signal){
  const r=await fetch(new URL(file,import.meta.url),{signal});
  if(!r.ok)throw Error(file+' unavailable');
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(bytes,digest);
}
export async function physics(signal) {
  const [code,mjb]=await Promise.all([
    inflate('engine.bin','f2d32ecc26b6a79d04f1d17a17ebe40bccb4239c13ce5e778c53278d885d530f',signal),
    inflate('arena.bin','69160c9ad4c63acf2b0fdc9c1c15328366566011c6689f81116bb70b89591772',signal)
  ]);
  return connect(code,mjb);
}

export async function connect(code,mjb){
  const module=await WebAssembly.compile(code);
  const env={mjp_pluginCount:()=>0},wasi_snapshot_preview1={fd_prestat_get:()=>8};
  for(const imp of WebAssembly.Module.imports(module)){
    const pack=imp.module==='env'?env:wasi_snapshot_preview1;
    pack[imp.name]??=()=>{throw Error('Unexpected MuJoCo runtime call '+imp.name)};
  }
  const {exports:api}=await WebAssembly.instantiate(module,{env,wasi_snapshot_preview1});
  api._initialize();
  const addr=api.alloc(mjb.byteLength);
  new Uint8Array(api.memory.buffer,addr,mjb.byteLength).set(new Uint8Array(mjb));
  const version=api.open(addr,mjb.byteLength);
  if(version!==337)throw Error('Cannot start the MuJoCo 3.3.7 table ('+version+')');
  const input=new Float64Array(api.memory.buffer,api.input(),11);
  function prepare(axes,xyz){
    input.set(axes.subarray(0,8));
    input.set(xyz,8);
  }
  return {
    version,
    tensors(axes,point) {
      prepare(axes,point);
      const data=new Float64Array(api.memory.buffer,api.tensors(),88);
      return {J:data.slice(0,24),M:data.slice(24)};
    },
    contact(axes,xyz,delta) {
      prepare(axes,xyz);
      return api.contact(delta);
    }
  };
}
