// The target is the middle image. Only the immediate neighbors can contribute
// to its Sobel derivatives. Repeated boundary pixels implement SciPy reflect
// for radius one, including singleton batches.
const f=Math.fround, eps=f(1e-5), N=784, side=28;
const make=(n,fn)=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=fn(i);return a};
const sum=a=>{let n=0;for(const x of a)n+=x;return n};
const at=(a,x,y)=>a[28*Math.max(0,Math.min(27,y))+Math.max(0,Math.min(27,x))];

export function unpack(buffer){
  if(buffer.byteLength!==15240)throw Error('Model size');
  const sc=new Float32Array(buffer,0,10),b=new Float32Array(buffer,40,10);
  const Wq=new Int8Array(buffer,80);
  return {Wq,sc,b};
}
export function indices(i,offset=0){
  const clip=k=>offset?(k+offset+2000)%2000:Math.min(1999,Math.max(0,k));
  return [clip(i-1),i,clip(i+1)];
}
export function batch(images,i,offset=0){
  return indices(i,offset).map(k=>images.subarray(N*k,N*(k+1)));
}
function translate(image,dx,dy){
  return make(N,i=>{
    const x=i%side-dx,y=Math.floor(i/side)-dy;
    return x<0||x>=side||y<0||y>=side?0:f(1/255)*image[side*y+x];
  });
}
function foreground(image){
  const ordered=image.slice().sort(),k=(N-1)*.16,j=Math.floor(k);
  const floor=f(ordered[j]+(ordered[j+1]-ordered[j])*(k-j));
  return image.map(v=>Math.max(0,v-floor));
}
function standardize(a){
  const mean=f(sum(a)/N),diff=a.map(x=>x-mean);
  const scale=f(f(Math.sqrt(f(sum(diff.map(x=>x*x))/N)))+eps);
  return diff.map(v=>v/scale);
}
const g=Array.from({length:7},(_,i)=>Math.exp(-.5*((i-3)/.7)**2));
const kernel=g.map(w=>w/sum(g));
function gaussian(a){
  for(const axis of [1,0]){
    a=make(N,i=>{
      let v=0;
      const x=i%side,y=(i/side)|0;
      for(let k=-3;k<=3;k++)v+=kernel[k+3]*at(a,x+(axis?0:k),y+(axis?k:0));
      return v;
    });
  }
  return a;
}
function spatial(a){
  const result=new Float32Array(2*N);
  for(let i=0;i<N;i++){
    const x=i%side,y=(i/side)|0;
    result[i]=(at(a,x+1,y)-at(a,x-1,y))/(x===0||x===27?1:2);
    result[i+N]=(at(a,x,y+1)-at(a,x,y-1))/(y===0||y===27?1:2);
  }
  return result;
}
function sobel(layers){
  const result=new Float32Array(2*N),planes=layers.length===1?[layers[0],layers[0],layers[0]]:layers;
  for(const horizontal of [true,false]){
    const mixed=make(N,i=>{
      const dx=+horizontal,dy=1-dx,x=i%side,y=(i/side)|0;
      const diff=a=>f(at(a,x+dx,y+dy)-at(a,x-dx,y-dy));
      return diff(planes[0])+2*diff(planes[1])+diff(planes[2]);
    });
    for(let i=0;i<N;i++){
      const dx=+!horizontal,dy=1-dx,x=i%side,y=(i/side)|0;
      result[i+(horizontal?0:N)]=at(mixed,x+dx,y+dy)+2*mixed[i]+at(mixed,x-dx,y-dy);
    }
  }
  return result;
}
function directions(d,mag){
  const bins=new Float32Array(N*16),turn=f(2*Math.PI);
  for(let i=0;i<N;i++){
    let angle=f(Math.atan2(d[i+N],d[i]));
    if(angle<0)angle=f(angle+turn);
    const u=f(angle*f(16/(2*Math.PI))),k=Math.floor(u),w=u-k;
    bins[i*16+(k&15)]=mag[i]*f(1-w);
    bins[i*16+((k+1)&15)]=mag[i]*w;
  }
  return bins;
}
function norm(values,weight=1){
  const length=f(f(Math.sqrt(sum(values.map(x=>x*x))))+eps);
  return values.map(v=>f(weight)*f(v/length));
}
function histograms(bins,grid,signed){
  const cells=new Float32Array(grid*grid*8),s=28/grid;
  for(let i=0;i<N;i++){
    const p=8*(Math.floor(i%side/s)+grid*Math.floor(i/side/s));
    for(let b=0;b<8;b++){
      const j=i*16+(signed?2*b:b);
      cells[p+b]+=f(bins[j]+bins[j+(signed?1:8)]);
    }
  }
  const energy=make(grid*grid,i=>{
    let e=0;
    for(let j=8*i;j<8*i+8;j++)e+=cells[j]*cells[j];
    return e;
  });
  // Two separable nearest-edge uniform filters with SciPy's rolling sum.
  const bound=i=>Math.max(0,Math.min(grid-1,i));
  let avg=energy;
  for(const stride of [grid,1]){
    const tmp=new Float32Array(grid*grid);
    for(let k=0;k<grid;k++){
      const offset=stride===1?k*grid:k;
      const v=i=>avg[offset+bound(i)*stride];
      let total=v(0)+v(0)+v(1);
      for(let i=0;i<grid;i++){
        if(i)total+=v(i+1)-v(i-2);
        tmp[offset+i*stride]=total/3;
      }
    }
    avg=tmp;
  }
  for(let i=0;i<energy.length;i++){
    const scale=f(f(Math.sqrt(avg[i]))+eps);
    for(let j=8*i;j<8*i+8;j++)cells[j]=Math.sqrt(f(cells[j]/scale));
  }
  return norm(cells);
}
function pool(image,g,max=false){
  const s=28/g;
  return make(g*g,i=>{
    let acc=0;
    for(let y=0;y<s;y++)for(let x=0;x<s;x++){
      const v=image[28*(s*(i/g|0)+y)+s*(i%g)+x];
      acc=max?Math.max(acc,v):acc+v;
    }
    return max?acc:acc/(s*s);
  });
}
function appearance(fg,z,blur,mag){
  const fine=pool(z,14),coarse=pool(z,7),edges=pool(mag,14);
  const profile=make(56,i=>{
    const a=i<28?fine:edges;
    let total=0;
    for(let k=0;k<14;k++)total+=a[i%28<14?i%14*14+k:k*14+i%14];
    return total/14;
  });
  const asymmetry=make(28,i=>{
    const j=7*(i>>2);
    return Math.abs(coarse[j+i%4]-coarse[j+6-i%4]);
  });
  const detail=pool(z.map((v,i)=>Math.abs(v-blur[i])),7);
  return [norm(fine),norm(coarse),norm(detail.map(Math.sqrt),.7),
    norm(pool(mag,7,true).map(Math.sqrt),.7),norm(pool(fg,7,true),.7),
    norm(profile,.7),norm(asymmetry,.7)];
}
function join(groups){
  const a=new Float32Array(1516);
  let n=0;
  for(const g of groups){a.set(g,n);n+=g.length}
  if(n!==a.length)throw Error('Feature count');
  return a;
}
function scores(x,W,b){
  return make(10,j=>{
    let total=0;
    for(let i=0;i<x.length;i++)total+=W[10*i+j]*x[i];
    return total+b[j];
  });
}
function winner(a){return a.every(Number.isFinite)?a.indexOf(Math.max(...a)):0}

