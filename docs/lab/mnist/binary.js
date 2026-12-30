import {invoke} from '../calls.js';
import {original,verified} from '../upstream.js';
import {hexKey} from './sine.js';

export const jelly78={
  repo:'AngadBasandrai/mnist-78', sha:'ad08a42ef3ec24ba9eeae4605375cafee631009e',
  path:'model78.jelly', file:'model78.jelly.txt',
  digest:'2bf7a6792c920fbd598b0cd89c24a6ec6de74e80f11147b2f5445e3dfecbda40'
};

// Only the non-ASCII positions used here from DennisMitchell/jellylanguage at
// 70c9fd93. One glyph per byte. The original source never runs as JavaScript.
const glyphs={0:'¡',9:'µ',10:'½',11:'¿',12:'€',13:'Æ',15:'Ð',17:'×',22:'æ',28:'÷',
  30:'œ',31:'þ',130:'²',131:'³',133:'⁵',137:'⁹',138:'⁺',140:'⁼',146:'Ƒ',149:'Ɱ',
  150:'Ɲ',151:'Ƥ',152:'Ƭ',157:'ɗ',166:'ɼ',168:'ƭ',170:'ȥ',171:'Ạ',177:'Ḳ',186:'Ṿ',
  203:'Ṗ',216:'ị',219:'ṃ',233:'ḋ',248:'ẏ',249:'ż',253:'’',254:'“'};
export async function program78(signal,data){
  const src=new Uint8Array(data ? await verified(data,jelly78.digest) : await original({...jelly78,signal}));
  const raw=Array.from(src,b=>glyphs[b]??String.fromCharCode(b)).join('');
  const key=src.slice(31,69);
  return {raw,key,packed:hexKey(key),size:78,source:'https://github.com/'+jelly78.repo+'/blob/'+jelly78.sha+'/'+jelly78.path};
}

export function binaryLines({packed}) {
  return [
    'X = image.reshape(28, 28)',
    'for _ in range(7): X = X.T[1:] + X.T[:-1]',
    'Y = sqrt(X)',
    'g = jelly_edges(Y)',
    'Z = g ** 2',
    'A = sine_project(Z, divisor=10)',
    'f = real_imag(sine_project(A, divisor=10))',
    'key = bytes.fromhex("'+packed+'")',
    'W = split_bits(base250(key), rows=10)',
    'scores = [w @ f[:len(w)] for w in W]',
    'digits = indices_of_max(scores)'
  ];
}

function addPairs(src,h,w){
  const out=new Float64Array((w-1)*h);
  for(let i=0;i<h;i++)for(let j=0;j<w-1;j++)out[j*h+i]=src[i*w+j]+src[i*w+j+1];
  return out;
}

// Jelly pairs matching rows and columns and carries their unpaired tails over
// as real values. A missing bottom right corner contributes nothing to the dot.
function edges(x){
  const re=new Float64Array(600),im=new Float64Array(600);
  for(let i=0;i<599;i++){
    const dx=i%25===24?0:x[i+1]-x[i];
    re[i]=i>=575?dx:x[i]-x[i+25];
    if(i<575)im[i]=dx;
  }
  return {re,im};
}
function square({re,im}){
  return {re:re.map((v,i)=>v*v-im[i]*im[i]),im:im.map((v,i)=>2*v*re[i])};
}

// ḋ conjugates its second argument. Applying the projection twice restores
// the original sign of the imaginary part and puts column frequency first.
function project({re,im},h,w){
  const a=new Float64Array(5*h),b=new Float64Array(5*h);
  for(let k=0;k<5;k++){
    for(let j=0;j<w;j++){
      const sin=Math.sin((k+1)*(j+1)/10);
      for(let i=0;i<h;i++){
        a[k*h+i]+=sin*re[i*w+j];
        b[k*h+i]-=sin*im[i*w+j];
      }
    }
  }
  return {re:a,im:b};
}
function realImag({re,im}){
  return Float64Array.from({length:re.length*2},(_,i)=>(i%2?im:re)[i>>1]);
}

export function base250(key){
  return key.reduce((x,b)=>250n*x+BigInt(b+1),0n);
}
export function splitBits(n){
  const bits=n.toString(2),width=Math.floor(bits.length/10);
  let cursor=0;
  return Array.from({length:10},(_,i)=>{
    const start=cursor;
    cursor+=width+Number(i<bits.length%10);
    return Uint8Array.from(bits.slice(start,cursor),Number);
  });
}
function vote(w,f){
  return w.reduce((s,bit,i)=>s+bit*f[i],0);
}
function maxima(scores){
  const best=Math.max(...scores);
  return scores.flatMap((score,i)=>score===best?[i]:[]);
}

export function* binaryInference(s,program,pixels){
  s.x=invoke('Float64Array.from',()=>Float64Array.from(pixels));
  s.h=28;s.width=28;
  yield {line:0,value:'28 × 28 · uint8'};
  for(let i=1;i<=7;i++){
    s.x=invoke('addPairs',()=>addPairs(s.x,s.h,s.width));
    [s.h,s.width]=[s.width-1,s.h];
    s.pass=i;
    yield {line:1,value:i+' / 7 · '+s.h+' × '+s.width};
  }
  s.x=invoke('sqrt',()=>s.x.map(Math.sqrt));
  yield {line:2,value:'24 × 25 · max '+Math.max(...s.x).toFixed(1)};
  s.g=invoke('edges',()=>edges(s.x));
  yield {line:3,value:'23 × 25 + 24'};
  s.z=invoke('square',()=>square(s.g));
  yield {line:4,value:'max Re '+Math.max(...s.z.re).toFixed(1)};
  s.a=invoke('project',()=>project(s.z,24,25));
  yield {line:5,value:'5 × 24'};
  const b=invoke('project',()=>project(s.a,5,24));
  s.features=invoke('realImag',()=>realImag(b));
  yield {line:6,value:'5 × 5 × 2 · f[0] '+s.features[0].toFixed(2)};
  s.key=program.key;
  yield {line:7,value:s.key.length+' B · key[0] = '+s.key[0]};
  const n=invoke('base250',()=>base250(s.key));
  s.w=invoke('splitBits',()=>splitBits(n));
  yield {line:8,value:'302 bits · 2 × 31 + 8 × 30'};
  s.scores=s.w.map(w=>invoke('vote',()=>vote(w,s.features)));
  yield {line:9,value:'max '+Math.max(...s.scores).toFixed(1)};
  s.digits=invoke('maxima',()=>maxima(s.scores));
  s.prediction=s.digits.length===1?s.digits[0]:null;
  yield {line:10,value:'['+s.digits.join(', ')+']'};
}
