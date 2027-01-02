// Independent JS implementation of the pinned Scribble configuration.
// See tools/strokesum for provenance, the byte boundary and the label digest.
export const code='c32660b3ee9c01e00e6de3cfe9';
const N=177,make=n=>new Float64Array(n),arr=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const clip=x=>Math.min(1,Math.max(0,x)),tent=x=>Math.max(0,1-Math.abs(x));
const at=(a,y,x)=>x>=0&&y>=0&&x<28&&y<28?a[28*y+x]:0;
const dot=(a,b)=>{let sum=0;for(let i=0;i<N;i++)sum+=a[i]*b[i];return sum};
const tau=2*Math.PI;
export function unpack(hex){
  const number=BigInt('0x'+hex);
  return arr(8,i=>Number(number>>BigInt(13*i)&8191n));
}
function group(a,start){
  const ids=arr(4,i=>a[start+2*i]);
  return [...ids,(-ids.reduce((s,x)=>s+x,0))&8191];
}
function pen(u){
  let theta=tau*u[0],x=0,y=0;
  const xs=make(40),ys=make(40);
  for(let i=0;i<40;i++){
    const bend=2*u[1+Math.min(4,Math.floor(5*i/39))]-1;
    theta+=Math.sign(bend)*Math.abs(bend)**1.3*18/40;
    xs[i]=x+=Math.cos(theta)/40;ys[i]=y+=Math.sin(theta)/40;
  }
  const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys);
  const scale=20/Math.max(.05,width,height);
  for(const a of [xs,ys]){
    const mid=(Math.min(...a)+Math.max(...a))/2;
    for(let i=0;i<40;i++)a[i]=(a[i]-mid)*scale+13.5;
  }
  const ink=make(784);
  // Only pixels within 1.7 units of a stroke point can be nonzero.
  for(let i=0;i<40;i++){
    for(let r=Math.ceil(ys[i]-1.7);r<=ys[i]+1.7;r++)for(let c=Math.ceil(xs[i]-1.7);c<=xs[i]+1.7;c++){
      const d=Math.sqrt((c-xs[i])**2+(r-ys[i])**2);
      ink[r*28+c]=Math.max(ink[r*28+c],255*clip(1.7-d));
    }
  }
  return ink;
}

