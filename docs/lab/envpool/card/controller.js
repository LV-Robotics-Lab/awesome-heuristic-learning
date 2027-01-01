// Decode only the three SHA-256 checked policies. We read their literals as
// data. No code from the fetched Python source runs in the JavaScript host.
import {invoke,nested} from '../../calls.js';

const fmt=(x,n=4)=>Number(x).toFixed(n);
const pair=(a,b)=>fmt(a)+'  '+fmt(b);
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const crush=x=>Math.min(.4,Math.max(-.4,x));
const clip32=x=>Math.fround(crush(x*.4));

function uprightPayload(source){
  const strings=[...source.matchAll(/\[\*b(['"])((?:\\.|(?!\1).)*)\1\]/g)];
  if(strings.length!==2)throw Error('Missing the gain or scale table');
  const [packed,scales]=strings.map(m=>m[2].replace(/\\(['"\\])/g,'$1'));
  return {packed,scales};
}
function uprightTable({packed,scales},balance){
  const width=balance?18:17;
  const base=balance?92:91,offset=balance?35:33,split=balance?870:867;
  if(packed.length!==Math.ceil(17*width/2)*3||scales.length!==width*2)throw Error('Invalid gain table');
  const integers=[];
  for(let i=0;i<packed.length;i+=3){
    let n=0;
    for(let j=0;j<3;j++)n=base*n+(packed.charCodeAt(i+j)-offset);
    integers.push(Math.floor(n/split)%split-433,n%split-433);
  }
  const gains=range(17,r=>range(width,c=>{
    const exponent=(scales.charCodeAt(c+(r<8?0:width))-32)/6;
    return integers[width*r+c]/(2**exponent);
  }));
  return {packed,scales,gains};
}
function handstandPayload(source){
  const text=source.match(/rb'''([^']*(?:'{1,2}[^']+)*?)'''/);
  if(!text)throw Error('Missing the handstand parameters');
  const packed=text[1];
  let number=0n;
  for(const ch of packed)number=number*95n+BigInt(ch.charCodeAt(0)-32);
  return {packed,number};
}
function handstandTable({packed,number}){
  const digits=(count,radix)=>range(count,()=>{
    const n=Number(number%radix);
    number/=radix;
    return n;
  });
  const scales=digits(41,37n).map(n=>2**((n-27)/4));
  const bias=digits(17,263n).map(n=>(n-191)*.15);
  const wave=digits(17*17,54n).map(n=>(n-26)/22.9);
  const flat=digits(17*41,11n);
  if(number!==0n)throw Error('Excess handstand parameters');
  const gains=range(17,r=>range(41,c=>(flat[41*r+c]-5)*scales[c]));
  return {packed,gains,bias,wave};
}

const same=[0,1,3,6,22,24,26,29],opposite=[2,4,5,7,23,25,27,28,30];
function features(x,balance){
  const common=same.map(i=>x[i]),diff=opposite.map(i=>x[i]);
  common.push(1);
  const channels=balance?[8,31,9,32,10,33,11,34]:[8,9,10,11,31,32,33,34];
  for(const i of channels){
    common.push(x[i]+x[i+4]);
    diff.push(x[i]-x[i+4]);
  }
  if(balance){
    common.push(x[273]);
    diff.push(x[274]);
  }
  return [common,diff];
}
function dot(rows,x){
  return rows.map(row=>{
    let y=0;
    for(let i=0;i<row.length;i++)y+=row[i]*x[i];
    return y;
  });
}
function combine(a,b){
  const right=[],left=[];
  for(let i=0;i<7;i++){
    right.push(a[i+1]+b[i+2]);
    left.push(a[i+1]-b[i+2]);
  }
  left[4]*=-1;
  left[5]*=-1;
  return {right,left};
}
function command(a,b,{right:r,left:l}){
  return [a[0],b[0],b[1],...r.slice(0,4),...l.slice(0,4),...r.slice(4),...l.slice(4)].map(clip32);
}

export function control(mode,source,report,display){
  const balance=mode==='balance',inverted=mode==='handstand';
  let table,phase=0;
  function* unpack(){
    const payload=inverted?invoke('base95',()=>handstandPayload(source)):invoke('readBytes',()=>uprightPayload(source));
    yield report('payload',inverted?payload.packed.length+' B':payload.packed.length+' + '+payload.scales.length+' B');
    table=inverted?invoke('decodeMixedRadix',()=>handstandTable(payload)):
      invoke('decodePairs',()=>uprightTable(payload,balance));
    yield report('table','17 × '+table.gains[0].length);
  }
  function* upright(x){
    const [common,diff]=invoke('pairSignals',()=>features(x,balance));
    display.input=[common,diff];
    yield report('signals',balance?pair(x[273],x[274])+' N':pair(common[9],diff[9])+' rad');
    const a=invoke('dot',()=>dot(table.gains.slice(0,8),common));
    display.common=a;
    yield report('common','a[0] = '+fmt(a[0]));
    const b=invoke('dot',()=>dot(table.gains.slice(8),diff));
    display.diff=b;
    yield report('diff','b[0] = '+fmt(b[0]));
    const pairOut=invoke('mergeSides',()=>combine(a,b));
    yield report('pair',pair(pairOut.right[0],pairOut.left[0]));
    const u=invoke('clipFloat32',()=>command(a,b,pairOut));
    display.preview=u;
    yield report('command',pair(u[3],u[7]));
    return u;
  }
  function* handstand(x){
    phase=(phase+1)%17;
    display.phase=phase;
    yield report('phase',String(phase));
    const input=Array.from(x.subarray(0,41));
    const linear=invoke('dot',()=>dot(table.gains,input));
    display.input=[input];
    display.common=linear;
    yield report('feedback',fmt(linear[11]));
    const offset=table.wave.slice(phase*17,(phase+1)*17);
    display.offset=offset;
    yield report('offset',pair(table.bias[11],offset[11]));
    const u=invoke('clip',()=>linear.map((v,i)=>crush(v+table.bias[i]+offset[i])));
    display.preview=u;
    yield report('command',pair(u[11],u[14]));
    return u;
  }
  return {
    reset(){phase=0;table=null},
    unpack,
    get ready(){return !!table},
    get table(){return table},
    *step(x){
      return yield* nested('Policy.step',inverted?handstand(x):upright(x));
    }
  };
}
