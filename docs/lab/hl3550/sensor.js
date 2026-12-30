// Camera, geometry, material and light inputs come from the compiled MJCF.
// A policy observes one 128 × 128 × 3 byte array from this camera.
export function rgba(m,i){
  const c=m.geom_rgba.subarray(i*4,i*4+4),j=m.geom_matid[i]*4;
  return j>=0&&c[0]===.5&&c[1]===.5&&c[2]===.5&&c[3]===1?m.mat_rgba.subarray(j,j+4):c;
}
export async function sensor(bytes){
  const {instance:{exports:w}}=await WebAssembly.instantiate(bytes,{});
  w._initialize();
  const f32=(id,n)=>new Float32Array(w.memory.buffer,w.buff(id),n);
  const colors=new Uint8Array(w.memory.buffer,w.buff(2),3*128*128);
  let transforms;
  function bind(m){
    if(m.ncam!==4||m.ngeom>100||m.nlight!==3||m.geom_type[0]!==0||m.cam_fovy[0]!==28)
      throw Error('Unexpected camera or scene');
    const shape=f32(0,m.ngeom*12);
    for(let i=0;i<m.ngeom;i++){
      const k=m.geom_matid[i];
      shape.set([m.geom_type[i],...m.geom_size.subarray(3*i,3*i+3),...rgba(m,i),
        k<0?.5:m.mat_specular[k],k<0?.5:m.mat_shininess[k],m.geom_rbound[i],0],12*i);
    }
    const material=m.geom_matid[0],tex=m.mat_texid[material*10+1];
    if(tex<0||m.tex_width[tex]!==512||m.tex_height[tex]!==512||m.tex_nchannel[tex]!==3)
      throw Error('Unexpected table texture');
    const source=Number(m.tex_adr[tex]),length=3*512*512;
    new Uint8Array(w.memory.buffer,w.buff(4),length).set(m.tex_data.subarray(source,source+length));
    const lights=f32(3,72);
    for(let i=0;i<3;i++){
      const xyz=k=>m[k].subarray(3*i,3*i+3);
      lights.set([...xyz('light_pos'),...xyz('light_dir'),...xyz('light_diffuse'),...xyz('light_specular'),
        ...xyz('light_attenuation'),Math.cos(m.light_cutoff[i]*Math.PI/180),m.light_exponent[i]],17*i);
    }
    // The three lamps and headlight are fixed across scenes. Named camera 0
    // is ego_rgb, with optical axis facing straight down.
    lights.set([.26,.28,.31,.12,.12,.14,m.cam_fovy[0],.01*m.stat.extent,8*m.stat.extent],51);
    lights.set([...m.cam_pos.subarray(0,3),m.mat_texrepeat[material*2]],63);
    const faces=w.init(m.ngeom);
    if(faces<0)throw Error('Unsupported geometry '+faces);
    transforms=f32(1,12*(m.ngeom+m.ncam));
  }
  function render(d){
    let i=0;
    for(const field of ['geom_xpos','geom_xmat','cam_xpos','cam_xmat']){
      transforms.set(d[field],i);i+=d[field].length;
    }
    if(i!==transforms.length)throw Error('Pose buffer mismatch');
    w.render();return colors;
  }
  return {bind,render,colors};
}
