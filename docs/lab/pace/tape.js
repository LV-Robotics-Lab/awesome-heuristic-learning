// PCG64 XSL RR 128/64. Initial seed expansion follows the original NumPy demo.
// streams.json contains only NumPy's initial state and increment for each stream.
export function stream([initial,increment]) {
  const mult=47026247687942121848144207491837523525n,inc=BigInt(increment);
  let word=BigInt(initial);
  return ()=>{
    word=BigInt.asUintN(128,mult*word+inc);
    const r=word>>122n,lo=BigInt.asUintN(64,(word>>64n)^word);
    const u=BigInt.asUintN(64,(lo>>r)|(lo<<(64n-r)));
    return Number(u>>11n)/4503599627370496-1;
  };
}
const rand3=(rng,size)=>Float64Array.from(size,v=>rng()*v);
export function tape(seeds,{seed,mode}) {
  if(!Object.hasOwn(seeds,seed))throw Error('Unknown Pace seed');
  const [pose,offset,sensor,ray,acc]=seeds[seed].map(stream);
  const noise=mode==='noise'||mode==='stress',pulse=mode==='push'||mode==='stress';
  const b=Float64Array.from({length:67},(_,i)=>i<3?.15:i<6?.2:i<9?.05:i<38?.01:1.5);
  return {
    start:+seed?rand3(pose,[.3,.3,.2]):new Float64Array(3),
    drift:noise?rand3(offset,[.05,.05,.05]):new Float64Array(3),
    push:()=>pulse?rand3(acc,[.5,.5,.2,.52,.52,.78]):null,
    sensor:()=>noise?rand3(sensor,b):null,
    scan:()=>noise?Float64Array.from({length:693},()=>ray()*.1):null
  };
}
