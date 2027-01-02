import {verified,original} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {targetCodes} from '../inputs.js';
import {baseRef} from './config.js';
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const hashes={
  smooth:'037fb3aca5ec9065cdb385f2221141b1efbf63a00093c3b5f87f929e3cded6fc',
  hybrid:'1bd9187807fd76e884f2c551c3703b90673f6dc955b7c7888850be071665d397',
  observe:'712a209172c2ff99565f7c8effc678c6ed9f3878143f66a8258c4ae9e4fdb4d0',
  starts:'4d042ec3b80a32844ff9b971ad7df422fbb7d270991dfbb472ea41fb76b18124'
};
async function file(path,digest,signal){
  const r=await fetch(new URL(path+'?v='+digest.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Pen file HTTP '+r.status);
  const data=path.endsWith('.bin')?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await data.arrayBuffer(),digest);
}
export async function release({seed,mode,suite},signal){
  const drop=JSON.parse(decode(await file('starts.bin',hashes.starts,signal)))[seed];
  const noise=mode==='hybrid'?new Float64Array(await file(seed+'.bin',drop.noise,signal)):null;
  return {q:drop.q,eye:drop.eye,bias:drop.bias,noise,...drop[suite]};
}
export async function patch(bytes,sample){
  for(const [at,base64] of sample.patches)bytes.set(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),at);
  await verified(bytes,sample.hash);
}
export async function controller({mode},signal,init=runtime){
  if(mode==='base'){
    const raw=await original({...baseRef,signal,timeout:3000}).then(decode).catch(()=>null);
    if(raw&&raw.split("'")[1]!==String.fromCodePoint(...targetCodes))throw Error('Incorrect pose table');
    // Match the standard gallery's JS port. The release angle is the imaginary part
    // of the principal complex power, not the approximation used in the 598 B policy.
    return {raw,start(e){
      const z=Math.hypot(e[3],e[4])**1e-6*Math.sin(Math.atan2(e[4],e[3])*1e-6);
      const p=-15278875*z-139.94*e[2]+18.299,meta=[];
      const rows=Array.from({length:48},(_,i)=>{
        const k=Math.floor(((p+i)%48+48)%48/6);
        meta.push([k,k,0,0]);
        return Array.from({length:22},(_,j)=>((targetCodes[8*j+k]+26)%226-127)*.014);
      });
      return [[['init',1,p,[]],['plan',1,rows.length,[]]],rows,meta];
    },destroy(){}};
  }
  const hybrid=mode==='hybrid';
  const [py,bytes,bridge]=await Promise.all([init(hybrid?['numpy']:[]),file(mode+'.py.txt',hashes[mode],signal),
    file('observe.py.txt',hashes.observe,signal)]);
  signal.throwIfAborted();
  const raw=decode(bytes);
  py.runPython(decode(bridge));
  const install=py.globals.get('instrument'),start=py.globals.get('start'),act=py.globals.get('act');
  install(raw,hybrid);install.destroy();
  return {raw,start:e=>JSON.parse(start(JSON.stringify(e))),act:(i,e)=>JSON.parse(act(i,JSON.stringify(e))),
    destroy(){start.destroy();act.destroy()}};
}
