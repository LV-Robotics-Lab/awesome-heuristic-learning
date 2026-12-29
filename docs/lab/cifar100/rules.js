// Independent integer implementation of the published CIFAR-100 voting rules.
// Readable, uncompressed state lets the UI inspect a single term before applying it.
const offsets=[136,904,514,526,390,650,520,522];
const bases=[6144,8192,10240,0,2048,4096,2048];
const addresses=Int32Array.from({length:256},(_,i)=>{
  const r=i%32,t=r-7;
  return offsets[i>>5]+(r<7?bases[r]:1918+Math.floor(t/5)*64+t%5);
});
const unary=Uint8Array.from({length:256},(_,i)=>(1<<((i+16)>>5))-1);
function bits(x){
  x-=x>>>1&0x55555555;
  x=(x&0x33333333)+(x>>>2&0x33333333);
  return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
}
const filled=Int32Array.from({length:256},(_,x)=>(1<<bits(x))-1);
const fill=x=>filled[x&255]|filled[(x>>>8)&255]<<8|filled[(x>>>16)&255]<<16|filled[x>>>24]<<24;
const classes=mask=>Array.from({length:100},(_,i)=>i).filter(i=>mask[12-(i>>3)]&(1<<(i&7)));
export function unpack(key,weights){
  const terms=[],prior=new Int16Array(100),bank=[];
  if(key==='py17'){
    let w=0n;
    for(const b of weights)w=(w<<8n)|BigInt(b);
    const get=(offset,bits)=>Number((w>>BigInt(offset))&((1n<<BigInt(bits))-1n));
    while(w){
      const ids=Array.from({length:100},(_,j)=>j).filter(i=>get(i,1));
      terms.push({ids,refs:[100,112,124].map(o=>get(o,12)),threshold:get(136,7),scale:get(143,6)});
      w>>=149n;
    }
  }else if(key==='prefix1704'){
    // The deployed executable ends partway through a mask. The interpreter
    // reads a record only when all 19 bytes are present. There is no prior.
    for(let p=0;p+19<=weights.length;p+=19){
      const ids=classes(Uint8Array.from(weights.subarray(p,p+13)).reverse());
      terms.push({ids,refs:[...weights.subarray(p+13,p+17)],threshold:weights[p+17],scale:weights[p+18]});
    }
  }else{
    prior.set(weights.subarray(0,100));
    const pairs=key==='cooccur';
    let pos=100;
    if(pairs){
      const count=weights[pos++];
      for(let i=0;i<count;i++,pos+=4)bank.push([...weights.subarray(pos,pos+4)]);
    }
    const n=pairs?2:4;
    while(pos<weights.length){
      const refs=[...weights.slice(pos,pos+n)];
      pos+=n;
      const u=weights[pos++],v=weights[pos++];
      const ids=classes(weights.subarray(pos,pos+13));pos+=13;
      terms.push({ids,refs,threshold:pairs?u%64:u,scale:pairs?v%64:v,mode:pairs?[u>>6,v>>6]:null});
    }
    if(pos!==weights.length)throw Error('Damaged rule stream');
  }
  if(terms.some(r=>!r.scale))throw Error('Zero vote scale');
  return {key,terms,prior,bank,weights};
}
function windows(rgb){
  const grid=new Uint8Array(12288);
  for(let i=0;i<rgb.length;i++){
    const j=i+(i&~31);
    grid[j]=grid[j^63]=unary[rgb[i]];
  }
  grid.fill(15,8192,10240);grid.fill(255,10240);
  const raw=new DataView(grid.buffer),samples=new Int32Array(256*128);
  for(let i=0;i<256;i++){
    let pos=128*i;
    for(let p=addresses[i];p<addresses[i]+1024;p+=32){
      samples[pos++]=raw.getInt32(p,true);samples[pos++]=raw.getInt32(p+4,true);
      samples[pos++]=raw.getInt32(p+8,true);samples[pos++]=raw.getInt32(p+12,true);
    }
  }
  return samples;
}
// The co-occurrence model builds four views for each pair of contrasts.
function features(bank,tiles){
  const n=4*(bank.length+1),x=new Int32Array(n*128),y=new Int32Array(n*128);
  const gap=new Int32Array(n),size=new Int32Array(n);
  x.fill(-1,0,128);y.fill(-1,0,128);
  for(let i=0;i<bank.length;i++){
    const [a,b,c,d]=bank[i].map(k=>k*128),row=(i+1)*4;
    for(let j=0;j<128;j++){
      const m=tiles[a+j]^tiles[b+j],r=tiles[c+j]^tiles[d+j];
      const g=fill(m&~r),h=fill(r&~m),u=fill(m^r),v=fill(~(m^r));
      const k=row*128+j;
      x[k]=g^h;y[k]=g;
      x[k+128]=y[k+128]=g;
      x[k+256]=y[k+256]=h;
      x[k+384]=u^v;y[k+384]=u;
      const gc=bits(g),hc=bits(h),uc=bits(u),vc=bits(v);
      gap[row]+=gc-hc;size[row]+=bits(g^h);
      gap[row+1]+=gc;size[row+1]+=gc;
      gap[row+2]+=hc;size[row+2]+=hc;
      gap[row+3]+=uc-vc;size[row+3]+=bits(u^v);
    }
  }
  return {x,y,gap,size};
}
export function prepare(model,rgb){
  if(rgb.length!==3072)throw Error('Expected 32 × 32 planar RGB');
  const scores=new Int16Array(model.prior);
  if(model.key==='py17'){
    const data=new Uint8Array(3072+448);data.set(rgb);
    return {model,scores,data};
  }
  const tiles=windows(rgb);
  const pairs=model.bank.length?features(model.bank,tiles):null;
  return {model,scores,tiles,pairs};
}
function triple(x,i,j){
  let s=0;
  for(let k=0;k<448;k++)s+=Math.abs(x[i+k]-x[j+k]);
  return s;
}
export function inspect(state,i){
  const row=state.model.terms[i];
  let [a,b,c,d]=row.refs,delta=0,norm=64,origin=32;
  if(state.data){
    const x=state.data;
    delta=triple(x,a,b)-triple(x,c,b);
    norm=500+triple(x,a,c);origin=64;
  }else if(state.pairs){
    const {x,y,gap,size}=state.pairs,ia=a*4+row.mode[0],ib=b*4+row.mode[1];
    let overlap=0,opposed=0;
    for(let k=0;k<128;k++){
      const u=ia*128+k,v=ib*128+k,m=x[u]&x[v];
      overlap+=bits(m);opposed+=bits(m&(y[u]^y[v]));
    }
    delta=Math.floor(32*(overlap-2*opposed)/(64+overlap))-Math.floor(32*gap[ia]*gap[ib]/(size[ia]*size[ib]+262144));
    norm=b?2:1;origin=1;
  }else{
    const x=state.tiles;
    a*=128;b*=128;c*=128;d*=128;
    for(let k=0;k<128;k++){
      const m=x[a+k]^x[b+k],n=x[c+k]^x[d+k];
      delta+=bits(m)-bits(n);norm+=bits(m^n);
    }
  }
  const feature=Math.floor(origin*delta/norm)+(state.data?64:32);
  const vote=Math.max(-12,Math.min(12,Math.floor(4*(feature-row.threshold)/row.scale)));
  return {row,delta,norm,feature,vote};
}
export function apply(state,{row,vote}){
  const s=state.scores;
  for(let j=0;j<row.ids.length;j++)s[row.ids[j]]+=vote;
}
export function argmax(scores){
  let best=0;
  for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
  return best;
}
export function predict(model,rgb){
  const state=prepare(model,rgb);
  for(let i=0;i<model.terms.length;i++)apply(state,inspect(state,i));
  return argmax(state.scores);
}
export async function wasm(bytes,weights){
  const module=await WebAssembly.compile(bytes);
  if(WebAssembly.Module.imports(module).length)throw Error('Unexpected import');
  const {exports:{memory,predict:run}}=await WebAssembly.instantiate(module,{});
  const params=new Uint8Array(memory.buffer,48,898);
  if(weights.length!==params.length||!params.every((x,i)=>weights[i]===x))throw Error('Wrong model');
  const input=new Uint8Array(memory.buffer,4096,3072);
  const scores=new Int16Array(memory.buffer,960,100);
  const votes=new Int8Array(memory.buffer,1200,42);
  return (rgb,count=42)=>{
    input.set(rgb);
    const best=run(count);
    return {best,scores,votes};
  };
}