const filter=make(7).map((_,i)=>Math.exp(-2*(i-3)**2));
const kernel=filter.map(v=>v/filter.reduce((a,b)=>a+b));
function blur(image){
  let p=image;
  for(const stride of [1,28]){
    const out=make(784);
    for(let i=0;i<784;i++){
      const center=stride===1?i%28:i/28|0;
      for(let k=Math.max(-center,-3);k<=Math.min(27-center,3);k++)out[i]+=kernel[k+3]*p[i+k*stride];
    }
    p=out;
  }
  return p;
}
function frame(p){
  let mass=0,x=0,y=0,xx=0,xy=0,yy=0;
  for(let i=0;i<784;i++){
    const r=i/28|0,c=i%28,v=p[i];
    mass+=v;x+=c*v;y+=r*v;xx+=v*c*c;xy+=v*c*r;yy+=v*r*r;
  }
  mass=Math.max(1,mass);x/=mass;y/=mass;
  const vy=Math.max(1,yy/mass-y*y),cross=xy/mass-x*y,skew=cross/vy;
  return {x,y,skew,sx:Math.sqrt(Math.max(12,xx/mass-x*x-2*skew*cross+skew*skew*vy)),sy:Math.sqrt(vy)};
}
function histogram(p,{x,y,skew,sx,sy},grid,dirs,period,spacing,radius,gain){
  const vector=make(grid*grid*dirs);
  for(let r=0;r<28;r++)for(let c=0;c<28;c++){
    const dx=at(p,r,c+1)-at(p,r,c-1),dy=at(p,r+1,c)-at(p,r-1,c);
    const a=dx*sx,b=(dy+skew*dx)*sy,length=Math.sqrt(a*a+b*b);
    if(!length)continue;
    const orientation=(Math.atan2(b,a)+tau)%period*dirs/period;
    const bin=Math.floor(orientation),fraction=orientation-bin;
    for(let i=0;i<grid;i++){
      const vertical=tent(((r-y)/sy-(i-(grid-1)/2)*spacing)/radius);
      if(!vertical)continue;
      for(let j=0;j<grid;j++){
        const w=length*vertical*tent(((c-x-skew*(r-y))/sx-(j-(grid-1)/2)*spacing)/radius);
        const base=(i*grid+j)*dirs;
        vector[base+bin%dirs]+=w*(1-fraction);
        vector[base+(bin+1)%dirs]+=w*fraction;
      }
    }
  }
  const mass=Math.max(1e-6,vector.reduce((a,b)=>a+b,0));
  return vector.map(v=>gain*Math.sqrt(v/mass));
}
const grid=make(24).map((_,k)=>((k+.5)/12-1)*2.7);
function straighten(p,{x,y,skew,sx,sy}){
  const out=make(576);
  for(let i=0;i<576;i++){
    const v=grid[i/24|0]*sy,a=grid[i%24]*sx+skew*v+x,b=y+v,r=Math.floor(b),c=Math.floor(a);
    let total=0;
    for(let u=0;u<=1;u++)for(let w=0;w<=1;w++)total+=at(p,r+u,c+w)*(u?b-r:1-b+r)*(w?a-c:1-a+c);
    out[i]=clip(total/255*1.5);
  }
  return out;
}
const pool=arr(4,k=>make(576).map((_,i)=>tent((grid[i/24|0]-(k<2?-.65:.65))/1.5)*tent((grid[i%24]-(k%2?.65:-.65))/1.5)));
function hollows(ink){
  const sides=arr(4,()=>make(576));
  for(let r=0;r<24;r++)for(let c=0;c<24;c++){
    const indices=[24*r+c,24*r+23-c,24*c+r,24*(23-c)+r];
    for(let k=0;k<4;k++){
      const i=indices[k],step=k<2?1:24;
      sides[k][i]=Math.max(ink[i],c?sides[k][i+(k%2?step:-step)]:0);
    }
  }
  const maps=arr(5,()=>make(576)),features=make(20);
  for(let k=0;k<5;k++)for(let i=0;i<576;i++){
    let weight=1-ink[i];
    for(let s=0;s<4;s++)weight*=s+1===k?1-sides[s][i]:sides[s][i];
    maps[k][i]=weight;
    for(let q=0;q<4;q++)features[k*4+q]+=weight*pool[q][i];
  }
  return {maps,features:features.map(x=>.35*(x/144)**.35)};
}
const fine=(p,f)=>histogram(p,f,5,5,Math.PI,.8,.85,1);
const coarse=(p,f)=>histogram(p,f,2,8,tau,1.2,1.2,.6);
function look(image){
  const p=blur(image),f=frame(p);
  return [...fine(p,f),...coarse(p,f),...hollows(straighten(p,f)).features];
}

