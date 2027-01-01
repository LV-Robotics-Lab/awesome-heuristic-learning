// A separate, fixed top camera for the policy. The orbit controls never touch it.
// Project the current MuJoCo geoms, the compiled tabletop textures and the arm.
// The original Python applies the layout-specific white balance and glare.
const width=1280,height=720;
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 axis;
uniform vec3 tint,offset,scale,eye;
uniform mat3 frame;
uniform vec4 material;
uniform vec2 energy;
uniform vec4 lamp;
out vec3 lit;
out vec2 uv;
void main(){
  vec3 p=offset+(point*scale)*frame;
  vec3 delta=p-eye;
  float a=1./tan(radians(22.5));
  float nearPlane=.0176963266, farPlane=88.48164;
  gl_Position=vec4(-a*delta.y*0.5625,a*delta.x,
    (-(farPlane+nearPlane)*delta.z-2.*farPlane*nearPlane)/(farPlane-nearPlane),-delta.z);
  uv=point.xy*material.zw*vec2(.5,-.5)-vec2(.5);
  vec3 view=normalize(-delta),n=normalize(axis*frame),key=vec3(0.,0.,1.);
  vec3 spot=normalize(lamp.xyz-p);
  float cone=spot.z>.70710678?pow(spot.z,10.):0.;
  float d=max(0.,dot(n,spot)),z=max(0.,n.z);
  float s0=z>0.?pow(max(0.,dot(n,normalize(key+view))),material.y):0.;
  float s1=d>0.?pow(max(0.,dot(n,normalize(spot+view))),material.y):0.;
  lit=clamp(tint*(.1+.4*z+cone*(energy.x+energy.y*d))+vec3(material.x*(.5*s0+cone*lamp.w*s1)),0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D mat;
in vec3 lit;
in vec2 uv;
out vec4 color;
void main(){color=vec4(lit*texture(mat,uv).rgb,1.);}`;

function block(n){
  const v=[],norm=[],faces=[];
  for(let side=0;side<6;side++){
    const k=side>>1,sign=side%2?-1:1;
    for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
      const d=[0,0,0],t=[0,0,0],a=v.length/3,b=a+n+1;
      d[k]=sign;t[k]=sign;
      d[(k+1)%3]=sign*(2*x/n-1);d[(k+2)%3]=2*y/n-1;
      v.push(...d);norm.push(...t);
      if(x<n&&y<n)faces.push(a,a+1,b+1,a,b+1,b);
    }
  }
  return {vertices:new Float32Array(v),normals:new Float32Array(norm),faces:new Uint32Array(faces)};
}
function normals(v,f){
  const out=new Float32Array(v.length);
  for(let i=0;i<f.length;i+=3){
    const a=3*f[i],b=3*f[i+1],c=3*f[i+2];
    const u=v[b]-v[a],w=v[b+1]-v[a+1],h=v[b+2]-v[a+2];
    const j=v[c]-v[a],k=v[c+1]-v[a+1],l=v[c+2]-v[a+2];
    let x=w*l-h*k,y=h*j-u*l,z=u*k-w*j;
    const inv=1/(Math.hypot(x,y,z)||1);x*=inv;y*=inv;z*=inv;
    for(let n=0;n<3;n++){
      const q=3*f[i+n];out[q]+=x;out[q+1]+=y;out[q+2]+=z;
    }
  }
  return out;
}
export function camera(scene,textures){
  const c=new OffscreenCanvas(width,height);
  const gl=c.getContext('webgl2',{alpha:false,depth:true,antialias:false,stencil:false});
  if(!gl)throw Error('SO-101 top camera requires WebGL 2');
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u=Object.fromEntries(['tint','offset','scale','eye','frame','material','energy','lamp','mat'].map(s=>[s,gl.getUniformLocation(program,s)]));
  const samples=Math.min(gl.getParameter(gl.MAX_SAMPLES),4);
  function target(layered){
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function attach(slot,type){
      const r=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,r);
      if(layered&&samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,type,width,height);
      else gl.renderbufferStorage(gl.RENDERBUFFER,type,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,r);
    }
    attach(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(layered)attach(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('SO-101 camera framebuffer');
    return fb;
  }
  const multi=target(true),single=target(false);
  gl.enable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.viewport(0,0,width,height);
  function bind({vertices:v,faces:f,normals:n}){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    [v,n||normals(v,f)].forEach((a,i)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(i);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    return {vao,count:f.length};
  }
  function texture({pixels,w,h}){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return t;
  }
  const white=texture({pixels:new Uint8Array([255,255,255]),w:1,h:1});
  const [foam,desk]=textures.map(texture),box=bind(block(scene.quads)),meshes=scene.meshes.map(bind);
  const pixels=new Uint8Array(width*height*4),rgb=new Uint8Array(width*height*3);
  const rot=new Float32Array(9);
  gl.uniform1i(u.mat,0);
  function render({geom_xpos:centers,geom_xmat:frames},cfg){
    gl.bindFramebuffer(gl.FRAMEBUFFER,multi);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(u.eye,cfg.camera);
    gl.uniform4fv(u.lamp,scene.pa?[.21,0,.82,.02]:[.2,0,.9,.06]);
    gl.uniform2f(u.energy,cfg.ambient,cfg.diffuse);
    for(const g of scene.parts){
      const j=g.id,p=j*3,i=j*9;
      const obj=g.mesh<0?box:meshes[g.mesh];
      gl.bindVertexArray(obj.vao);
      rot.set(frames.subarray(i,i+9));gl.uniformMatrix3fv(u.frame,false,rot);
      gl.uniform3f(u.offset,centers[p],centers[p+1],centers[p+2]);
      if(g.mesh<0)gl.uniform3fv(u.scale,g.size);
      else gl.uniform3f(u.scale,1,1,1);
      gl.uniform3f(u.tint,g.rgba[0],g.rgba[1],g.rgba[2]);
      if(scene.pa&&(g.name==='EPE'||g.name==='desk')){
        gl.uniform4f(u.material,.03,.05*128,1,1);
        gl.bindTexture(gl.TEXTURE_2D,g.name==='EPE'?foam:desk);
      }else if(g.name==='white_board'){
        gl.uniform4f(u.material,.04,.04*128,2,2);gl.bindTexture(gl.TEXTURE_2D,foam);
      }else if(g.name==='desk_floor'){
        gl.uniform4f(u.material,.25,.2*128,1,1);gl.bindTexture(gl.TEXTURE_2D,desk);
      }else{
        gl.uniform4f(u.material,.5,64,1,1);gl.bindTexture(gl.TEXTURE_2D,white);
      }
      gl.drawElements(gl.TRIANGLES,obj.count,gl.UNSIGNED_INT,0);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,multi);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,single);
    gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,single);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('SO-101 camera readback failed');
    for(let y=0,b=0;y<height;y++){
      const a=(height-y-1)*width*4;
      for(let i=a;i<a+width*4;i+=4){rgb[b++]=pixels[i];rgb[b++]=pixels[i+1];rgb[b++]=pixels[i+2]}
    }
    return rgb;
  }
  return {render,samples,dispose:()=>gl.getExtension('WEBGL_lose_context')?.loseContext()};
}
