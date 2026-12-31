// Parallel camera in v3/sim/env.py. Projection uses XY only, depth uses Z.
// The upstream evaluator excludes geoms in group 1. No object identity or
// pixel-to-body map is handed to the Python policy.
const W=400,H=240,N=W*H;
const {cos,sin,PI,min,max,ceil,floor,round}=Math;
function nearest(v){return v%1===.5?2*round(v/2):round(v)}
// Resolve in sample order. Adding four bytes as integers loses the
// single-precision rounding at half-integer edges. See tools/pz3/resolve.py.
const norm=Float32Array.from({length:256},(_,i)=>i/255);
function resolve(a,b,c,d){
  const f=Math.fround;
  return nearest(63.75*f(f(f(norm[a]+norm[b])+norm[c])+norm[d]));
}
const materials=new Map();
function shape(type){
  if(materials.has(type))return materials.get(type);
  const v=[],indices=[];
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  if(type===6){
    for(let i=0;i<8;i++)v.push(i&1?1:-1,i&2?1:-1,i&4?1:-1);
    quad(4,5,7,6);quad(0,2,3,1);
    quad(0,1,5,4);quad(2,6,7,3);quad(1,3,7,5);quad(0,4,6,2);
  }else if(type===5||type===4){
    const steps=type===5?1:16,rays=28;
    for(let j=0;j<=steps;j++){
      const theta=PI*(j/steps-.5),r=type===5?1:cos(theta);
      for(let k=0;k<rays;k++){
        const phi=2*PI*k/rays;
        v.push(r*cos(phi),r*sin(phi),sin(theta));
        if(j){
          const here=j*rays+k,next=j*rays+(k+1)%rays;
          quad(here-rays,next-rays,next,here);
        }
      }
    }
    if(type===5)for(let k=2;k<rays;k++)indices.push(0,k,k-1,rays,k-1+rays,k+rays);
  }else throw Error('Unexpected AOI shape '+type);
  const result={vertices:new Float64Array(v),indices:new Uint16Array(indices)};
  materials.set(type,result);
  return result;
}

export function sensor(m,sx=[6,14,2,10],sy=[2,6,10,14],sub=256){
  const colors=new Uint32Array(N*4),depth=new Float32Array(N*4);
  const image=new Uint8Array(N*3),touched=new Int32Array(N),mask=new Uint8Array(N);
  const flat=0xcccccc;
  image.fill(204);depth.fill(-1);colors.fill(flat);
  let count=0;
  const objects=[];
  const size=m.geom_size,type=m.geom_type,rgba=m.geom_rgba,group=m.geom_group;
  if(type[0]!==6||group[0]!==0||rgba[0]!==Math.fround(.8))throw Error('Unexpected AOI work surface');
  for(let i=1;i<m.ngeom;i++){
    if(group[i]===1||!rgba[4*i+3])continue;
    const {vertices,indices}=shape(type[i]);
    const points=vertices.slice(),xyz=Array.from(size.slice(i*3,i*3+3));
    if(type[i]===5){xyz[2]=xyz[1];xyz[1]=xyz[0]}
    for(let k=0;k<points.length;k++)points[k]*=xyz[k%3];
    const color=[0,1,2].reduce((p,c)=>p|nearest(255*rgba[4*i+c])<<(c*8),0);
    objects.push({i,points,indices,color,screen:new Float64Array(points.length)});
  }
  function triangle(v,I,J,K,col){
    const a=I*3,b=J*3,c=K*3;
    const x=v[a],y=v[a+1],z=v[a+2];
    const bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1];
    const u=bx-x,v1=by-y,r=cx-x,s=cy-y;
    const area=u*s-v1*r;
    if(area<=0)return;
    const loX=max(0,floor(min(x,bx,cx)/16)),hiX=min(W,ceil(max(x,bx,cx)/16));
    const loY=max(0,floor(min(y,by,cy)/16)),hiY=min(H,ceil(max(y,by,cy)/16));
    if(hiX<=loX||hiY<=loY)return;
    const db=(v[b+2]-z)/area,dc=(v[c+2]-z)/area;
    for(let j=loY;j<hiY;j++){
      const y0=16*j-y,offset=(H-1-j)*W;
      for(let i=loX;i<hiX;i++){
        const x0=16*i-x,p=offset+i;
        for(let n=0;n<4;n++){
          const xx=x0+sx[n],yy=y0+sy[n];
          const w=xx*s-yy*r,t=yy*u-xx*v1;
          if(w<0||t<0||w+t>area)continue;
          const k=p*4+n,d=Math.fround(z+w*db+t*dc);
          if(d<=depth[k])continue;
          if(!mask[p]){mask[p]=1;touched[count++]=p}
          depth[k]=d;colors[k]=col;
        }
      }
    }
  }
  function frame(d){
    const pos=d.geom_xpos,rot=d.geom_xmat;
    for(let j=0;j<count;j++){
      const p=touched[j],c=3*p;
      mask[p]=0;image[c]=image[c+1]=image[c+2]=204;
      for(let k=p*4;k<(p+1)*4;k++){depth[k]=-1;colors[k]=flat}
    }
    count=0;
    for(const {i,points:v,indices:f,screen:t,color} of objects){
      const a=i*3,b=i*9;
      if(Math.abs(pos[a])>.5||Math.abs(pos[a+1])>.35)continue;
      for(let k=0;k<v.length;k+=3){
        const x=v[k],y=v[k+1],z=v[k+2];
        const X=pos[a]+rot[b]*x+rot[b+1]*y+rot[b+2]*z;
        const Y=pos[a+1]+rot[b+3]*x+rot[b+4]*y+rot[b+5]*z;
        t[k]=round((200+500*X)*sub)*16/sub;
        t[k+1]=round((120+500*Y)*sub)*16/sub;
        t[k+2]=Math.fround(Math.fround(pos[a+2])-1)+rot[b+6]*x+rot[b+7]*y+rot[b+8]*z;
      }
      for(let k=0;k<f.length;k+=3)triangle(t,f[k],f[k+1],f[k+2],color);
    }
    for(let i=0;i<count;i++){
      const p=touched[i],k=p*4;
      const a=colors[k],b=colors[k+1],c=colors[k+2],d=colors[k+3];
      for(let j=0;j<3;j++){
        const n=j*8;
        image[p*3+j]=resolve(a>>n&255,b>>n&255,c>>n&255,d>>n&255);
      }
    }
    return image;
  }
  return frame;
}
