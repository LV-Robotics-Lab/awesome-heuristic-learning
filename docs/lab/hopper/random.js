// One-word integer entropy for NumPy SeedSequence, then PCG64 XSL-RR.
// Only the reseeding and uniform draws required by Hopper-v5 are used.
export function resetNoise(seed,uniform=x=>x*.01-.005) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('Invalid Hopper seed');
  let hash=0x43b0d7e5;
  const mix=x=>(x^(x>>>16))>>>0;
  function hashMix(v) {
    v^=hash;
    hash=Math.imul(hash,0x931e8875);
    return mix(Math.imul(v,hash));
  }
  const m=[hashMix(seed),hashMix(0),hashMix(0),hashMix(0)];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(i!==j){
    m[j]=mix(Math.imul(m[j],0xca01f9dd)-Math.imul(hashMix(m[i]),0x4973f715));
  }
  hash=0x8b51f9dd;
  const a=Array.from({length:8},(_,i)=>{
    const v=m[i%4]^hash;
    hash=Math.imul(hash,0x58f38ded);
    return BigInt(mix(Math.imul(v,hash)));
  });
  const seed128=i=>(a[i+1]<<96n)|(a[i]<<64n)|(a[i+3]<<32n)|a[i+2];
  const inc=BigInt.asUintN(128,2n*seed128(4)+1n);
  const mult=0x2360ed051fc65da44385df649fccf645n;
  let x=BigInt.asUintN(128,(inc+seed128(0))*mult+inc);
  return Float64Array.from({length:12},()=>{
    x=BigInt.asUintN(128,x*mult+inc);
    const v=BigInt.asUintN(64,x^(x>>64n)),n=x>>122n;
    const u=BigInt.asUintN(64,(v>>n)|(v<<(64n-n)));
    return uniform(Number(u>>11n)/9007199254740992);
  });
}

// The random baseline creates Random(step) anew. Python integer seeds
// pass through the array initialization of MT19937. Only six words of
// its first block are consumed for three 53-bit uniform draws.
const start=new Uint32Array(624);
start[0]=19650218;
const mult=(x,a)=>Math.imul(x^(x>>>30),a);
for(let i=1;i<624;i++)start[i]=mult(start[i-1],1812433253)+i;
export function randomStep(step) {
  const s=start.slice();
  let i=1;
  for(let j=0;j<624;j++){
    s[i]=(s[i]^mult(s[i-1],1664525))+step;
    if(++i===624){s[0]=s[623];i=1}
  }
  for(let j=0;j<623;j++){
    s[i]=(s[i]^mult(s[i-1],1566083941))-i;
    if(++i===624){s[0]=s[623];i=1}
  }
  s[0]=0x80000000;
  i=0;
  function next(){
    const a=(s[i]&0x80000000)|(s[i+1]&0x7fffffff);
    let x=s[397+(i++)]^(a>>>1)^((a&1)?0x9908b0df:0);
    x^=x>>>11;x^=(x<<7)&0x9d2c5680;x^=(x<<15)&0xefc60000;
    return (x^(x>>>18))>>>0;
  }
  return ()=>((next()>>>5)*67108864+(next()>>>6))/4503599627370496-1;
}
