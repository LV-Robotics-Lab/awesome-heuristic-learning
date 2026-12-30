// Copyright (c) 2026 Alex.Zhang for the published test protocol.
// SPDX-License-Identifier: LicenseRef-MITNC-1.0 — see LICENSE.txt.
// No recordings, hand poses from recordings or predicted angles are bundled.
export const RATE=2000, CTX=1790, WIN=11790, COUNT=10000, BLOCK=40, CUT=CTX+100*BLOCK;
export const archive='https://fb-ctrl-oss.s3.amazonaws.com/emg2pose/emg2pose_dataset_mini.tar';
export const terms='https://github.com/facebookresearch/emg2pose/blob/5f6f62b1a0a08426adffe55900842e75a8adb38c/LICENSE';
export const prefix=1795208;
export const sampleHash='1422393fd632f2316144cf70419064f264f07caf74e8b4f8dcc71663eb597c8b';
export const clipped='curl -fL --range 0-'+(prefix-1)+' --max-filesize '+prefix+' -o wrist.emg '+archive;
export async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
}

// Tar member #2, skipping only its 512-byte header, gives the entire first left recording.
export const leftSession='curl -fL --range 72026624-90425959 --max-filesize 18399336 -o sample_left.hdf5 '+archive;

// These square-wave test vectors deliberately have no physiological units.
// They are useful for isolating the channel contrast term. The two groups
// have the same envelope sum. A constant record exercises the zero gate.
export function diagnostic(mode){
  if(!['pulse','swap','zero','future'].includes(mode))throw Error('Unknown test');
  const p=[.15,-.04,.13,.14, .10,.08,.14,.08, .0,.10,.17,.10, .0,.13,.18,.12, -.04,.16,.20,.14];
  const X=Array.from({length:WIN},(_,i)=>{
    const t=(i-CTX)/RATE;
    const level=t<0||mode==='zero'?0:t<1.8?1.75:t<2.5?0:t<3.6?2.25:1.125;
    const pulse=(i&8?-1:1)*level;
    return Array.from({length:16},(_,c)=>(((c<8)!==(mode==='swap')?4:1.25)*pulse)+(mode==='future'&&i>=CUT?9999:0));
  });
  return {mode,X,p,side:'right'};
}
export const valid=row=>row.some(v=>Math.abs(v)>1e-8);

const decode=(bytes,a,b)=>new TextDecoder().decode(bytes.subarray(a,b)).split('\0')[0];
const required=(ok,reason='format')=>{if(!ok)throw Error(reason)};
const bytes=async(blob,a,b)=>new Uint8Array(await blob.slice(a,b).arrayBuffer());
const viewOf=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function record(view,n){
  const offset=n*152;
  const X=Array.from({length:16},(_,c)=>view.getFloat32(offset+88+c*4,true));
  required(X.every(Number.isFinite),'number');
  const pose=Array.from({length:20},(_,j)=>{
    const v=view.getFloat32(offset+8+j*4,true);
    return Number.isFinite(v)?v:0;
  });
  return {X,pose};
}

