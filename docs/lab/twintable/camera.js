// Orthographic RGB at the instant the Python controller requests a frame.
// All surfaces use the scene's ambient light of 1, diffuse and specular of 0.
// No semantic IDs or task information feed the image. The original LUT in
// sim.Cell.trial applies its seeded channel gains to the returned bytes.
const W=640,H=480,N=28,K=16;
const f=Math.fround;
function solid(kind){
  const vertices=[],faces=[];
  function v(x,y,z){vertices.push([x,y,z]);return vertices.length-1}
  function strip(a,b){for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    faces.push([a[i],a[j],b[j]],[a[i],b[j],b[i]]);
  }}
  if(kind===6){
    for(let k=0;k<3;k++)for(const side of [-1,1]){
      const make=(i,j)=>{
        const a=[0,0,0];
        a[k]=side;a[(k+1)%3]=i/2-1;a[(k+2)%3]=j/2-1;
        return v(...a);
      };
      const grid=Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>make(i,j)));
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        const [a,b,c,d]=[grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]];
        faces.push([a,b,c],[a,c,d]);
      }
    }
  }else{
    function ring(z,r){return Array.from({length:N},(_,j)=>{
      const a=f(2*Math.PI*j/N);
      return v(f(r*f(Math.cos(a))),f(r*f(Math.sin(a))),z);
    })}
    if(kind===4){
      let prev;
      for(let i=-K/2;i<=K/2;i++){
        const a=f(i*Math.PI/K),curr=ring(f(Math.sin(a)),Math.abs(i)===K/2?0:f(Math.cos(a)));
        if(prev)strip(prev,curr);prev=curr;
      }
    }else if(kind===5){
      const bottom=ring(-1,1),top=ring(1,1);
      let prev=bottom;
      for(let i=1;i<=K;i++){
        const band=i===K?top:ring(2*i/K-1,1);strip(prev,band);prev=band;
      }
      for(const [base,z] of [[bottom,-1],[top,1]]){
        const centre=v(0,0,z);
        for(let i=0;i<N;i++)faces.push([base[i],base[(i+1)%N],centre]);
      }
    }else throw Error('Unknown camera primitive '+kind);
  }
  return {vertices,faces};
}

const cache=new Map([4,5,6].map(k=>[k,solid(k)]));
export function camera({kind,size,rgba}){
  const depth=new Float64Array(W*H);
  const items=[...kind].map((k,i)=>{
    const dims=[...size.slice(3*i,3*i+3)];
    if(k===5){dims[2]=dims[1];dims[1]=dims[0]}
    const {vertices,faces}=cache.get(k);
    return {i,dims,vertices,faces,rgb:Uint8Array.from(rgba.slice(4*i,4*i+3),x=>Math.round(x*255))};
  });
  return function read(pos,rot,pixels){
    pixels.fill(0);depth.fill(-Infinity);
    for(const {i,dims,vertices,faces,rgb} of items){
      const q=3*i,w=9*i;
      const x0=f(pos[q]),y0=f(pos[q+1]),z0=f(pos[q+2]);
      const M=Array.from({length:9},(_,n)=>f(f(rot[w+n])*f(dims[n%3])));
      const pts=vertices.map(([a,b,c])=>{
        const x=x0+M[0]*a+M[1]*b+M[2]*c;
        const y=y0+M[3]*a+M[4]*b+M[5]*c;
        const z=z0+M[6]*a+M[7]*b+M[8]*c;
        return [Math.round((319.5+x*1000)*256)/256,Math.round((239.5-y*1000)*256)/256,z];
      });
      for(const [a,b,c] of faces)paint(pts[a],pts[b],pts[c],depth,pixels,rgb);
    }
  };
}

function paint(A,B,C,depth,pixels,rgb){
  const [x,y,z]=A,[u,v,l]=B,[s,t,h]=C;
  const minX=Math.max(0,Math.ceil(Math.min(x,u,s))),maxX=Math.min(W-1,Math.floor(Math.max(x,u,s)));
  const minY=Math.max(0,Math.ceil(Math.min(y,v,t))),maxY=Math.min(H-1,Math.floor(Math.max(y,v,t)));
  if(minX>maxX||minY>maxY)return;
  const dx=u-x,dy=v-y,ex=s-x,ey=t-y,area=dx*ey-ex*dy;
  if(area===0)return;
  const sign=area>0?1:-1,k=sign/area;
  // The GL lower-left fill rule includes only one side of a shared edge.
  // y increases downward in the returned camera image.
  const skipM=sign*ey<0||(ey===0&&sign*ex<0);
  const skipN=sign*dy>0||(dy===0&&sign*dx>0);
  const skipA=sign*(v-t)<0||(v===t&&sign*(s-u)>0);
  for(let j=minY;j<=maxY;j++){
    let p=minX+W*j;
    for(let i=minX;i<=maxX;i++,p++){
      const m=sign*((i-x)*ey-(j-y)*ex);
      if(m<0)continue;
      const n=sign*(dx*(j-y)-dy*(i-x));
      if(n<0||m+n>sign*area)continue;
      if((m===0&&skipM)||(n===0&&skipN)||(m+n===sign*area&&skipA))continue;
      const zz=z+k*(m*(l-z)+n*(h-z));
      if(zz<=depth[p])continue;
      depth[p]=zz;
      pixels[3*p]=rgb[0];pixels[3*p+1]=rgb[1];pixels[3*p+2]=rgb[2];
    }
  }
}
