// MuJoCo 3.6 mjvScene arrays. Each corner keeps its own normal and texture index.
// The Metal and PiPER shapes are the original imported triangle buffers.
function mesh(read,id){
  const count=3*read('mesh_facenum')[id],first=3*read('mesh_faceadr')[id];
  const base=read('mesh_vertadr')[id],normal=read('mesh_normaladr')[id],tex=read('mesh_texcoordadr')[id];
  const iv=read('mesh_face'),inorm=read('mesh_facenormal'),it=read('mesh_facetexcoord');
  const p=read('mesh_vert'),n=read('mesh_normal'),uv=read('mesh_texcoord');
  const out=new Float32Array(count*8);
  for(let i=0;i<count;i+=3){
    const face=first+i;
    const a=3*(base+iv[face]),b=3*(base+iv[face+1]),c=3*(base+iv[face+2]);
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const rx=uy*vz-uz*vy,ry=uz*vx-ux*vz,rz=ux*vy-uy*vx;
    const size=Math.sqrt(rx*rx+ry*ry+rz*rz)||1;
    const x=rx/size,y=ry/size,z=rz/size;
    for(let j=0;j<3;j++){
      const f=face+j,h=3*(base+iv[f]),s=3*(normal+inorm[f]),t=2*(tex+it[f]),k=(i+j)*8;
      out[k]=p[h];out[k+1]=p[h+1];out[k+2]=p[h+2];
      // render_context.c uses the face normal at untextured hard edges.
      if(tex<0&&n[s]*x+n[s+1]*y+n[s+2]*z<.8){
        out[k+3]=x;out[k+4]=y;out[k+5]=z;
      }else{out[k+3]=n[s];out[k+4]=n[s+1];out[k+5]=n[s+2]}
      if(tex>=0){out[k+6]=uv[t];out[k+7]=uv[t+1]}
    }
  }
  return out;
}
function basic(type,stacks,slices,quads,ratio){
  const f=[];
  function triangle(a,b,c){f.push(...a,...b,...c)}
  function quad(a,b,c,d){triangle(a,b,c);triangle(a,c,d)}
  function grid(h,w,at,reverse=false){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=at(i/w,j/h),b=at((i+1)/w,j/h),c=at((i+1)/w,(j+1)/h),d=at(i/w,(j+1)/h);
      if(reverse)quad(d,c,b,a);else quad(a,b,c,d);
    }
  }
  if(type===6){
    for(const sign of [1,-1]){
      grid(quads,quads,(u,v)=>[2*u-1,2*v-1,sign,0,0,sign,0,0],sign<0);
      grid(quads,quads,(u,v)=>[sign,2*u-1,2*v-1,sign,0,0,0,0],sign<0);
      grid(quads,quads,(u,v)=>[2*u-1,-sign,2*v-1,0,-sign,0,0,0],sign<0);
    }
  }else if(type===5||type===3){
    grid(stacks,slices,(u,v)=>{
      const x=Math.cos(2*Math.PI*u),y=Math.sin(2*Math.PI*u);
      return [x,y,2*v-1,x,y,0,0,0];
    });
    for(const sign of [-1,1]){
      if(type===5)grid(stacks,slices,(u,v)=>[v*Math.cos(2*Math.PI*u),v*Math.sin(2*Math.PI*u),sign,0,0,sign,0,0],sign>0);
      else grid(stacks/2,slices,(u,v)=>{
        const a=sign*Math.PI*v/2,x=Math.cos(a)*Math.cos(2*Math.PI*u),y=Math.cos(a)*Math.sin(2*Math.PI*u),z=Math.sin(a);
        return [x,y,sign+ratio*z,x,y,z,0,0];
      },sign<0);
    }
  }else if(type===2||type===4)grid(stacks,slices,(u,v)=>{
    const a=Math.PI*(v-.5),x=Math.cos(a)*Math.cos(2*Math.PI*u),y=Math.cos(a)*Math.sin(2*Math.PI*u),z=Math.sin(a);
    return [x,y,z,x,y,z,0,0];
  });
  else throw Error('Unexpected geometry '+type);
  return new Float32Array(f);
}

export function surfaces(solver,scene){
  const read=solver.view;
  const strings=read('names'),offsets=read('name_geomadr'),decode=new TextDecoder();
  const geomName=id=>offsets[id]>=0?decode.decode(strings.subarray(offsets[id],strings.indexOf(0,offsets[id]))):'';
  const materials=read('mat_texid'),uniform=read('mat_texuniform'),repeat=read('mat_texrepeat');
  const meshData={},items=[],textures=[];
  const adr=read('tex_adr'),width=read('tex_width'),height=read('tex_height'),pixels=read('tex_data');
  for(let i=0;i<adr.length;i++){
    const start=Number(adr[i]),w=width[i],h=height[i];
    if(read('tex_type')[i]!==0||read('tex_nchannel')[i]!==3)throw Error('Expected 2D RGB texture '+i);
    textures.push({w,h,data:pixels.slice(start,start+w*h*3)});
  }
  for(let i=0;i<scene[0];i++){
    const p=scene.subarray(128+32*i,160+32*i);
    const type=p[0],id=p[1],mat=p[3],uv=p[4],size=Array.from(p.slice(8,11));
    const ratio=type===3?size[0]/size[2]:0;
    const key=type+'_'+(type===7?id:ratio);
    if(type===7&&id%2)throw Error('Unexpected convex hull');
    meshData[key]??=type===7?mesh(read,id/2):basic(type,scene[11],scene[10],scene[9],ratio);
    const scale=type===7?[1,1,1]:size;
    const normalScale=(type===3||type===7)?[1,1,1]:size.map(x=>1/x);
    const tex=mat<0?-1:materials[mat*10+1];
    const tiling=[0,1].map(j=>{
      if(tex<0||uv)return 0;
      const s=size[j]||1;
      return (j?-.5:.5)*repeat[mat*2+j]*(uniform[mat]?s:1)/(id>=0?s:1);
    });
    items.push({id:i,key,body:p[6],name:p[6]>=0?geomName(p[2]):'',object:p[2],size,scale,normalScale,tex,tiling,
      bound:p[5],color:Array.from(p.slice(23,27)),emit:p[27],spec:p[28],shine:p[29]*128});
  }
  return {meshData,items,textures};
}
export function transforms(scene){
  const a=new Float32Array(12*scene[0]);
  for(let i=0;i<scene[0];i++){
    const p=139+i*32;
    a.set(scene.subarray(p,p+12),12*i);
  }
  return a;
}