function invert(matrix){
  const out=arr(N,i=>{const a=make(N);a[i]=1;return a});
  for(let j=0;j<N;j++){
    const v=1/matrix[j][j];
    for(let c=0;c<N;c++){matrix[j][c]*=v;out[j][c]*=v}
    for(let r=0;r<N;r++)if(r!==j){
      const t=matrix[r][j];
      for(let c=0;c<N;c++){matrix[r][c]-=t*matrix[j][c];out[r][c]-=t*out[j][c]}
    }
  }
  return out;
}
export function setup(){
  let state=0n;
  const wrap=x=>BigInt.asUintN(64,x);
  function uniform(){
    state=wrap(state+0x9e3779b97f4a7c15n);
    let z=wrap((state^(state>>30n))*0xbf58476d1ce4e5b9n);
    z=wrap((z^(z>>27n))*0x94d049bb133111ebn);
    return Number((z^(z>>31n))>>11n)/2**53;
  }
  const normal=()=>Math.sqrt(-2*Math.log(1-uniform()))*Math.cos(tau*uniform());
  const noise=arr(6,()=>arr(6,()=>.07*normal()));
  const cov=arr(N,()=>make(N)),center=make(N);
  for(let k=0;k<2000;k++){
    const perturbed=[],raw=arr(6,()=>{const x=uniform();perturbed.push(x+.05*normal());return x});
    // The reference consumes five length jitters and one pen jitter even at zero gain.
    for(let j=0;j<6;j++)normal();
    const a=look(pen(raw)),b=look(pen(perturbed)),delta=a.map((v,i)=>v-b[i]);
    for(let i=0;i<N;i++)for(let j=0;j<=i;j++)cov[i][j]+=delta[i]*delta[j]/4000;
  }
  const ridge=3*cov.reduce((v,row,i)=>v+row[i],0)/N;
  for(let i=0;i<N;i++){
    cov[i][i]+=ridge;
    for(let j=0;j<i;j++)cov[j][i]=cov[i][j];
  }
  const metric=invert(cov);
  for(let k=0;k<2000;k++){
    const item=look(pen(arr(6,uniform)));
    for(let i=0;i<N;i++)center[i]+=item[i]/2000;
  }
  return {noise,center,metric};
}
function stroke(id,{noise}){
  let base=2;
  for(let i=0;i<60;i++)base=(1+base)**(1/7);
  const turns=arr(6,k=>(id*base**(-1-k)+.5)%1);
  return noise.map(row=>pen(row.map((x,k)=>x+turns[k])));
}
function prototype(images,{center,metric}){
  const vector=make(N);
  for(const img of images){
    const f=look(img);
    for(let j=0;j<N;j++)vector[j]+=f[j]/6;
  }
  const sharpened=vector.map((v,i)=>1.2*(v-center[i]));
  const w=Float64Array.from(metric,row=>dot(row,sharpened));
  let bias=0;
  for(let i=0;i<N;i++)bias-=.35*w[i]*sharpened[i]+w[i]*center[i];
  return {w,bias};
}
function evaluate({w,bias},f){
  for(let j=0;j<N;j++)bias+=w[j]*f[j];
  return bias;
}
const best=s=>s.indexOf(Math.max(...s));
export function classifier(){
  const config=setup(),free=unpack(code),ids=[...group(free,0),...group(free,1)];
  const models=ids.map(i=>prototype(stroke(i,config),config));
  return image=>{
    const feature=look(image);
    return best(models.map(m=>evaluate(m,feature)));
  };
}

// Stop after each outer operation. Only the original digit program, input
// pixels and a deterministic, synthetic Scribble calibration enter this loop.
export function* run(image,config){
  const calls=[],inks=[],models=[];
  function call(fn,...args){
    const path='run › '+fn.name;
    if(calls.at(-1)?.path===path)calls.at(-1).n++;
    else calls.push({path,n:1});
    return fn(...args);
  }
  const stop=(tag,data)=>({tag,owner:'run',calls:calls.splice(0),inks:inks.slice(),...data});
  const words=call(unpack,code);
  yield stop('words',{words});
  const ids=[...call(group,words,0),...call(group,words,1)];
  yield stop('ids',{ids});
  for(const id of ids){
    const sketches=call(stroke,id,config);
    yield stop('stroke',{id,sketches});
    const model=call(prototype,sketches,config);
    yield stop('proto',{id,model,sketches});
    models.push(model);
    inks.push(sketches[0]);
  }
  const p=call(blur,image);
  yield stop('blur',{p});
  const f=call(frame,p);
  yield stop('frame',{p,f});
  const a=call(fine,p,f);
  yield stop('fine',{a});
  const b=call(coarse,p,f);
  yield stop('coarse',{b});
  const ink=call(straighten,p,f);
  yield stop('ink',{ink});
  const h=call(hollows,ink);
  yield stop('hollows',{h});
  const scores=models.map(m=>call(evaluate,m,[...a,...b,...h.features]));
  yield stop('scores',{scores});
  const digit=call(best,scores);
  yield stop('best',{digit,scores,last:true});
}
export function positions(source){
  // Yield immediately follows each corresponding calculation.
  const out={};
  source.split('\n').forEach((line,i)=>{
    const m=line.match(/^\s*yield stop\('([a-z]+)'/);
    if(m)out[m[1]]=i;
  });
  return out;
}
