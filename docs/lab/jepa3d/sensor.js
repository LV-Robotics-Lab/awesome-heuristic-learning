// Live pinhole cameras. Only their three RGB outputs enter VisionOnlyObs.
const pixels=3*(320*240+2*64*64);
const cols=[0,3*320*240,3*(320*240+4096),pixels];
const views=['overhead','wrist_l','wrist_r'];
export async function sensor(bytes){
  const {instance:{exports:w}}=await WebAssembly.instantiate(bytes,{});
  w._initialize();
  const floats=(index,n)=>new Float32Array(w.memory.buffer,w.buff(index),n);
  const colors=new Uint8Array(w.memory.buffer,w.buff(2),pixels);
  let transforms;
  function bind(m){
    if(m.ncam!==4||m.ngeom!==92||m.nmesh!==1||m.ntex!==5||m.nlight!==3)throw Error('Unexpected MJCF');
    const n=m.ngeom,shape=floats(0,12*n);
    for(let i=0;i<n;i++){
      const material=m.geom_matid[i],type=m.geom_type[i],j=material*4;
      const color=material<0?m.geom_rgba.subarray(i*4,i*4+4):m.mat_rgba.subarray(j,j+4);
      const tex=type===7?m.mat_texid[material*10+1]-1:-1;
      if(type===7&&(tex<0||tex>3))throw Error('Unexpected texture');
      shape.set([type,...m.geom_size.subarray(i*3,i*3+3),...color,
        material<0?.5:m.mat_specular[material],material<0?.5:m.mat_shininess[material],tex,0],12*i);
    }
    const mesh=floats(4,20);
    mesh.set(m.mesh_vert);mesh.set(m.mesh_texcoord,12);
    for(let i=1;i<=4;i++){
      const offset=Number(m.tex_adr[i]),size=128*128*3;
      if(m.tex_width[i]!==128||m.tex_height[i]!==128||m.tex_nchannel[i]!==3)throw Error('Texture dimensions');
      new Uint8Array(w.memory.buffer,w.buff(4+i),size).set(m.tex_data.subarray(offset,offset+size));
    }
    const lights=floats(3,48);
    for(let i=0;i<3;i++){
      const a=3*i,b=3*i+3;
      lights.set([...m.light_dir.subarray(a,b)].map(x=>-x),9*i);
      lights.set(m.light_diffuse.subarray(a,b),9*i+3);
      lights.set(m.light_specular.subarray(a,b),9*i+6);
    }
    // MJCF headlight and clipping distances. The viewing direction follows each camera.
    lights.set([0,0,1,.14,.14,.15,.05,.05,.05,.16,.16,.18,...m.cam_fovy,.01*m.stat.extent,10*m.stat.extent],27);
    const faces=w.init(n);
    if(faces<0)throw Error('Unsupported geometry '+faces);
    transforms=floats(1,12*n+48);
  }
  function render(d){
    let j=0;
    for(const key of ['geom_xpos','geom_xmat','cam_xpos','cam_xmat']){
      const a=d[key];transforms.set(a,j);j+=a.length;
    }
    if(j!==transforms.length)throw Error('Camera poses');
    w.render();
  }
  function view(name){
    const i=views.indexOf(name);
    if(i<0)throw Error('Unknown camera '+name);
    return colors.subarray(cols[i],cols[i+1]);
  }
  return {bind,render,view,colors};
}
