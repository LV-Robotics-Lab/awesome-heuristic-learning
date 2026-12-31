// Unitree G1 29 DoF. Mesh coordinates and face indices are lossless.
// The same triangles go to MuJoCo and the renderer.
import {info,source} from './original.js';
import {verified} from '../upstream.js';

async function packed(signal){
  const url=new URL('./model.bin?v='+info.digest.slice(0,12),import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('G1 mesh HTTP '+response.status);
  const buf=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  signal?.throwIfAborted();
  return verified(buf,info.digest);
}

// Convert triangles back to binary STL. Its reader ignores the facet normal
// and computes the mesh normals from the points in the given winding order.
function stl(buffer,offset,points,triangles){
  const data=new Uint8Array(84+50*triangles), view=new DataView(data.buffer);
  const xyz=new Uint8Array(buffer,offset,12*points);
  const indices=new Uint16Array(buffer,offset+12*points,3*triangles);
  view.setUint32(80,triangles,true);
  let k=0;
  for(let i=0;i<indices.length;i++){
    k=(k+indices[i])&65535;
    if(k>=points)throw Error('Invalid STL index');
    const dest=96+50*Math.floor(i/3)+12*(i%3);
    data.set(xyz.subarray(12*k,12*k+12),dest);
  }
  return data;
}

// Within a mesh the very same convex faces can be emitted in different
// orders by C++ standard libraries. Restore native polygon identifiers and
// their traversal order. Reuse the current normal of each *exact* face.
// All five derived arrays must match the reference compiler byte for byte.
async function contacts(m,buf,offset){
  const lengths=m.mesh_polyvertnum, starts=m.mesh_polyvertadr;
  const polys=m.mesh_polyvert, normals=m.mesh_polynormal, map=m.mesh_polymap;
  const n=lengths.length;
  const sizes=new Uint16Array(buf,offset,n);
  const ids=new Uint16Array(buf,offset+2*n,polys.length);
  const lookup=new Uint16Array(buf,offset+2*(n+polys.length));
  const saved=normals.slice();
  let cursor=0;
  const pa=m.mesh_polyadr,pn=m.mesh_polynum;
  for(let k=0;k<m.nmesh;k++){
    const face=new Map(),end=pa[k]+pn[k];
    for(let i=pa[k];i<end;i++)face.set(polys.subarray(starts[i],starts[i]+lengths[i]).join(),i);
    for(let i=pa[k];i<end;i++){
      const group=ids.subarray(cursor,cursor+sizes[i]), key=group.join();
      const other=face.get(key);
      if(other===undefined)throw Error('G1 convex hull differs');
      face.delete(key);
      starts[i]=cursor;lengths[i]=sizes[i];
      normals.set(saved.subarray(3*other,3*other+3),3*i);
      cursor+=sizes[i];
    }
    if(face.size)throw Error('G1 polygon mismatch');
  }
  if(cursor!==ids.length||lookup.length!==map.length)throw Error('G1 polygon count');
  polys.set(ids);
  map.set(lookup);
  const fields=[polys,starts,lengths,normals,map];
  const bytes=new Uint8Array(fields.reduce((s,a)=>s+a.byteLength,0));
  let at=0;
  for(const a of fields){bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),at);at+=a.byteLength}
  await verified(bytes.buffer,info.convex);
}

// The two non-colliding compass strips in build_omni_spec.
const axes='<geom name="axis_x" type="box" pos="3 0 .001" size="4 .03 .001" rgba=".20 .72 .95 .8" contype="0" conaffinity="0"/>'+
  '<geom name="axis_y" type="box" pos="0 0 .001" size=".03 3 .001" rgba=".95 .55 .22 .8" contype="0" conaffinity="0"/>';

export async function compile(mj,signal,arena=false){
  if(mj.mj_versionString()!=='4.2.0')throw Error('G1 requires MuJoCo 4.2.0');
  const bytes=await packed(signal),fs=mj.FS,root='/g1-recovery/';
  const paths=[];
  const write=(path,data)=>{fs.writeFile(root+path,data);paths.push(root+path)};
  const scene=source['scene_29dof.xml'];
  let m,offset=0;
  fs.mkdir(root.slice(0,-1));fs.mkdir(root+'meshes');
  try{
    write('scene_29dof.xml',arena?scene.replace('<global ','<global offwidth="1280" offheight="720" ').replace('</worldbody>',axes+'</worldbody>'):scene);
    write('g1_29dof.xml',source['g1_29dof.xml']);
    for(const [name,n,faces] of info.parts){
      write('meshes/'+name,stl(bytes,offset,n,faces));
      offset+=n*12+faces*6;
    }
    m=mj.MjModel.from_xml_path(root+'scene_29dof.xml');
  }finally{
    for(const path of paths)fs.unlink(path);
    fs.rmdir(root+'meshes');fs.rmdir(root.slice(0,-1));
  }
  try{
    if(m.nq!==36||m.nv!==35||m.nu!==29||m.nbody!==31||m.nmesh!==36||m.opt.timestep!==.002||
       m.ngeom!==(arena?76:74))throw Error('Unexpected Unitree model');
    await contacts(m,bytes,offset);
    return m;
  }catch(e){m.delete();throw e}
}

export function graphics(mj,model){
  const parts=Array.from({length:model.nbody},(_,i)=>mj.mj_id2name(model,mj.mjtObj.mjOBJ_BODY.value,i));
  const shapes=[],soles=[];
  for(let i=0;i<model.ngeom;i++){
    if(model.geom_type[i]===2&&parts[model.geom_bodyid[i]].endsWith('ankle_roll_link'))soles.push(i);
    if(model.geom_type[i]!==7||model.geom_group[i]!==1)continue;
    const j=model.geom_dataid[i],v=model.mesh_vertadr[j],f=model.mesh_faceadr[j];
    shapes.push({body:model.geom_bodyid[i],name:mj.mj_id2name(model,mj.mjtObj.mjOBJ_MESH.value,j),
      p:model.geom_pos.slice(i*3,i*3+3),q:model.geom_quat.slice(i*4,i*4+4),
      color:model.geom_rgba.slice(i*4,i*4+4),points:model.mesh_vert.slice(v*3,(v+model.mesh_vertnum[j])*3),
      faces:Uint32Array.from(model.mesh_face.subarray(f*3,(f+model.mesh_facenum[j])*3))});
  }
  if(shapes.length!==36||soles.length!==8||parts[1]!=='pelvis'||parts[16]!=='torso_link')throw Error('G1 render layout');
  return {parts,shapes,soles};
}