// Yield at the operations that have just computed both sides of the display.
// The worker advances this generator one step at a time.
function blend(pair,features){
  return features.map((v,i)=>v.map((x,j)=>pair?pair[i][j]+x/8:x/2));
}
const operations={make,translate,foreground,standardize,gaussian,sobel,spatial,directions,
  histograms,appearance,join,blend,scores,winner};

export function* compare(images,round,{Wq,sc,b},ops=operations){
  const {make,translate,foreground,standardize,gaussian,sobel,spatial,directions,
    histograms,appearance,join,blend,scores,winner}=ops;
  const W=make(Wq.length,i=>Wq[i]*sc[i%10]);
  yield {pos:1,data:[Wq,sc,b]};
  let pair;
  for(const [dx,dy] of [[0,0],[0,-1],[-1,0],[0,1],[1,0]]){
    const frames=images.map(image=>translate(image,dx,dy));
    const meta={dx,dy};
    yield {...meta,pos:2,data:[frames[1],frames[1]]};
    const fg=frames.map(foreground);
    yield {...meta,pos:3,data:[fg[1],fg[1]]};
    const z=fg.map(standardize);
    yield {...meta,pos:4,data:[z[1],z[1]]};
    const blur=z.map(gaussian);
    yield {...meta,pos:5,data:[blur[1],blur[1]]};
    const inputs=[[blur[1]],blur];
    const d=inputs.map(a=>round===4?sobel(a):spatial(a[1]||a[0]));
    yield {...meta,pos:6,data:d};
    const mag=d.map(a=>make(N,i=>Math.hypot(a[i],a[i+N])));
    yield {...meta,pos:7,data:mag};
    const bins=d.map((a,i)=>directions(a,mag[i]));
    yield {...meta,pos:8,data:bins};
    const hog=bins.map(a=>[false,true].flatMap(sign=>[7,4].map(g=>histograms(a,g,sign))));
    yield {...meta,pos:9,data:hog.map(x=>x[0])};
    const extra=mag.map(m=>appearance(fg[1],z[1],blur[1],m));
    yield {...meta,pos:10,data:extra.map(x=>x[0])};
    const features=hog.map((h,i)=>join([...h,...extra[i]]));
    yield {...meta,pos:11,data:features};
    pair=blend(pair,features);
    yield {...meta,pos:12,data:pair};
  }
  const points=pair.map(x=>scores(x,W,b));
  yield {pos:13,data:points};
  const labels=points.map(winner);
  yield {pos:14,data:points,labels,last:true};
}

// Capture actual direct calls in each generator advance, including the
// chosen derivative. Adjacent identical calls are collapsed as they occur.
export function* traced(images,round,model){
  let calls=[];
  const measured={};
  for(const [name,fn] of Object.entries(operations)){
    measured[name]=(...args)=>{
      const path='compare › '+name;
      if(calls.at(-1)?.path===path)calls.at(-1).n++;
      else calls.push({path,n:1});
      return fn(...args);
    };
  }
  for(const event of compare(images,round,model,measured)){
    yield {...event,owner:'compare',calls};
    calls=[];
  }
}
export const locations=[181, 186, 188, 190, 192, 195, 197, 199, 201, 203, 205, 207, 210, 212];
