// The policy receives only top-row-first 320 × 240 RGB. This camera is
// independent of the visitor's Three.js camera and includes both robots.
// Orthogonal lighting, material colors and projection follow the source XML.
// The WebGL renderer approximates fixed-function OpenGL and omits shadows.
const W=320,H=240;
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
uniform vec3 origin, scale, eye;
uniform mat3 object, camera;
uniform vec4 lens;
out vec3 world;
void main(){
  // JS arrays store matrices row-major.
  world=origin+(position*scale)*object;
  vec3 q=camera*(world-eye);
  gl_Position=vec4(q.xy*lens.xy,-q.z*lens.z-lens.w,-q.z);
}`;
const fragment=`#version 300 es
precision highp float;
uniform vec3 tint,eye,head;
in vec3 world;
out vec4 color;
vec3 light(vec3 n,vec3 v,vec3 l,vec3 diffuse,float spec){
  float d=max(0.,dot(n,l));
  float p=d>0.?pow(max(0.,dot(n,normalize(v+l))),64.):0.;
  return tint*diffuse*d+vec3(0.5*spec*p);
}
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 v=normalize(eye-world);
  vec3 c=tint*vec3(0.34,0.34,0.35);
  c+=light(n,v,head,vec3(0.287,0.283,0.275),0.14);
  c+=light(n,v,normalize(vec3(-0.12,-0.15,1.)),vec3(0.274,0.265,0.25),0.12);
  c+=light(n,v,normalize(vec3(0.32,-0.17,1.)),vec3(0.116,0.117,0.127),0.04);
  color=vec4(c,1.);
}`;

// Unit boxes and cylinders. All meshes use the original compiled triangles.
function box(){
  const v=[],f=[];
  for(let k=0;k<8;k++)v.push(k&1?1:-1,k&2?1:-1,k&4?1:-1);
  for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[1,3,7,5],[0,4,6,2],[0,1,5,4],[2,6,7,3]])
    f.push(a,b,c,a,c,d);
  return {v:new Float32Array(v),f:new Uint32Array(f)};
}
function cylinder(n){
  const v=[0,0,-1,0,0,1],f=[];
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,x=Math.cos(a),y=Math.sin(a);
    const lo=2+2*i,hi=2+2*((i+1)%n);
    v.push(x,y,-1,x,y,1);
    f.push(lo,hi,hi+1,lo,hi+1,lo+1,0,hi,lo,1,lo+1,hi+1);
  }
  return {v:new Float32Array(v),f:new Uint32Array(f)};
}

export function camera({model:m,data:d,visual}){
  const canvas=new OffscreenCanvas(W,H);
  const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:false,stencil:false});
  if(!gl)throw Error('WebGL 2 required for the head camera');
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
  const u=Object.fromEntries(['origin','scale','eye','object','camera','lens','tint','head'].map(k=>[k,gl.getUniformLocation(pg,k)]));
  const near=m.zNear,far=m.zFar,zoom=1/Math.tan(m.fovy*Math.PI/360);
  gl.uniform4f(u.lens,zoom*H/W,zoom,(far+near)/(far-near),2*near*far/(far-near));
  const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  function target(msaa){
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function attach(slot,type){
      const buffer=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
      if(msaa)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,type,W,H);
      else gl.renderbufferStorage(gl.RENDERBUFFER,type,W,H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
    }
    attach(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(msaa)attach(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Head camera framebuffer');
    return fb;
  }
  const multisample=target(true),single=target(false);
  gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);
  function geometry({v,f}){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    let radius=0;
    for(let j=0;j<v.length;j+=3)radius=Math.max(radius,v[j]**2+v[j+1]**2+v[j+2]**2);
    return {vao,count:f.length,radius:Math.sqrt(radius)};
  }
  const cube=geometry(box()),round=geometry(cylinder(m.slices));
  const meshes=Object.fromEntries(Object.entries(visual.meshes).map(([key,mesh])=>[key,geometry(mesh)]));
  const shapes=visual.shapes.map(({i,color,size,type,mesh})=>{
    const geo=type===7?meshes[mesh]:type===5?round:type===6?cube:null;
    if(!geo)throw Error('Unsupported camera geometry '+type);
    const scale=type===7?[1,1,1]:type===5?[size[0],size[0],size[1]]:size;
    return {i,color,scale,geo,r:geo.radius*Math.max(...scale)};
  });
  const pixels=new Uint8Array(W*H*4),rgb=new Uint8Array(W*H*3);
  const rot=new Float32Array(9);
  const fx=H/W*zoom,dx=Math.hypot(1,fx),dy=Math.hypot(1,zoom);
  function observe(){
    if(gl.isContextLost())throw Error('Head camera unavailable');
    const i=m.head;
    const eye=d.eye.subarray(3*i,3*i+3),c=d.axis.subarray(9*i,9*i+9);
    gl.bindFramebuffer(gl.FRAMEBUFFER,multisample);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(u.eye,eye[0],eye[1],eye[2]);
    gl.uniform3f(u.head,c[2],c[5],c[8]);
    rot.set(c);gl.uniformMatrix3fv(u.camera,false,rot);
    for(const {i,color,scale,geo,r} of shapes){
      const j=3*i,x=d.pos[j],y=d.pos[j+1],z=d.pos[j+2];
      const a=x-eye[0],b=y-eye[1],h=z-eye[2];
      const depth=-(a*c[2]+b*c[5]+h*c[8]);
      // Reject only bounding spheres entirely outside the camera frustum.
      if(depth+r<near||depth-r>far||Math.abs(a*c[0]+b*c[3]+h*c[6])*fx>depth+r*dx||
         Math.abs(a*c[1]+b*c[4]+h*c[7])*zoom>depth+r*dy)continue;
      gl.uniform3f(u.origin,x,y,z);gl.uniform3fv(u.scale,scale);
      gl.uniform3f(u.tint,color[0],color[1],color[2]);
      rot.set(d.rot.subarray(9*i,9*i+9));gl.uniformMatrix3fv(u.object,false,rot);
      gl.bindVertexArray(geo.vao);gl.drawElements(gl.TRIANGLES,geo.count,gl.UNSIGNED_INT,0);
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,single);
    gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,single);
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Head camera readback');
    for(let y=0;y<H;y++){
      let b=3*y*W;
      for(let i=4*(H-y-1)*W,end=i+4*W;i<end;i+=4){
        rgb[b++]=pixels[i];rgb[b++]=pixels[i+1];rgb[b++]=pixels[i+2];
      }
    }
    return rgb;
  }
  return {observe,samples,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
