// JavaScript adaptation of the classic MuJoCo 3.11.0 mesh-normal rule.
// Copyright 2021 DeepMind Technologies Limited. Apache License 2.0.
// https://github.com/google-deepmind/mujoco/blob/b85fdca54f0e0038b804af146a0b4e94199e00d0/src/render/classic/render_context.c#L233-L319
// https://github.com/google-deepmind/mujoco/blob/b85fdca54f0e0038b804af146a0b4e94199e00d0/src/render/classic/render_util.c#L26-L32
// License text at ../vendor/mj311full/LICENSE.txt. This adaptation preserves
// the fallback normal per corner and lets a consumer choose its buffer layout.

const f=Math.fround;

// Arguments are offsets into the packed xyz array, not vertex numbers.
// See mjr_makeNormal and mjr_normalizeVec in render_util.c.
export function faceNormal(vertices,p,q,r,out=new Float32Array(3)){
  const a=f(vertices[q]-vertices[p]),b=f(vertices[q+1]-vertices[p+1]),c=f(vertices[q+2]-vertices[p+2]);
  const d=f(vertices[r]-vertices[p]),e=f(vertices[r+1]-vertices[p+1]),g=f(vertices[r+2]-vertices[p+2]);
  const x=f(f(b*g)-f(c*e)),y=f(f(c*d)-f(a*g)),z=f(f(a*e)-f(b*d));
  const norm=f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
  if(norm<f(1e-10)){out[0]=0;out[1]=0;out[2]=1}
  else{
    const s=f(1/norm);
    out[0]=f(x*s);out[1]=f(y*s);out[2]=f(z*s);
  }
  return out;
}

// Textured means the mesh has texture coordinates (mesh_texcoordadr >= 0).
// The material texture ID and current lighting have no role in this rule.
export function useFace(normal,offset,face,hasUV){
  return !hasUV&&f(f(f(normal[offset]*face[0])+f(normal[offset+1]*face[1]))+f(normal[offset+2]*face[2]))<.8;
}

// Model is a MuJoCo model or a dump with the same ten packed fields.
// emitVertex(x,y,z,nx,ny,nz) returns an index for the destination geometry.
// emitIndex(corner, index) receives a zero-based corner in triangle order.
// "vertex" disables only the normal fallback for the controlled comparison.
export function uploadMesh(model,id,emitVertex,emitIndex,mode='classic'){
  if(mode!=='classic'&&mode!=='vertex')throw Error('Unknown mesh normal mode');
  const start=3*model.mesh_faceadr[id],count=3*model.mesh_facenum[id];
  const v=3*model.mesh_vertadr[id],n=3*model.mesh_normaladr[id],stride=model.mesh_normalnum[id];
  const X=model.mesh_vert,N=model.mesh_normal,vi=model.mesh_face,ni=model.mesh_facenormal;
  const hasUV=model.mesh_texcoordadr[id]>=0,correct=!hasUV&&mode==='classic';
  const map=new Map(),face=new Float32Array(3);
  let changed=0;
  for(let i=start;i<start+count;i+=3){
    if(correct)faceNormal(X,v+3*vi[i],v+3*vi[i+1],v+3*vi[i+2],face);
    for(let j=i;j<i+3;j++){
      const a=vi[j],b=ni[j],p=v+3*a,q=n+3*b;
      const flat=correct&&useFace(N,q,face,hasUV);
      let index;
      if(flat){
        // A corner using its triangle's normal cannot share the usual
        // vertex/normal key across the crease.
        index=emitVertex(X[p],X[p+1],X[p+2],face[0],face[1],face[2]);
        changed++;
      }else{
        const key=a*stride+b;
        index=map.get(key);
        if(index===undefined){
          index=emitVertex(X[p],X[p+1],X[p+2],N[q],N[q+1],N[q+2]);
          map.set(key,index);
        }
      }
      emitIndex(j-start,index);
    }
  }
  return {triangles:count/3,changed,vertices:map.size+changed};
}
