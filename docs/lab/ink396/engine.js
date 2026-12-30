// Port of zirui/evocode, diffusion/{v1,v2,v3,solution}.py at 40d7a94.
// The original (MIT) programs are in programs.json. Each draw uses only
// the revision's ASCII source, the selected class and 21 normal variates.
import {invoke} from '../calls.js';

export const steps=[64,16,4,1,.25,.0625];

export function revision(program) {
  const {raw}=program;
  const key=raw.match(/frombuffer\(b"([^"]+)"/)[1];
  const center=Number(raw.match(/:28\]-(.+)/)[1]);
  const jitter=Number(raw.match(/\+(\.\d)\*\(X\[:9\]/)[1]);
  const radius=Number(raw.match(/clip\(([\d.]+)\+w/)[1]);
  if(key.length!==90 || raw.length!==396 || ![center,jitter,radius].every(Number.isFinite))
    throw Error('Unexpected digit generator');
  return {...program,key,center,jitter,radius};
}

export function lines({key,center,jitter,radius}){
  return [
    'X = noise[c, sample].copy()',
    'key = b"'+key+'"',
    'p = array(list(key[c*9:c*9+9])) - 36',
    'for s in (64, 16, 4, 1, .25, .0625):',
    '    X += s/(2+2*s) * (tanh(X/(1+s)) - X)',
    'a, h, w = X[18:]',
    'y, x = mgrid[:28, :28] - '+center,
    'base = 2 * (p%9-4. + 1j*(p//9-4.5))',
    'knots = base + '+jitter+' * (X[:9]+1j*X[9:18])',
    'q = zoom(knots, 6)',
    'z = (x+y*(a/5+.1))*(1+h/10) + 1j*y',
    'd = abs(z[...,None] - q).min(2)',
    'X = clip('+radius+' + w/4 - d, 0, 1)'
  ];
}

function decode(key,c){
  return [...key.slice(c*9,c*9+9)].map(char=>char.charCodeAt(0)-36);
}
function shrink(x,s){
  const k=s/(2+2*s);
  return x.map(v=>v+k*(Math.tanh(v/(1+s))-v));
}
function grid(center) {
  return Array.from({length:784},(_,i)=>[i%28-center,Math.floor(i/28)-center]);
}
function toPoints(p){
  return p.map(b=>[2*(b%9-4),2*(Math.floor(b/9)-4.5)]);
}
function deform(base,X,jitter){
  return base.map(([x,y],i)=>[x+jitter*X[i],y+jitter*X[i+9]]);
}

// scipy.ndimage.zoom defaults to order 3, grid_mode=False. For samples
// exactly at the knots, the cubic B-spline is (prev + 4*here + next)/6.
// Mirror the two endpoints. Solve both tridiagonal systems before sampling
// 54 equally spaced positions, including the original first and last.
function prefilter(points){
  const last=points.length-1, upper=[], out=[];
  for(let i=0;i<=last;i++){
    const lo=i===last?2:1;
    const divisor=4-(i?lo*upper[i-1]:0);
    upper.push((i?1:2)/divisor);
    out.push(points[i].map((v,j)=>(6*v-(i?lo*out[i-1][j]:0))/divisor));
  }
  for(let i=last-1;i>=0;i--)for(let j=0;j<2;j++)out[i][j]-=upper[i]*out[i+1][j];
  return out;
}
function zoom(points){
  const k=invoke('prefilter',()=>prefilter(points)), n=k.length-1;
  const at=i=>k[i<0?-i:i>n?2*n-i:i];
  const count=6*points.length;
  return Array.from({length:count},(_,i)=>{
    const u=i*n/(count-1), a=Math.floor(u),t=u-a;
    const weights=[(1-t)**3,4-6*t*t+3*t**3,4-6*(1-t)**2+3*(1-t)**3,t**3];
    return [0,1].map(j=>weights.reduce((s,w,m)=>s+w*at(a-1+m)[j],0)/6);
  });
}
function warp(xy,a,h){
  return xy.map(([x,y])=>[(x+y*(a/5+.1))*(1+h/10),y]);
}
function distances(z,q){
  return Float64Array.from(z,([x,y])=>{
    let best=Infinity;
    for(let i=0;i<q.length;i++){
      const dx=x-q[i][0],dy=y-q[i][1];
      best=Math.min(best,dx*dx+dy*dy);
    }
    return Math.sqrt(best);
  });
}
function clip(d,r){
  return d.map(v=>Math.max(0,Math.min(1,r-v)));
}

export function* generate(s,program,c,noise){
  s.x=invoke('copy',()=>noise.slice());
  yield {line:0,value:'21 · σ = 8',hold:.14};
  s.key=invoke('readKey',()=>program.key);
  yield {line:1,value:'90 B'};
  s.p=invoke('decode',()=>decode(s.key,c));
  yield {line:2,value:'['+s.p.join(', ')+']'};
  s.steps=0;
  for(const level of steps){
    yield {line:3,value:'s = '+level};
    s.x=invoke('shrink',()=>shrink(s.x,level));
    s.steps++;
    yield {line:4,value:'X[0] = '+s.x[0].toFixed(4)};
  }
  [s.a,s.h,s.w]=invoke('slice',()=>s.x.slice(18));
  yield {line:5,value:[s.a,s.h,s.w].map(v=>v.toFixed(3)).join(' · ')};
  s.xy=invoke('grid',()=>grid(program.center));
  yield {line:6,value:'28 × 28'};
  s.base=invoke('toPoints',()=>toPoints(s.p));
  yield {line:7,value:'9 · ('+s.base[0].join(', ')+')',hold:.19};
  s.knots=invoke('deform',()=>deform(s.base,s.x,program.jitter));
  yield {line:8,value:'('+s.knots[0].map(v=>v.toFixed(2)).join(', ')+')',hold:.18};
  s.q=invoke('zoom',()=>zoom(s.knots));
  yield {line:9,value:'9 → 54',hold:.26};
  s.z=invoke('warp',()=>warp(s.xy,s.a,s.h));
  yield {line:10,value:'28 × 28 · '+(1+s.h/10).toFixed(3)+'×',hold:.16};
  s.d=invoke('distances',()=>distances(s.z,s.q));
  yield {line:11,value:'min = '+Math.min(...s.d).toFixed(3)+' px',hold:.25};
  s.output=invoke('clip',()=>clip(s.d,program.radius+s.w/4));
  yield {line:12,value:'28 × 28 · [0, 1]',hold:.8};
}
