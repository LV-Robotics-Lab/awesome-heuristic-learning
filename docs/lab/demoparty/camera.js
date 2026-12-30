// Off-axis top RGB camera. Its calibrated projection comes from MuJoCo.
// The two rendering passes share the native projection, a 2048² shadow
// map and source normals. Rasterization and filtering still vary by GPU.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform vec3 origin,scale,eye,tint;
uniform mat3 object,camera;
uniform vec4 lens;
uniform vec2 shift;
uniform bool casting;
out vec3 key,fill;
out vec4 shade;
void main(){
  // JS arrays store the body and camera matrices row-major.
  vec3 world=origin+(position*scale)*object;
  vec3 lamp=vec3(.1,-.7,2.6)-world;
  vec3 axis=normalize(vec3(.15,.20,-1.));
  vec3 up=normalize(cross(axis,vec3(-1.,0.,0.)));
  vec3 right=cross(axis,up);
  float dist=-dot(lamp,axis);
  float zoom=1./tan(radians(51.));
  shade=vec4(-zoom*dot(lamp,right),-zoom*dot(lamp,up),lens.w-dist*lens.z,dist);
  if(casting){gl_Position=shade;return;}
  vec3 q=camera*(world-eye);
  gl_Position=vec4(q.xy*lens.xy+q.z*shift,-q.z*lens.z-lens.w,-q.z);
  vec3 n=normalize((normal/scale)*object),view=normalize(eye-world);
  vec3 head=vec3(camera[0][2],camera[1][2],camera[2][2]);
  lamp=normalize(lamp);
  float cone=-dot(lamp,axis);
  float spot=cone<cos(radians(85.))?0.:cone;
  float h=max(0.,dot(n,head)),l=max(0.,dot(n,lamp));
  key=tint*(.33+.25*h);
  fill=tint*(.12+.43*l);
  if(h>0.)key+=.05*pow(max(0.,dot(n,normalize(head+view))),64.);
  if(l>0.)fill+=.04*pow(max(0.,dot(n,normalize(lamp+view))),64.);
  fill*=spot;
}`;
const fragment=`#version 300 es
precision highp float;
uniform highp sampler2DShadow depth;
uniform bool casting;
in vec3 key,fill;
in vec4 shade;
out vec4 color;
void main(){
  if(casting)return;
  vec3 uv=.5+.5*shade.xyz/shade.w;
  float light=texture(depth,uv);
  color=vec4((round(255.*key)+round(255.*fill)*light)/255.,1.);
}`;

// MuJoCo subdivides each cuboid face into numquads² patches.
// Their projected edges matter when OpenCV calibrates from the desk.
function tiledBox(n){
  const v=[],f=[],norm=[];
  for(let face=0;face<6;face++){
    const axis=Math.floor(face/2),s=face%2?-1:1;
    for(let j=0;j<=n;j++){
      for(let i=0;i<=n;i++){
        const p=[0,0,0],a=v.length/3,b=a+n+1;
        p[axis]=s;p[(axis+1)%3]=(2*i/n-1)*s;p[(axis+2)%3]=2*j/n-1;
        v.push(...p);norm.push(axis===0?s:0,axis===1?s:0,axis===2?s:0);
        if(i<n&&j<n)f.push(a,a+1,b+1,a,b+1,b);
      }
    }
  }
  return {v:new Float32Array(v),f:new Uint32Array(f),norm:new Float32Array(norm)};
}
// Match the native subdivision of side walls, disks and ellipsoids.
// Vertex lighting is interpolated in image space.
function cylinder(n,stacks){
  const v=[],norm=[],f=[];
  const ring=(z,r,face)=>{
    const start=v.length/3;
    for(let i=0;i<n;i++){
      const a=Math.fround(2*Math.PI*i/n),x=Math.cos(a),y=Math.sin(a);
      v.push(x*r,y*r,z);
      if(face)norm.push(0,0,z);
      else norm.push(x,y,0);
    }
    return start;
  };
  function connect(a,b){
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      f.push(a+i,a+j,b+j,a+i,b+j,b+i);
    }
  }
  let prev=ring(-1,1,false);
  for(let k=1;k<=stacks;k++){
    const next=ring(2*k/stacks-1,1,false);
    connect(prev,next);prev=next;
  }
  for(const sign of [-1,1]){
    prev=ring(sign,0,true);
    for(let k=1;k<=stacks/2;k++){
      const next=ring(sign,2*k/stacks,true);
      if(sign>0)connect(next,prev);
      else connect(prev,next);
      prev=next;
    }
  }
  return {v:new Float32Array(v),f:new Uint32Array(f),norm:new Float32Array(norm)};
}

function sphere(slices,rings){
  const v=[],f=[];
  for(let row=0;row<=rings;row++){
    const a=Math.PI*(row/rings-.5);
    const r=Math.cos(a),z=Math.sin(a);
    for(let x=0;x<slices;x++){
      const b=2*Math.PI*x/slices;
      v.push(r*Math.cos(b),r*Math.sin(b),z);
      if(row){
        const p=(row-1)*slices+x,q=(row-1)*slices+(x+1)%slices;
        f.push(p,q,q+slices,p,q+slices,p+slices);
      }
    }
  }
  return {v:new Float32Array(v),f:new Uint32Array(f)};
}

function intrinsics({mj,model,data}){
  const id=mj.mj_name2id(model,mj.mjtObj.mjOBJ_CAMERA.value,'top');
  if(id<0)throw Error('Missing top camera');
  const scene=new mj.MjvScene(model,1000),camera=new mj.MjvCamera();
  camera.type=mj.mjtCamera.mjCAMERA_FIXED.value;camera.fixedcamid=id;
  mj.mjv_updateCamera(model,data,camera,scene);
  const pair=scene.camera,a=pair.get(0);
  const {frustum_width:w,frustum_center:x,frustum_bottom:b,frustum_top:t,
    frustum_near:near,frustum_far:far}=a;
  a.delete();pair.delete();scene.delete();camera.delete();
  if(!(w>0&&t>b&&near>0&&far>near))throw Error('Invalid intrinsics');
  return {id,fx:near/w,fy:2*near/(t-b),cx:x/w,cy:(t+b)/(t-b),near,far};
}

export function camera(sim){
  const {data:d,visual}=sim,projection=intrinsics(sim);
  const W=1280,H=960;
  const canvas=new OffscreenCanvas(W,H);
  const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:false,stencil:false});
  if(!gl)throw Error('WebGL 2 required for the top camera');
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
  const u=Object.fromEntries(['origin','scale','eye','object','camera','lens','tint','casting','shift','depth'].map(k=>[k,gl.getUniformLocation(pg,k)]));
  const {id,fx,fy,cx,cy,near,far}=projection;
  const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  gl.uniform4f(u.lens,fx,fy,(far+near)/(far-near),2*near*far/(far-near));
  gl.uniform2f(u.shift,cx,cy);
  function target(msaa){
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function attach(slot,type){
      const buffer=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
      if(msaa&&samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,type,W,H);
      else gl.renderbufferStorage(gl.RENDERBUFFER,type,W,H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
    }
    attach(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(msaa)attach(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Top camera framebuffer');
    return fb;
  }
  const multisample=target(true),single=target(false);
  const shadow=gl.createFramebuffer(),depth=gl.createTexture(),pixelsPerSide=2048;
  gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,pixelsPerSide,pixelsPerSide);
  for(const slot of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,slot,gl.NEAREST);
  for(const slot of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,slot,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.GEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('YAM shadow map');
  gl.uniform1i(u.depth,0);
  gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);
  function geometry({v,f,norm=v}){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,norm,gl.STATIC_DRAW);
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    return {vao,count:f.length};
  }
  const cube=geometry(tiledBox(4)),round=geometry(cylinder(28,16));
  const meshes=Object.fromEntries(Object.entries(visual.meshes).map(([key,mesh])=>[key,geometry({...mesh,norm:sim.normals[key]})]));
  const ball=geometry(sphere(28,16));
  const shapes=visual.shapes.map(({i,color,size,type,mesh})=>{
    const geo=type===7?meshes[mesh]:type===5?round:type===6?cube:
      type===4?ball:null;
    if(!geo)throw Error('Unsupported camera geometry '+type);
    const scale=type===7?[1,1,1]:type===5?[size[0],size[0],size[1]]:
      size;
    return {i,color,scale,geo};
  });
  const pixels=new Uint8Array(W*H*4),rgb=new Uint8Array(W*H*3);
  const rot=new Float32Array(9);
  function draw(){
    const pos=d.geom_xpos,rotations=d.geom_xmat;
    for(const {i,color,scale,geo} of shapes){
      const j=3*i,x=pos[j],y=pos[j+1],z=pos[j+2];
      gl.uniform3f(u.origin,x,y,z);gl.uniform3fv(u.scale,scale);
      gl.uniform3f(u.tint,color[0],color[1],color[2]);
      rot.set(rotations.subarray(9*i,9*i+9));gl.uniformMatrix3fv(u.object,false,rot);
      gl.bindVertexArray(geo.vao);gl.drawElements(gl.TRIANGLES,geo.count,gl.UNSIGNED_INT,0);
    }
  }
  function observe(){
    if(gl.isContextLost())throw Error('RGB camera unavailable');
    const eye=d.cam_xpos.subarray(id*3,id*3+3),c=d.cam_xmat.subarray(id*9,id*9+9);
    gl.uniform3f(u.eye,eye[0],eye[1],eye[2]);
    rot.set(c);gl.uniformMatrix3fv(u.camera,false,rot);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);
    gl.viewport(1,1,pixelsPerSide-2,pixelsPerSide-2);
    gl.disable(gl.CULL_FACE);gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-16,-512);gl.depthFunc(gl.GEQUAL);gl.clearDepth(0);
    gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1i(u.casting,1);
    draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER,multisample);
    gl.viewport(0,0,W,H);gl.enable(gl.CULL_FACE);gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthFunc(gl.LEQUAL);gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D,depth);gl.uniform1i(u.casting,0);
    draw();
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,single);
    gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,single);
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Top camera readback');
    for(let y=0;y<H;y++){
      let b=3*y*W;
      for(let i=4*(H-y-1)*W,end=i+4*W;i<end;i+=4){
        rgb[b++]=pixels[i];rgb[b++]=pixels[i+1];rgb[b++]=pixels[i+2];
      }
    }
    return rgb;
  }
  return {observe,projection,samples,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
