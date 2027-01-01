// Geometry and random-stream conventions from the pinned CARD racing sandbox.
// Keep the streams separate so changing the pads preserves unrelated draws.
const {cos,sin,abs,min,max,PI,hypot,sqrt,floor,ceil}=Math;
const turn=2*PI;
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
export const patterns=['scatter','pockets','drift','orbit','grid','split'];

function stream(seed){
  let x=seed>>>0;
  return ()=>{
    x=(x+0x6d2b79f5)>>>0;
    let n=Math.imul(x^(x>>>15),x|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return (((n^(n>>>14))>>>0)+.5)/4294967296;
  };
}
function permute(v,rand){
  for(let n=v.length;n>1;n--){
    const i=floor(rand()*n);
    [v[n-1],v[i]]=[v[i],v[n-1]];
  }
  return v;
}
function transform(points,rng){
  const a=turn*rng(),c=cos(a),s=sin(a),dx=rng()*1.28-.64,dy=rng()*1.28-.64;
  return points.map(([x,y])=>[c*x-s*y+dx,s*x+c*y+dy]);
}
const valid=n=>Number.isInteger(n)&&n>=4&&n<=16;
function counts(seed,options){
  const randomN=stream(seed^597903),randomP=stream(seed^294226);
  const n=4+floor(13*randomN());
  if(valid(options.rockets)||valid(options.pads))
    return [valid(options.rockets)?options.rockets:n,valid(options.pads)?options.pads:4+floor(13*randomP())];
  const which=stream(seed^179573753)();
  if(which>=.9)return [n,n];
  let m=4+floor(12*randomP());
  if(m>=n)m++;
  return which<.8?[max(n,m),min(n,m)]:[min(n,m),max(n,m)];
}
function grid(n,gap,rng,center=0){
  const cols=ceil(sqrt(n)),rows=ceil(n/cols);
  const jitter=()=>.32*(rng()-.5);
  return list(n,i=>{
    const r=floor(i/cols),count=min(cols,n-r*cols);
    return [gap*(i%cols-(count-1)/2)+jitter()+center,gap*(r-(rows-1)/2)+jitter()];
  });
}
function orbit(n,rng){
  const nCore=n<9?0:n<11?1:floor(n/3);
  function ring(n,r){
    const a=rng()*turn;
    return list(n,i=>[r*cos(a+turn*i/n),r*sin(a+turn*i/n)]);
  }
  const outer=ring(n-nCore,nCore?6.65+.75*rng():4.6+1.7*rng());
  return outer.concat(ring(nCore,nCore===1?0:2.86+.22*rng()));
}
function fallback(n,gap,rng){
  let radius=9.6;
  for(let k=0;k<16;k++,radius+=.15){
    const points=[];
    for(let i=0;i<1500&&points.length<n;i++){
      const r=radius*sqrt(rng()),a=turn*rng(),x=r*cos(a),y=r*sin(a);
      if(points.every(([u,v])=>hypot(x-u,y-v)>=gap))points.push([x,y]);
    }
    if(points.length===n)return points;
  }
  throw Error('Invalid rocket layout');
}
function cloud(n,style,air,rng){
  const extent=(air?6.45:6.15)+.065*n+2.2*rng();
  const gap=air?2.84+.24*rng():3.12;
  const neighbor=style==='pockets'?.55+.34*rng():style==='drift'?.15+.32*rng():.16*rng();
  const cx=(rng()-.5)*extent,cy=(rng()-.5)*extent;
  const hole=style==='drift'?extent*(.32+.28*rng()):extent*.29*rng();
  const squash=.78+.22*rng();
  let best,high=-1;
  for(let round=0;round<12;round++){
    const limit=min(9.72,extent+.14*round);
    const points=[],spacing=[];
    for(let i=0;points.length<n&&i<900;i++){
      const near=points.length&&rng()<neighbor&&i<260;
      const [u,v]=near?points[floor(rng()*points.length)]:[0,0];
      const r=near?gap+.05+rng()**2*1.95:limit*sqrt(rng()),a=rng()*turn;
      const x=u+r*cos(a),y=v+r*sin(a)*(near?1:squash);
      if(x*x+y*y>limit*limit||(x-cx)**2+(y-cy)**2<hole*hole)continue;
      const nearest=min(...points.map(([px,py])=>(x-px)**2+(y-py)**2));
      if(nearest<gap*gap)continue;
      points.forEach(([px,py],j)=>spacing[j]=min(spacing[j],hypot(x-px,y-py)));
      spacing.push(sqrt(nearest));
      points.push([x,y]);
    }
    if(points.length!==n)continue;
    const mean=spacing.reduce((x,y)=>x+y)/n;
    const variation=sqrt(spacing.reduce((a,b)=>a+(b-mean)**2,0)/n)/mean;
    const radii=points.map(([x,y])=>hypot(x,y));
    const score=min(1,(max(...radii)-min(...radii))/limit/.55)+min(1,variation/.17);
    if(score>high){best=points;high=score}
    if(air||score>=1.99)break;
  }
  return best??fallback(n,gap,rng);
}
function positions(n,pattern,rng){
  if(pattern==='grid')return grid(n,3.65+.35*rng(),rng);
  if(pattern==='orbit')return orbit(n,rng);
  if(pattern==='split')return grid(ceil(n/2),3.47,rng,-5.25).concat(grid(floor(n/2),3.47,rng,5.25));
  return cloud(n,pattern,false,rng);
}
function readable(x,y,tilt,bearing,view){
  const along=x*cos(view)+y*sin(view),depth=x*sin(view)-y*cos(view);
  const lateral=sin(tilt)*cos(bearing-view),toward=-sin(tilt)*sin(bearing-view),up=cos(tilt);
  const limit=Math.tan(22*PI/180);
  for(const slope of [.53,.79]){
    const c=1/hypot(1,slope),s=slope*c;
    for(const [z,range] of [[8.6,49],[11.9,49],[8.6,Infinity]]){
      const h=(z-6.1)*c-depth*s;
      const ratio=(toward*c+up*s)/(range-depth*c-(z-6.1)*s);
      if(abs(lateral+along*ratio)<limit*abs(up*c-toward*s+h*ratio))return false;
    }
  }
  return true;
}
function quat(r,p,y){
  const a=cos(r/2),b=sin(r/2),c=cos(p/2),d=sin(p/2),e=cos(y/2),f=sin(y/2);
  return [a*c*e+b*d*f,b*c*e-a*d*f,a*d*e+b*c*f,a*c*f-b*d*e];
}
export function layout(seed=74,options={rockets:12,pads:10}){
  const [n,m]=counts(seed,options);
  const field=stream(seed^138531364),air=stream(seed^102484630),height=stream(seed^34672874);
  const style=rng=>patterns[floor(rng()*3)];
  const pattern=patterns.includes(options.pattern)?options.pattern:style(field);
  const xy=transform(positions(m,pattern,field),field);
  const heights=permute(list(m,i=>.18+7.2*(i===0?.11*height():i===1?1-.11*height():height())),height);
  const pads=permute(xy,stream(seed^1188712962)).map((p,i)=>[...p,heights[i]]);
  const spawn=permute(transform(cloud(n,style(air),true,air),air),air);
  const angle=turn*stream(seed^3063240865)(),heading=stream(seed^110523169);
  const side=heading()<.5?0:PI;
  const rockets=spawn.map(([x,y],i)=>{
    let lo=8.6;
    for(const [px,py,pz] of pads)if(hypot(x-px,y-py)<2.8)lo=max(lo,pz+1.25+2.9+.05);
    const tilt=(32+10*air())*PI/180,yaw=turn*(air()-.5);
    const base=angle+side+(i===1||(i>1&&heading()<.5)?PI:0);
    let bearing=base;
    for(let j=0;j<16;j++){
      const b=base+(heading()-.5)*2.15;
      if(readable(x,y,tilt,b,angle)){bearing=b;break}
    }
    const d=bearing-yaw;
    const roll=-Math.asin(sin(tilt)*sin(d)),pitch=Math.atan2(sin(tilt)*cos(d),cos(tilt));
    const v=1.1+1.25*air(),direction=bearing+PI+PI/4.5*(2*air()-1);
    const spin=.22+.32*air(),axis=d-PI/2+(air()-.5)*1.8;
    const z=lo+(11.9-lo)*air();
    return {pose:[x,y,z,...quat(roll,pitch,yaw)],
      velocity:[v*cos(direction),v*sin(direction),-1.8+1.5*air(),spin*cos(axis),spin*sin(axis),(air()-.5)*.84]};
  });
  return {rockets,pads,pattern,angle};
}
