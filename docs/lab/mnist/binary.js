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
const glyphs={
  0:'¡',1:'¢',3:'¤',4:'¥',6:'©',7:'¬',8:'®',9:'µ',10:'½',11:'¿',12:'€',
  13:'Æ',14:'Ç',15:'Ð',16:'Ñ',17:'×',19:'Œ',22:'æ',27:'ñ',28:'÷',30:'œ',31:'þ',
  127:'¶',129:'¹',130:'²',131:'³',132:'⁴',133:'⁵',134:'⁶',136:'⁸',137:'⁹',138:'⁺',139:'⁻',
  140:'⁼',141:'⁽',143:'Ɓ',144:'Ƈ',146:'Ƒ',147:'Ɠ',149:'Ɱ',150:'Ɲ',151:'Ƥ',152:'Ƭ',153:'Ʋ',
  155:'ɓ',156:'ƈ',157:'ɗ',158:'ƒ',159:'ɠ',166:'ɼ',167:'ʂ',168:'ƭ',170:'ȥ',171:'Ạ',174:'Ẹ',
  175:'Ḥ',176:'Ị',177:'Ḳ',178:'Ḷ',181:'Ọ',182:'Ṛ',185:'Ụ',186:'Ṿ',188:'Ỵ',189:'Ẓ',191:'Ḃ',
  192:'Ċ',196:'Ġ',201:'Ṅ',203:'Ṗ',204:'Ṙ',206:'Ṫ',207:'Ẇ',208:'Ẋ',210:'Ż',211:'ạ',212:'ḅ',
  213:'ḍ',215:'ḥ',216:'ị',218:'ḷ',219:'ṃ',220:'ṇ',222:'ṛ',226:'Ä',227:'ẉ',229:'ẓ',232:'ċ',
  233:'ḋ',234:'ė',235:'ḟ',236:'ġ',237:'ḣ',241:'ȯ',244:'ṡ',246:'ẇ',248:'ẏ',249:'ż',253:'’',
  254:'“'
};

export const binaryPrograms=[
  {size:78,...jelly78},...[
    [79,'compact_loop/digit79.jelly','16f12c437c966a2a7d8b14a7cdb8b0204231ca532e0f92bb35adf21b4acc6dc0'],
    [80,'six/digit80.jelly','d59c2c9c884d28128b1609b8fc1e667ec38919385159cf055768479a4f128ebc'],
    [85,'digit85.jelly','39ff9378856951706041f54174f39751552ec7a1cf123b56a3ac3f1071c62d16'],
    [86,'compact_loop/digit86.jelly','21d909346caa0a4e17db7978c83d0d6c71212142dccbde99fad1af2ba945189a']
  ].map(([size,path,digest])=>({
    size,repo:'Paulander/mnist-146',sha:'4de54519a4050d3b59e13e2947d1a17180864657',
    path,file:`digit${size}.jelly.txt`,digest
  }))
];

export async function readBinary(spec,signal,data){
  const {repo,sha,path,size,digest}=spec;
  const src=new Uint8Array(data ? await verified(data,digest) : await original({...spec,signal}));
  const raw=Array.from(src,b=>glyphs[b]??String.fromCharCode(b)).join('');
  const key=src.slice(src.indexOf(254)+1,src.indexOf(253));
  return {raw,key,packed:hexKey(key),size,source:'https://github.com/'+repo+'/blob/'+sha+'/'+path};
}

export function layout(size){
  return {rounds:size===78?7:9,bins:size===78?5:size===85?7:6,
          chunk:size===85?36:size===79||size===86?31:0,feedback:size===86};
}

