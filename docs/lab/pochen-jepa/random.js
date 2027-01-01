// Environment streams only. Python's Random(int) seeds MT19937 from little-
// endian words. setup() consumes a row-dependent number of *words*, including
// rejection samples. The packer records this index after verifying the poses.
export function uniform(seed,skip=0){
  const a=new Uint32Array(624),key=[];
  do{key.push(Number(seed&0xffffffffn));seed>>=32n}while(seed>0n);
  a[0]=19650218;
  const mix=(x,m)=>Math.imul(x^(x>>>30),m);
  let i=1,j=0;
  for(;i<624;i++)a[i]=mix(a[i-1],1812433253)+i;
  i=1;
  for(let k=0;k<624;k++){
    a[i]=(a[i]^mix(a[i-1],1664525))+key[j]+j;
    if(++i===624){a[0]=a[623];i=1}
    if(++j===key.length)j=0;
  }
  for(let k=1;k<624;k++){
    a[i]=(a[i]^mix(a[i-1],1566083941))-i;
    if(++i===624){a[0]=a[623];i=1}
  }
  a[0]=0x80000000;
  i=624;
  function word(){
    if(i===624){
      for(let k=0;k<624;k++){
        const bits=(a[k]&0x80000000)|(a[(k+1)%624]&0x7fffffff);
        a[k]=a[(k+397)%624]^(bits>>>1)^((bits&1)?0x9908b0df:0);
      }
      i=0;
    }
    let n=a[i++];
    n^=n>>>11;
    n^=(n<<7)&0x9d2c5680;
    n^=(n<<15)&0xefc60000;
    return (n^(n>>>18))>>>0;
  }
  while(skip-->0)word();
  return (lo,hi)=>lo+(hi-lo)*(((word()>>>5)*67108864+(word()>>>6))/9007199254740992);
}

export function perception(module,seed,pcg,wide){
  const {memory,init,expose}=new WebAssembly.Instance(module,{}).exports;
  let rnd,dest;
  function reset(){
    rnd=uniform(BigInt(seed)^0xcab1en);
    const [s,i]=pcg.map(BigInt);
    const address=init(s>>64n,s,i>>64n,i);
    dest=new Uint8Array(memory.buffer,address,230400);
  }
  function lighting(){
    const color=wide?()=>rnd(.42,.62):()=>rnd(.45,.58);
    return [color(),color(),color(),wide?rnd(.32,.44):rnd(.34,.41)];
  }
  function noise(source){
    if(source.length!==dest.length)throw Error('Invalid exposure');
    dest.set(source);
    expose(wide?2:1);
    return dest.slice();
  }
  reset();
  return {reset,lighting,noise};
}