// Deliberately narrow reader for the released contiguous HDF5 layout. Fail
// closed on a different data type, rank, byte order, chunking or compression.
// File.slice reads one window at a time, even from a 600+ MiB .tar file.
function layout(head){
  const d=viewOf(head),le=(a)=>d.getUint32(a,true),long=(a)=>Number(d.getBigUint64(a,true));
  required(head.length===2104 && le(0)===0x46444889 && le(4)===0x0a1a0a0d &&
    decode(head,0x2d0,0x2df)==='emg2pose' && decode(head,0x590,0x5a0)==='timeseries' &&
    le(0x740)===0x00010101 && le(0x760)===0x326 && le(0x764)===152 &&
    decode(head,0x768,0x770)==='time' && le(0x770)===0 && le(0x774)===0x3f2011 && le(0x778)===8 &&
    decode(head,0x788,0x798)==='joint_angles' && le(0x798)===8 && le(0x7a0)===80 && le(0x7a8)===20 &&
    le(0x7b0)===0x1f2011 && le(0x7b4)===4 &&
    decode(head,0x7c4,0x7cc)==='emg' && le(0x7cc)===88 && le(0x7d4)===64 && le(0x7dc)===16 &&
    le(0x7e4)===0x1f2011 && le(0x7e8)===4 &&
    d.getUint16(0x810,true)===0x0103 && long(0x812)===2104);
  const N=long(0x748);
  required(Number.isSafeInteger(N) && N>=WIN+2 && N<=10000000 &&
    N===long(0x750) && N*152===long(0x81a));
  return N;
}
function fromRows(data,info){
  const d=viewOf(data),X=[],targets=[];
  let last=-Infinity,regular=0;
  for(let i=0;i<WIN;i++){
    const time=d.getFloat64(i*152,true);
    // Meta uses sample indices. Its timestamps can drift by several
    // milliseconds across one block of 11,790 rows. Never resample them.
    required(Number.isFinite(time)&&time>last,'rate');
    if(Math.abs(time-last-1/RATE)<.0001)regular++;
    last=time;
    const r=record(d,i);
    X.push(r.X);
    if(i>=CTX)targets.push(r.pose);
  }
  required(regular>=.95*(WIN-1),'rate');
  required(valid(targets[0]),'anchor');
  return {...info,mode:'file',X,p:targets[0].slice(),targets};
}
function own(data){
  const {sample_rate,side,p,X,targets}=JSON.parse(data);
  const row=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
  required(sample_rate===RATE && ['left','right'].includes(side),'rate');
  required(row(p,20)&&Array.isArray(X)&&X.length===WIN&&X.every(v=>row(v,16)));
  if(targets!==undefined){
    required(Array.isArray(targets)&&targets.length===COUNT&&targets.every(v=>row(v,20)));
    required(valid(targets[0])&&p.every((v,j)=>v===targets[0][j]),'anchor');
  }
  return {mode:'local',X,p,targets,side};
}
export async function recordings(file){
  if(/\.json$/i.test(file.name)){
    required(file.size<=16*1024*1024);
    const local=own(await file.text());
    return [{name:file.name,side:local.side,starts:[0],read:async()=>local}];
  }
  const short=file.size===prefix;
  if(short)required(await digest(await file.arrayBuffer())===sampleHash,'hash');
  const out=[];
  async function add(start,size,name){
    const head=await bytes(file,start,start+2104);
    const N=layout(head);
    required(short || 2104+N*152<=size);
    const side=/_left\.hdf5$/i.test(name)?'left':/_right\.hdf5$/i.test(name)?'right':'';
    required(side,'side');
    const starts=[];
    for(let i=0;i+WIN<=N-2;i+=WIN){
      if(short&&i>0)break;
      const at=start+2104+(i+CTX)*152;
      if(valid(record(viewOf(await bytes(file,at,at+152)),0).pose))starts.push(i);
    }
    if(starts.length)out.push({name,side,starts,async read(i){
      required(starts.includes(i),'anchor');
      const at=start+2104+i*152;
      return fromRows(await bytes(file,at,at+WIN*152),{name,side,offset:i,short});
    }});
  }
  const head=await bytes(file,0,512);
  if(head[0]===0x89)await add(0,file.size,file.name);
  else {
    for(let i=0,members=0;i+512<=file.size;i+=512){
      required(++members<=128);
      const h=await bytes(file,i,i+512);
      if(h.every(b=>!b))break;
      required(decode(h,257,263)==='ustar');
      const size=parseInt(decode(h,124,136),8),name=decode(h,0,100);
      required(Number.isSafeInteger(size)&&size>=0&&(short||i+512+size<=file.size));
      if(/\.hdf5$/i.test(name))await add(i+512,size,name.split('/').at(-1));
      i+=Math.ceil(size/512)*512;
    }
  }
  required(out.length,'anchor');
  return out;
}
