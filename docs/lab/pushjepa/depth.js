// Rasterise the actual world in the wrist camera, independently of the UI
// camera and goal guides. Every triangle participates in one shared z buffer.
const width=1024,height=768;
const localPoint=(r,j,v)=>[
  r[j]*v[0]+r[j+1]*v[1]+r[j+2]*v[2],
  r[j+3]*v[0]+r[j+4]*v[1]+r[j+5]*v[2],
  r[j+6]*v[0]+r[j+7]*v[1]+r[j+8]*v[2]];
export function point(r,p,i,v){
  const [x,y,z]=localPoint(r,9*i,v);
  return [x+p[3*i],y+p[3*i+1],z+p[3*i+2]];
}
const col=(r,k,v)=>r[k]*v[0]+r[k+3]*v[1]+r[k+6]*v[2];
function tris(m,i){
  const [r,t,h]=m.geom_size.slice(3*i,3*i+3),type=m.geom_type[i];
  if(type===6){
    const pts=Array.from({length:8},(_,v)=>[v&1?r:-r,v&2?t:-t,v&4?h:-h]);
    return [pts,[0,3,1,0,2,3,4,5,7,4,7,6,0,1,5,0,5,4,2,6,7,2,7,3,0,4,6,0,6,2,1,3,7,1,7,5]];
  }
  if(type===7){
    const id=m.geom_dataid[i],a=3*m.mesh_vertadr[id],b=3*m.mesh_faceadr[id];
    return [Array.from({length:m.mesh_vertnum[id]},(_,j)=>m.mesh_vert.slice(a+3*j,a+3*j+3)),
      m.mesh_face.slice(b,b+3*m.mesh_facenum[id])];
  }
  const pts=[],faces=[],n=40;
  function ring(radius,z){
    const k=pts.length;
    for(let j=0;j<n;j++){
      const angle=j*(2*Math.PI/n);
      pts.push([radius*Math.cos(angle),radius*Math.sin(angle),z]);
      if(k){
        const x=k+j,y=k+(j+1)%n;
        faces.push(x-n,y-n,y,x-n,y,x);
      }
    }
  }
  if(type===5){
    ring(0,-t);ring(r,-t);ring(r,t);ring(0,t);
  }else if(type===2||type===3){
    for(const sgn of [-1,1]){
      const off=type===3?sgn*t:0;
      for(let j=0;j<=10;j++){
        const a=(sgn<0?j-10:j)*Math.PI/20;
        ring(r*Math.cos(a),off+r*Math.sin(a));
      }
    }
  }else throw Error('Unknown depth geometry '+type);
  return [pts,faces];
}
function clip(poly,near){
  const out=[];
  let p=poly.at(-1);
  for(const q of poly){
    if((p[2]<near)!==(q[2]<near)){
      const t=(near-p[2])/(q[2]-p[2]);
      out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),near]);
    }
    if(q[2]>=near)out.push(q);
    p=q;
  }
  return out;
}
function raster(buf,a,b,c){
  const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),
    x1=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0]))),
    y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),
    y1=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])));
  if(x1<x0||y1<y0)return;
  const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-a[0],v=c[1]-a[1],d=x*v-u*y;
  if(Math.abs(d)<1e-15)return;
  const p=v/d,q=-u/d,r=-y/d,s=x/d,dz=b[2]-a[2],ez=c[2]-a[2];
  for(let j=y0;j<=y1;j++){
    let f=(x0-a[0])*p+(j-a[1])*q,g=(x0-a[0])*r+(j-a[1])*s;
    for(let i=x0,k=j*width+x0;i<=x1;i++,k++,f+=p,g+=r){
      if(f>=-1e-10&&g>=-1e-10&&f+g<=1+1e-10){
        const depth=1/(a[2]+dz*f+ez*g);
        if(depth<buf[k])buf[k]=depth;
      }
    }
  }
}
export function wrist(m,spec,sx=.5,sy=.5){
  const {near,far,camera:{body,p,R,fovy}}=spec;
  const f=height/(2*Math.tan(fovy*Math.PI/360)),fx=width/(2*f),fy=height/(2*f);
  const shapes=Array.from({length:m.ngeom},(_,i)=>tris(m,i));
  const project=([x,y,z])=>[width/2-sx+f*x/z,height/2-sy-f*y/z,1/z];
  return (live,draw,buf)=>{
    buf.fill(far);
    const origin=point(live.xmat,live.xpos,body,p);
    const axes=[0,1,2].map(k=>localPoint(live.xmat,9*body,[R[k],R[k+3],R[k+6]]));
    const rot=[axes[0][0],axes[1][0],axes[2][0],axes[0][1],axes[1][1],axes[2][1],axes[0][2],axes[1][2],axes[2][2]];
    for(let i=0;i<shapes.length;i++){
      const [pts,faces]=shapes[i];
      let outside=63;
      const view=pts.map(pt=>{
        const xyz=point(draw.geom_xmat,draw.geom_xpos,i,pt);
        for(let k=0;k<3;k++)xyz[k]-=origin[k];
        const x=col(rot,0,xyz),y=col(rot,1,xyz),z=-col(rot,2,xyz);
        outside&=(z<near?1:0)|(z>far?2:0)|(x<-z*fx?4:0)|(x>z*fx?8:0)|(y<-z*fy?16:0)|(y>z*fy?32:0);
        return [x,y,z];
      });
      if(outside)continue;
      for(let k=0;k<faces.length;k+=3){
        const a=view[faces[k]],b=view[faces[k+1]],c=view[faces[k+2]];
        if(a[2]<near||b[2]<near||c[2]<near){
          const ps=clip([a,b,c],near).map(project);
          for(let j=2;j<ps.length;j++)raster(buf,ps[0],ps[j-1],ps[j]);
        }else raster(buf,project(a),project(b),project(c));
      }
    }
    return origin;
  };
}
