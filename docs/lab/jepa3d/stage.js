// Only the spectator uses THREE. The controller's three independent views
// come from the measured MuJoCo camera transforms in sensor.c.
export function surfaces(m){
  const tiles={uv:[...m.mesh_texcoord]};
  for(let i=0;i<4;i++){
    const j=m.ngeom-7+2*i;
    const tex=m.mat_texid[10*m.geom_matid[j]+1];
    const start=Number(m.tex_adr[tex]);
    tiles[j]=m.tex_data.slice(start,start+128*128*3);
  }
  return tiles;
}

export function paintColor(T,obj,shape,tiles){
  const m=obj.material;
  if(tiles[shape.i]){
    const pixels=tiles[shape.i],rgba=new Uint8Array(4*128*128);
    for(let i=0,j=0;i<pixels.length;){
      rgba[j++]=pixels[i++];rgba[j++]=pixels[i++];rgba[j++]=pixels[i++];rgba[j++]=255;
    }
    const tex=new T.DataTexture(rgba,128,128,T.RGBAFormat);
    tex.colorSpace=T.SRGBColorSpace;
    tex.generateMipmaps=true;
    tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.anisotropy=4;tex.needsUpdate=true;
    obj.geometry.setAttribute('uv',new T.Float32BufferAttribute(tiles.uv,2));
    m.map=tex;m.roughness=.79;m.metalness=0;
    obj.castShadow=false;
  }else if(shape.name.startsWith('perturb_')){
    m.transparent=true;m.opacity=shape.color[3];m.depthWrite=false;
    m.emissive.setHex(0x532101);obj.castShadow=false;
  }else if(/_hub|_rail_|_shank|_ring|_stem/.test(shape.name)){
    m.roughness=.35;m.metalness=.28;
  }
}
