// A second WebGL context in the simulation worker draws the robot cameras.
// The scene, mesh coordinates, light vectors, exposure inputs and camera
// transforms all come from the active MuJoCo model and simulation data.
// This approximates MuJoCo's smooth fixed-function GL renderer in WebGL 2.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 normal;
uniform vec3 origin, scale, eye, tint;
uniform mat3 object, camera;
uniform vec4 lens;
uniform vec3 ambient, headDiffuse, headSpec;
uniform vec3 light[2], direction[2], diffuse[2], spec[2];
uniform vec2 cutoff, exponent;
out vec3 color;
vec3 shade(vec3 n, vec3 v, vec3 dir, vec3 direct, vec3 shine){
  float cosA=dot(n,dir);
  if(cosA<=0.)return vec3(0.);
  float halfA=max(0.,dot(n,normalize(v+dir)));
  // All four models use the default .5 specular and .5 shininess.
  return tint*direct*cosA + .5*shine*pow(halfA,64.);
}
void main(){
  // Camera and geometry matrices are row-major in the mjData views.
  vec3 world=origin+(p*scale)*object;
  vec3 local=camera*(world-eye);
  gl_Position=vec4(local.xy*lens.xy,-local.z*lens.z-lens.w,-local.z);
  vec3 n=normalize((normal/scale)*object),view=normalize(eye-world);
  vec3 result=tint*ambient + shade(n,view,vec3(0.,0.,1.)*camera,headDiffuse,headSpec);
  for(int i=0;i<2;i++){
    vec3 delta=normalize(light[i]-world);
    float cone=-dot(delta,direction[i]);
    if(cone>=cutoff[i])result+=pow(cone,exponent[i])*shade(n,view,delta,diffuse[i],spec[i]);
  }
  color=clamp(result,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 color;
out vec4 rgba;
void main(){rgba=vec4(color,1.);}`;

// Interpolate lighting across each small surface patch. In particular, one
// large face for the whole worktop gives substantially different colors.
function grid(buf,w,h,surface){
  for(let row=0;row<h;row++)for(let col=0;col<w;col++){
    const a=surface(col/w,row/h),b=surface((col+1)/w,row/h);
    const c=surface((col+1)/w,(row+1)/h),d=surface(col/w,(row+1)/h);
    buf.push(...a,...b,...c,...a,...c,...d);
  }
}
function box(n){
  const buf=[];
  for(let axis=0;axis<3;axis++)for(const side of [1,-1]){
    grid(buf,n,n,(x,y)=>{
      const p=[0,0,0,0,0,0];p[axis]=p[axis+3]=side;
      p[(axis+1)%3]=2*x-1;p[(axis+2)%3]=side*(2*y-1);
      return p;
    });
  }
  return new Float32Array(buf);
}
function cylinder(slices,stacks){
  const buf=[];
  grid(buf,slices,stacks,(a,h)=>{
    const x=Math.cos(2*Math.PI*a),y=Math.sin(2*Math.PI*a);
    return [x,y,2*h-1,x,y,0];
  });
  for(const z of [1,-1])grid(buf,slices,stacks/2,(a,r)=>{
    const theta=-z*2*Math.PI*a;
    return [r*Math.cos(theta),r*Math.sin(theta),z,0,0,z];
  });
  return new Float32Array(buf);
}
function sphere(slices,rings){
  const buf=[];
  grid(buf,slices,rings,(a,h)=>{
    const az=a*2*Math.PI,polar=(h-.5)*Math.PI;
    const p=[Math.cos(az)*Math.cos(polar),Math.sin(az)*Math.cos(polar),Math.sin(polar)];
    return [...p,...p];
  });
  return new Float32Array(buf);
}
function mesh(m,key){
  const n=3*m.mesh_facenum[key],f=3*m.mesh_faceadr[key];
  const buf=new Float32Array(6*n);
  const verts=m.mesh_vert,normals=m.mesh_normal,idx=m.mesh_face,ni=m.mesh_facenormal;
  const v=m.mesh_vertadr[key],b=m.mesh_normaladr[key];
  for(let i=0;i<n;i++){
    const xyz=3*(v+idx[f+i]),p=3*(b+ni[f+i]);
    buf.set(verts.subarray(xyz,xyz+3),6*i);
    buf.set(normals.subarray(p,p+3),6*i+3);
  }
  return buf;
}

export function sensor(m,d,H){
  const W=H*4/3;
  const gl=new OffscreenCanvas(W,H).getContext('webgl2',{alpha:false,antialias:false,stencil:false});
  if(!gl)throw Error('WebGL 2 is required for the RGB camera');
  const pg=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(pg,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(pg);
  if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const u=Object.fromEntries(['origin','scale','eye','object','camera','lens','tint',
    'ambient','headDiffuse','headSpec','light','direction','diffuse','spec','cutoff','exponent']
    .map(k=>[k,gl.getUniformLocation(pg,k)]));
  const near=m.vis.map.znear*m.stat.extent,far=m.vis.map.zfar*m.stat.extent;
  const {numslices,numquads,numstacks,offsamples}=m.vis.quality;
  const samples=Math.min(offsamples,gl.getParameter(gl.MAX_SAMPLES));
  if(m.nlight!==2)throw Error('Unexpected 11M-ACT light rig');
  gl.uniform3fv(u.ambient,m.vis.headlight.ambient);
  gl.uniform3fv(u.headDiffuse,m.vis.headlight.diffuse);
  gl.uniform3fv(u.headSpec,m.vis.headlight.specular);
  gl.uniform3fv(u.light,Float32Array.from(m.light_pos));
  gl.uniform3fv(u.direction,Float32Array.from(m.light_dir));
  gl.uniform3fv(u.diffuse,m.light_diffuse);
  gl.uniform3fv(u.spec,m.light_specular);
  gl.uniform2fv(u.cutoff,Float32Array.from(m.light_cutoff,x=>Math.cos(Math.PI*x/180)));
  gl.uniform2fv(u.exponent,m.light_exponent);
  function target(draw){
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function attach(slot,type){
      const buffer=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
      if(draw&&samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,type,W,H);
      else gl.renderbufferStorage(gl.RENDERBUFFER,type,W,H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
    }
    attach(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(draw)attach(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('RGB camera framebuffer');
    return fb;
  }
  const multisample=target(true),single=target(false);
  gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);
  function geometry(buf){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,buf,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
      gl.enableVertexAttribArray(i);
    }
    return {vao,count:buf.length/6};
  }
  const builtins={4:geometry(sphere(numslices,numstacks)),5:geometry(cylinder(numslices,numstacks)),6:geometry(box(numquads))};
  const meshes={},shapes=[];
  for(let i=0;i<m.ngeom;i++){
    const type=m.geom_type[i],key=m.geom_dataid[i];
    const tint=m.geom_rgba.slice(i*4,i*4+4);
    if(!tint[3]||m.geom_group[i]===3)continue;
    if(tint[3]!==1||m.geom_matid[i]!==-1)throw Error('Unexpected surface in 11M-ACT');
    const geo=type===7?(meshes[key]??=geometry(mesh(m,key))):builtins[type];
    if(!geo)throw Error('Unsupported camera geometry '+type);
    const s=m.geom_size.subarray(3*i,3*i+3);
    const scale=type===7?[1,1,1]:type===5?[s[0],s[0],s[1]]:Array.from(s);
    shapes.push({i,tint,scale,geo});
  }
  const pixels=new Uint8Array(W*H*4),rgb=new Uint8Array(W*H*3);
  const rot=new Float32Array(9);
  function frame(id){
    if(gl.isContextLost())throw Error('RGB camera unavailable');
    const eye=d.cam_xpos.subarray(3*id,3*id+3),c=d.cam_xmat.subarray(9*id,9*id+9);
    const pos=d.geom_xpos,axes=d.geom_xmat;
    const zoom=1/Math.tan(m.cam_fovy[id]*Math.PI/360);
    gl.uniform4f(u.lens,H/W*zoom,zoom,(far+near)/(far-near),2*near*far/(far-near));
    gl.bindFramebuffer(gl.FRAMEBUFFER,multisample);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(u.eye,...eye);
    rot.set(c);gl.uniformMatrix3fv(u.camera,false,rot);
    for(const {i,tint,scale,geo} of shapes){
      const j=3*i;
      gl.uniform3f(u.origin,pos[j],pos[j+1],pos[j+2]);gl.uniform3fv(u.scale,scale);
      gl.uniform3f(u.tint,tint[0],tint[1],tint[2]);
      rot.set(axes.subarray(9*i,9*i+9));gl.uniformMatrix3fv(u.object,false,rot);
      gl.bindVertexArray(geo.vao);gl.drawArrays(gl.TRIANGLES,0,geo.count);
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,single);
    gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,single);
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error('RGB camera readback');
    for(let y=0;y<H;y++){
      let b=3*y*W;
      for(let i=4*(H-y-1)*W,end=i+4*W;i<end;i+=4){
        rgb[b++]=pixels[i];rgb[b++]=pixels[i+1];rgb[b++]=pixels[i+2];
      }
    }
    return rgb;
  }
  return {frame,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
