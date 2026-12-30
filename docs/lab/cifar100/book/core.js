// Jiayi Weng, CIFAR-100 / no-imports / rules, test model.
// Inference only. The input is exactly 3,072 RGB bytes in planar order.
export const pages=289, lines=64, classes=100, factsPerInk=73984;
export const scales=[32,46,64,90,126];
export const byteCount=1616308, basisEnd=458752, priceEnd=459908, firstChoice=460308;
export const weightDigest='8e504e08c1b269f6eebc922e813bf2e1510f8891108cef7d218dc6b0eb2f5d27';
export const wasmDigest='b8a109d3505684b472ab5cacb30095f5ad83a11af8a5a7a0d19172c2bd23268b';
export const commit='e474aa969ba603e232554e2f2ac97b1f5824fb5d';
const f=Math.fround;

// The native build computes 13 pairs of local Fourier contrasts once. Use
// double-precision elementary functions, then round and pack their BF16 values.
function waveBank(out){
  const directions=[[0,1],[1,0],[-1,1],[1,1],[0,2],[2,0],[-2,1],[-1,2],[1,2],[2,1],[-2,2],[2,2],[0,3]];
  const bits=new Uint32Array(out.buffer,out.byteOffset,2048);
  for(let y=0;y<6;y++)for(let x=0;x<6;x++){
    const u=f(x*f(.4)-1),v=f(y*f(.4)-1);
    const a=f(u*u+f(v*v));
    const weight=2**(-.2705053201666806*a*8);
    const k=(8*x+y)*32;
    out[k]=.25/36;
    for(const [j,[dx,dy]] of directions.entries()){
      const phase=2*f(u*dx+f(v*dy));
      out[k+3+j]=weight*Math.cos(phase);
      out[k+19+j]=weight*Math.sin(phase);
    }
  }
  for(let channel=1;channel<32;channel++){
    let mean=0,power=f(1e-8);
    for(let j=channel;j<2048;j+=32)mean=f(mean+f(out[j]*f(1/36)));
    for(let x=0;x<6;x++)for(let y=0;y<6;y++){
      const k=channel+(8*x+y)*32;
      out[k]-=mean;
      power=f(power+out[k]*out[k]);
    }
    const scale=f(Math.sqrt(power));
    for(let j=channel;j<2048;j+=32)out[j]/=scale;
  }
  for(let i=0;i<bits.length;i++)bits[i]=(bits[i]+32767+((bits[i]>>>16)&1))&0xffff0000;
}

// Decode each five-bit choice independently, including those crossing bytes.
// This is the only unpacking step. A class cannot read another class's bits.
export function unpack(weights){
  if(weights.length!==byteCount)throw Error('Expected 1,616,308 model bytes');
  const dv=new DataView(weights.buffer,weights.byteOffset,weights.byteLength);
  const price=Float32Array.from({length:pages},(_,i)=>dv.getFloat32(basisEnd+i*4,true));
  const opening=Int32Array.from({length:classes},(_,i)=>dv.getInt32(priceEnd+i*4,true));
  const choices=new Uint8Array(pages*lines*classes);
  for(let i=0;i<choices.length;i++){
    const b=i*5,start=firstChoice+(b>>3);
    choices[i]=((weights[start]|(weights[start+1]<<8))>>(b&7))&31;
  }
  const index=new Int32Array(4*factsPerInk);
  for(let i=0,k=997;i<index.length;i++,k=(k+8191)%index.length)index[i]=k;
  return {weights,opening,price,choices,index};
}

export async function machine(bytes,model){
  const module=await WebAssembly.compile(bytes);
  if(WebAssembly.Module.imports(module).length)throw Error('Unexpected vision import');
  const {exports:e}=await WebAssembly.instantiate(module);
  const buffer=e.memory.buffer;
  new Uint8Array(buffer,e.weights(),basisEnd).set(model.weights.subarray(0,basisEnd));
  waveBank(new Float32Array(buffer,e.filters(),2048));
  return {e,model,pixels:new Uint8Array(buffer,e.pixels(),3072),
    facts:new Float32Array(buffer,e.readings(),4*factsPerInk)};
}

export function begin(m,rgb){
  if(rgb.length!==3072)throw Error('Expected one 32 × 32 RGB input');
  m.pixels.set(rgb);
}

function quantize(v){
  if(v>=127)return 127;
  if(v<=-127)return -127;
  // Native conversion rounds to nearest, choosing the even integer on ties.
  const k=Math.floor(v),d=v-k;
  return d>.5||(d===.5&&(k&1))?k+1:k;
}

// A normalized 16-way Walsh-Hadamard transform per row. Writing each
// butterfly into a Float32Array rounds before the next transform stage.
export function propose(m,page,line,scratch,out){
  const {model:{index,price},facts}=m;
  const at=(page*lines+line)*16;
  for(let j=0;j<16;j++)scratch[j]=facts[index[at+j]];
  for(let span=1;span<=8;span*=2)for(let lo=0;lo<16;lo+=2*span)for(let k=lo;k<lo+span;k++){
    const a=scratch[k],b=scratch[k+span];
    scratch[k]=a+b;
    scratch[k+span]=a-b;
  }
  for(let j=0;j<16;j++)out[line*16+j]=quantize(f(.25*scratch[j]*price[page]));
}
export function options(m,page,out,call){
  const scratch=new Float32Array(16);
  for(let i=0;i<lines;i++){
    if(call)call('propose',()=>propose(m,page,i,scratch,out));
    else propose(m,page,i,scratch,out);
  }
}
export function vote(model,page,out,scores){
  const {choices}=model;
  const values=new Int8Array(32);
  for(let w=0;w<lines;w++){
    for(let j=0;j<16;j++){
      values[j]=out[w*16+j];
      values[j+16]=-values[j];
    }
    const start=(page*lines+w)*classes;
    for(let c=0;c<classes;c++)scores[c]+=values[choices[start+c]];
  }
}
export function winner(scores){
  let k=0;
  for(let j=1;j<classes;j++)if(scores[j]>scores[k])k=j;
  return k;
}

export function detail(model,page,out,line,cls){
  const id=(page*lines+line)*classes+cls;
  const bit=5*id, start=firstChoice+(bit>>3),end=firstChoice+((bit+12)>>3);
  const word=model.choices[id],slot=word&15,x=out[line*16+slot];
  return {start,end,shift:bit&7,word,slot,x,contribution:word<16?x:-x};
}
