// Uniform draws only. The gallery's Hopper seed expansion, with the PCG64
// state retained across calls for Gymnasium's independent Box sampler.
// See ../hopper/random.js and ../ant/NumPy-LICENSE.txt.
function stateWords(seed){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('Invalid PCG64 seed');
  const fold=n=>(n^(n>>>16))>>>0;
  let factor=0x43b0d7e5;
  function hash(value){
    const keyed=value^factor;
    factor=Math.imul(factor,0x931e8875);
    return fold(Math.imul(keyed,factor));
  }
  const pool=[seed,0,0,0].map(hash);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    if(i!==j)pool[j]=fold(Math.imul(pool[j],0xca01f9dd)-Math.imul(hash(pool[i]),0x4973f715));
  }
  factor=0x8b51f9dd;
  const words=Array.from({length:8},(_,i)=>{
    const source=pool[i%4]^factor;
    factor=Math.imul(factor,0x58f38ded);
    return BigInt(fold(Math.imul(source,factor)));
  });
  const pair=i=>(words[i+1]<<32n)|words[i];
  return [pair(0)<<64n|pair(2),pair(4)<<64n|pair(6)];
}

export function pcg(seed){
  const [start,sequence]=stateWords(seed);
  const inc=BigInt.asUintN(128,2n*sequence+1n);
  const step=s=>BigInt.asUintN(128,s*0x2360ed051fc65da44385df649fccf645n+inc);
  let state=step(inc+start);
  return function uniform(lo,hi){
    state=step(state);
    const bits=BigInt.asUintN(64,state^(state>>64n));
    const k=state>>122n;
    const rotated=BigInt.asUintN(64,(bits>>k)|(bits<<(64n-k)));
    // The reference NumPy build performs the affine map in one rounded
    // operation (arm64 FMA). All interval endpoints used here are exact
    // multiples of 2^-60. Retain the 53 random bits until the final rounding.
    const draw=rotated>>11n;
    const start=BigInt(lo*2**60), span=BigInt((hi-lo)*2**60);
    return Number((start<<53n)+span*draw)*2**-113;
  };
}
