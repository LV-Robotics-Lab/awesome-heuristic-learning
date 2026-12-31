// Shared with the camera only at the level of the original XML and meshes.
// The audience sees all visible sites, with true current geom/site transforms.
export function visual(world,cam){
  const {model:m,data:d,mj}=world;
  const s=cam.scene;
  cam.cam.fixedcamid=0;
  mj.mjv_updateScene(m,d,cam.opt,cam.hand,cam.cam,mj.mjtCatBit.mjCAT_ALL.value,s);
  const list=s.geoms,shapes=[],meshes={};
  for(let k=0;k<s.ngeom;k++){
    const g=list.get(k);
    try{
      if(g.type===0)continue;
      const site=g.objtype===mj.mjtObj.mjOBJ_SITE.value;
      const mesh=g.type===7?m.geom_dataid[g.objid]:-1;
      if(mesh>=0&&!meshes[mesh]){
        const start=m.mesh_vertadr[mesh]*3,f=m.mesh_faceadr[mesh]*3;
        meshes[mesh]={v:m.mesh_vert.slice(start,start+3*m.mesh_vertnum[mesh]),f:Uint32Array.from(m.mesh_face.subarray(f,f+3*m.mesh_facenum[mesh]))};
      }
      shapes.push({i:g.objid,type:g.type,site,mesh,color:Array.from(g.rgba),wood:g.texid===1,size:Array.from(g.size)});
    }finally{g.delete()}
  }
  list.delete();
  const board=m.tex_data.slice(Number(m.tex_adr[1]),Number(m.tex_adr[1])+512*512*3);
  return {shapes,meshes,board};
}
export function poses(world){
  const d=world.data;
  return {x:Float32Array.from(d.geom_xpos),r:Float32Array.from(d.geom_xmat),
    site:Float32Array.from(d.site_xpos),orientation:Float32Array.from(d.site_xmat)};
}
