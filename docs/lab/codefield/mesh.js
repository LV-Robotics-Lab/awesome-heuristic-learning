// Surface Nets from henry123-boy's renderer.py. Two x slices at a time
// suffice for all 12 edge intersections of a cell. No mesh is shipped.
import {logistic,workspace,values} from './field.js';

// Allocation hints from the reference topology. Output sizes are determined
// by counted intersections; changing the hints leaves the result unchanged.
const reserve={0:[21190,42380],5:[352560,705660],6:[375680,751696],7:[382985,767224],
  8:[391923,785216],9:[399377,799820],10:[450105,902148],20:[1186290,2376348],30:[1935963,3876572]};
function grow(a){
  const b=new a.constructor(Math.ceil(1.25*a.length)+64);
  b.set(a);return b;
}
export function grid(m){
  const [nx,ny,nz]=m.N.map(v=>v+1),Z=nz+2,R=m.rank;
  if(m.tiny){
    const axis=[nx,ny,nz].map((n,i)=>Float64Array.from({length:n*R},
      (_,j)=>logistic(m,i,Math.floor(j/R),j%R)));
    return (x,out)=>{
      out.fill(-1);
      if(x>=nx)return;
      for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
        let d=0;
        for(let t=0;t<R;t++)d+=1/(axis[0][x*R+t]*axis[1][y*R+t]*axis[2][z*R+t]);
        out[(y+1)*Z+z+1]=d-.51;
      }
    };
  }
  const xs=m.curves[0].samples,ys=m.curves[1].samples;
  const zs=new Float64Array(nz*R),weighted=new Float64Array(nx*R);
  for(let z=0;z<nz;z++)for(let t=0;t<R;t++)zs[t*nz+z]=m.curves[2].samples[z*R+t];
  for(let j=0;j<weighted.length;j++)weighted[j]=xs[j]*m.H[(j%R)*7];
  const row=new Float64Array(nz);
  return (x,out)=>{
    out.fill(-1);
    if(x>=nx)return;
    for(let y=0;y<ny;y++){
      row.fill(0);
      for(let t=0;t<R;t++){
        const wx=weighted[x*R+t],vy=ys[y*R+t];
        if(wx===0||vy===0)continue;
        let k=t*nz;
        if(m.fp32){
          for(let z=0;z<nz;z++,k++)row[z]+=wx*Math.fround(vy*zs[k]);
        }else{
          for(let z=0;z<nz;z++,k++)row[z]+=wx*(vy*zs[k]);
        }
      }
      const start=(y+1)*Z+1;
      for(let z=0;z<nz;z++)out[start+z]=row[z]/8208-.48;
    }
  };
}

// Edges in exactly the accumulation order of the three L.T loops.
const starts=[0,2,3,1,0,1,5,4,0,4,6,2];
const ends=[4,6,7,5,2,3,7,6,1,5,7,3];
const offsets=starts.map(k=>[k>>2,(k>>1)&1,k&1]);
function vertex(c,v,x,y,z){
  let a=0,b=0,d=0,n=0;
  for(let i=0;i<12;i++){
    const s=c[starts[i]],t=c[ends[i]];
    if((s>0)===(t>0))continue;
    const w=s/(s-t),p=offsets[i];
    a=Math.fround(a+(x+p[0]+(i<4?w:0)));
    b=Math.fround(b+(y+p[1]+(i>=4&&i<8?w:0)));
    d=Math.fround(d+(z+p[2]+(i>=8?w:0)));
    n++;
  }
  v[0]=Math.fround(Math.fround(a/n)-1);
  v[1]=Math.fround(Math.fround(b/n)-1);
  v[2]=Math.fround(Math.fround(d/n)-1);
}

export function mesh(m,progress=()=>{},audit=null){
  const Plane=grid(m),a=workspace(m),[X,Y,Z]=m.N.map(n=>n+3);
  const [nv,nf]=reserve[m.k];
  let positions=new Float32Array(nv*3),colour=new Float32Array(nv*(m.tiny?3:11));
  let faces=new Uint32Array(nf*3);
  let lo=new Float64Array(Y*Z).fill(-1),hi=new Float64Array(Y*Z);
  let old=new Uint32Array(Y*Z),now=new Uint32Array(Y*Z);
  const corners=new Float64Array(8);
  let vi=0,fi=0,ci=0;
  function face(axis,u,v,w,r){
    if(audit)audit[fi/6]=axis;
    if(fi+6>faces.length)faces=grow(faces);
    faces[fi++]=u;faces[fi++]=v;faces[fi++]=w;faces[fi++]=u;faces[fi++]=w;faces[fi++]=r;
  }
  for(let x=0;x<X-1;x++){
    Plane(x,hi);
    for(let y=0;y<Y-1;y++)for(let z=0,p=y*Z;z<Z-1;z++,p++){
      const s=lo[p]>0;
      if(s===(lo[p+1]>0)&&s===(lo[p+Z]>0)&&s===(lo[p+Z+1]>0)&&
         s===(hi[p]>0)&&s===(hi[p+1]>0)&&s===(hi[p+Z]>0)&&s===(hi[p+Z+1]>0))continue;
      corners[0]=lo[p];corners[1]=lo[p+1];corners[2]=lo[p+Z];corners[3]=lo[p+Z+1];
      corners[4]=hi[p];corners[5]=hi[p+1];corners[6]=hi[p+Z];corners[7]=hi[p+Z+1];
      vertex(corners,a.v,x,y,z);
      values(a);
      if(vi*3+3>positions.length)positions=grow(positions);
      if(ci+(m.tiny?3:11)>colour.length)colour=grow(colour);
      positions[3*vi]=a.point[0];positions[3*vi+1]=a.point[1];positions[3*vi+2]=a.point[2];
      for(let j=0;j<(m.tiny?3:11);j++)colour[ci++]=a.cd[j];
      now[p]=vi;
      // F is emitted in spatial order to allow efficient per-slice queries.
      // Each triangle and its winding match renderer.net.
      if(s!==(hi[p]>0))face(0,vi,now[p-Z],now[p-Z-1],now[p-1]);
      if(s!==(lo[p+Z]>0))face(1,vi,now[p-1],old[p-1],old[p]);
      if(s!==(lo[p+1]>0))face(2,vi,old[p],old[p-Z],now[p-Z]);
      vi++;
    }
    [lo,hi]=[hi,lo];[old,now]=[now,old];
    if(x%3===0||x===X-2)progress((x+1)/(X-1),vi,fi/3);
  }
  return {positions:positions.subarray(0,3*vi),colour:colour.subarray(0,ci),faces:faces.subarray(0,fi)};
}
