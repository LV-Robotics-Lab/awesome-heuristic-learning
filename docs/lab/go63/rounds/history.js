import {sha256,pass} from '../engine.js?v=rounds1';

export const revision='fec97ae6f94a085f1cb5a778f6124891bc632cba';
export const project='Trinkle23897/beating-neural-nets';
export const link='https://github.com/'+project+'/blob/'+revision+'/go/';
export const media='https://media.githubusercontent.com/media/'+project+'/'+revision+'/go/';
export const code='https://raw.githubusercontent.com/'+project+'/'+revision+'/go/';
export const caption=(v,n)=>v+' · R'+n;
export const padded=i=>String(i).padStart(3,'0');
export const moduleName=(v,i)=>v.replace('.','')+'-'+padded(i);
export const presets=[0,8,42];
export const official=v=>v==='6.3'?300:127;
export const firstFit=v=>v==='6.3'?9:2;

export function describe(db,v,n) {
  if(!['6.2','6.3'].includes(v)||!Number.isInteger(n)||n<0||n>300||db.revision!==revision)throw Error('revision');
  const {modules,rounds,tables}=db.series[v], row=rounds[n], previous=rounds[n-1];
  const module=modules[row.source],table=tables[row.weights]??null;
  const path=v+'/rounds/'+padded(n)+'.h';
  return {...row,v,n,previous,module,table,path,
    src:code+path,href:link+path,id:moduleName(v,row.source),game:moduleName(v,row.first),
    file:table?v+'/'+table.path:'',max:3072,
    policySize:table?.bytes||0,policyHash:table?.sha||'',wasmHash:module.wasm};
}

// The published GTP driver scans pass, then intersections in row order.
// Partial stages use this order for display only. No move is played until genmove.
export function rank(row){
  const active=[];
  if(row[pass]>0)active.push(pass);
  for(let i=0;i<pass;i++)if(row[i]>0)active.push(i);
  return active.sort((a,b)=>row[b]-row[a]);
}
export function snapshot(log,index){
  const [stage,line,active,iteration]=log.notes.subarray(index*4,index*4+4);
  const values=log.values.subarray(index*362,index*362+362);
  return {stage,line,active,iteration,values};
}

export async function consume(stream,n,onread=()=>{}){
  const reader=stream.getReader(), arr=new Uint8Array(n);
  let pos=0,mark=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(pos+value.length>n)throw Error('length');
      arr.set(value,pos);pos+=value.length;
      if(pos>=mark){onread(pos);mark=pos+524288}
    }
    if(pos!==n)throw Error('length');
  }finally{reader.releaseLock()}
  return arr;
}
export async function decode(data,d,onread){
  if(!d.table||data.byteLength!==d.table.download||await sha256(data)!==d.table.archive)throw Error('archive');
  if(!d.file.endsWith('.xz'))return data;
  const {XzReadableStream}=await import('./vendor/xz.js');
  const stream=new XzReadableStream(new Blob([data]).stream());
  const bytes=await consume(stream,d.policySize,onread);
  if(await sha256(bytes)!==d.policyHash)throw Error('weight');
  return bytes;
}
