// Shared SeedSequence arithmetic from ../../air-hockey/random.js. The traffic
// stream interleaves uint32 choices, uniforms and NumPy Ziggurat normals.
// See ../../ant/NumPy-LICENSE.txt and ../../ant/normal.js.
import {ki,wi,fi} from '../../ant/normal-tables.js';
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

export function random(seed){
  const [start,sequence]=stateWords(seed);
  const inc=BigInt.asUintN(128,2n*sequence+1n);
  const step=s=>BigInt.asUintN(128,s*0x2360ed051fc65da44385df649fccf645n+inc);
  let state=step(inc+start),pending=null;
  function draw(){
    state=step(state);
    const bits=BigInt.asUintN(64,state^(state>>64n)),k=state>>122n;
    return BigInt.asUintN(64,(bits>>k)|(bits<<(64n-k)));
  }
  function uint32(){
    if(pending!=null){const x=pending;pending=null;return x}
    const n=draw();pending=Number(n>>32n);
    return Number(n&0xffffffffn);
  }
  function pick3(){
    let x;
    do{x=uint32()*3}while((x>>>0)<1);
    return Math.floor(x/4294967296);
  }
  function uniform(lo,hi){
    const x=draw()>>11n;
    // NumPy's affine map uses one rounded multiply-and-add on ARM64.
    const left=BigInt(lo*2**60),span=BigInt((hi-lo)*2**60);
    return Number((left<<53n)+span*x)*2**-113;
  }
  const unit=()=>Number(draw()>>11n)/9007199254740992;
  function normal(){
    for(;;){
      const n=draw(),i=Number(n&255n),m=Number((n>>9n)&0xfffffffffffffn);
      const x=(n&256n?-m:m)*wi[i];
      if(m<ki[i])return x;
      if(!i){
        for(;;){
          const a=-.27366123732975827*Math.log1p(-unit()),b=-Math.log1p(-unit());
          if(2*b>a*a)return (m&256)?-3.6541528853610088-a:3.6541528853610088+a;
        }
      }
      if((fi[i-1]-fi[i])*unit()+fi[i]<Math.exp(-.5*x*x))return x;
    }
  }
  return {uniform,pick3,normal,record:()=>({state:String(state),inc:String(inc),pending})};
}