export function binaryLines({size,packed}) {
  const {rounds,bins,chunk,feedback}=layout(size);
  return [
    'X = image.reshape(28, 28)',
    `for _ in range(${rounds}): X = X.T[1:] + X.T[:-1]`,
    'Y = sqrt(X)',
    'g = jelly_edges(Y)',
    'Z = g ** 2',
    `A = sine_project(Z, modes=${bins}, divisor=10)`,
    `f = real_imag(sine_project(A, modes=${bins}, divisor=10))`,
    'key = bytes.fromhex("'+packed+'")',
    'W = split_bits(base250(key), '+(chunk?'width='+chunk:'rows=10')+')',
    ...(feedback?['first = W @ f[:31]','f[:10] += first / 16','scores = W @ f[:31]']:
                 ['scores = [w @ f[:len(w)] for w in W]']),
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
function edges(x,h,w){
  const last=(h-1)*w;
  const re=new Float64Array(h*w),im=new Float64Array(h*w);
  for(let i=0;i<h*w-1;i++){
    const dx=i%w===w-1?0:x[i+1]-x[i];
    re[i]=i>=last?dx:x[i]-x[i+w];
    if(i<last)im[i]=dx;
  }
  return {re,im};
}
function square({re,im}){
  return {re:re.map((v,i)=>v*v-im[i]*im[i]),im:im.map((v,i)=>2*v*re[i])};
}

// ḋ conjugates its second argument. Applying the projection twice restores
// the original sign of the imaginary part and puts column frequency first.
function project({re,im},h,w,bins){
  const a=new Float64Array(bins*h),b=new Float64Array(bins*h);
  for(let k=0;k<bins;k++){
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
export function splitBits(n,chunk=0){
  const bits=n.toString(2),width=Math.floor(bits.length/10);
  let cursor=0;
  return Array.from({length:10},(_,i)=>{
    const start=cursor;
    cursor+=chunk||(width+Number(i<bits.length%10));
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

function addFeedback(f,scores){
  return f.map((v,i)=>i<10?v+scores[i]/16:v);
}

export function* binaryInference(s,program,pixels){
  const {rounds,bins,chunk,feedback}=layout(program.size);
  s.x=invoke('Float64Array.from',()=>Float64Array.from(pixels));
  s.h=28;s.width=28;
  yield {line:0,value:'28 × 28 · uint8'};
  for(let i=1;i<=rounds;i++){
    s.x=invoke('addPairs',()=>addPairs(s.x,s.h,s.width));
    [s.h,s.width]=[s.width-1,s.h];
    s.pass=i;
    yield {line:1,value:`${i} / ${rounds} · ${s.h} × ${s.width}`};
  }
  const {h,width:w}=s;
  s.x=invoke('sqrt',()=>s.x.map(Math.sqrt));
  yield {line:2,value:`${h} × ${w} · max `+Math.max(...s.x).toFixed(1)};
  s.g=invoke('edges',()=>edges(s.x,h,w));
  yield {line:3,value:`${h-1} × ${w} + ${w-1}`};
  s.z=invoke('square',()=>square(s.g));
  yield {line:4,value:'max Re '+Math.max(...s.z.re).toFixed(1)};
  s.a=invoke('project',()=>project(s.z,h,w,bins));
  yield {line:5,value:`${bins} × ${h}`};
  const b=invoke('project',()=>project(s.a,bins,h,bins));
  s.features=invoke('realImag',()=>realImag(b));
  yield {line:6,value:`${bins} × ${bins} × 2 · f[0] `+s.features[0].toFixed(2)};
  s.key=program.key;
  yield {line:7,value:s.key.length+' B · key[0] = '+s.key[0]};
  const n=invoke('base250',()=>base250(s.key));
  s.w=invoke('splitBits',()=>splitBits(n,chunk));
  const widths=s.w.map(row=>row.length);
  const groups=[...new Set(widths)].map(len=>widths.filter(k=>k===len).length+' × '+len);
  yield {line:8,value:n.toString(2).length+' bits · '+groups.join(' + ')};
  const readout=()=>s.w.map(w=>invoke('vote',()=>vote(w,s.features)));
  if(feedback){
    s.first=s.scores=readout();
    s.firstWinner=s.first.indexOf(Math.max(...s.first));
    yield {line:9,value:'1 / 2 · max['+s.firstWinner+'] '+s.first[s.firstWinner].toFixed(1)};
    s.features=invoke('addFeedback',()=>addFeedback(s.features,s.first));
    yield {line:10,value:'Δf[0] '+(s.first[0]/16).toFixed(2)+' · f[0] '+s.features[0].toFixed(2)};
  }
  s.scores=readout();
  const best=Math.max(...s.scores);
  yield {line:feedback?11:9,value:(feedback?'2 / 2 · ':'')+'max['+s.scores.indexOf(best)+'] '+best.toFixed(1)};
  s.digits=invoke('maxima',()=>maxima(s.scores));
  s.prediction=s.digits.length===1?s.digits[0]:null;
  yield {line:feedback?12:10,value:'['+s.digits.join(', ')+']'};
}
