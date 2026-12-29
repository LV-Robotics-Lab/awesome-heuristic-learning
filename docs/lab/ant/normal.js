// NumPy 1.26.4 PCG64 and double-precision Ziggurat sampling for the published
// seed 12. See NumPy-LICENSE.txt and the verifier for all 7,600,000 draws.
import {ki,wi,fi} from './normal-tables.js';
const A=(2549297995355413924n<<64n)+4865540595714422341n;
const C=141594020766391051164819261345714058667n;
const first=287820662789174611121686965811335717241n;
const edge=3.6541528853610088;
export function noise(start=first,increment=C){
  let state=BigInt(start);
  const inc=BigInt(increment);
  function next(){
    state=BigInt.asUintN(128,state*A+inc);
    const z=BigInt.asUintN(64,(state>>64n)^state);
    const turn=state>>122n;
    return BigInt.asUintN(64,(z>>turn)|(z<<(64n-turn)));
  }
  const uniform=()=>Number(next()>>11n)/9007199254740992;
  return function normal(){
    for(;;){
      const z=next(),i=Number(z&255n),m=Number((z>>9n)&0xfffffffffffffn);
      const x=(z&256n?-m:m)*wi[i];
      if(m<ki[i])return x;
      if(i===0){
        for(;;){
          const a=-.27366123732975827*Math.log1p(-uniform()),b=-Math.log1p(-uniform());
          if(2*b>a*a)return (m&256)?-(edge+a):edge+a;
        }
      }
      if((fi[i-1]-fi[i])*uniform()+fi[i]<Math.exp(-.5*x*x))return x;
    }
  };
}
