// Live RGB sensor. The spectator's orbit never updates this camera.
// Uses the source mesh triangles, clipping planes, projection and lights.
// WebGL approximates MuJoCo OpenGL. Antialiasing, surface normals and
// spotlight attenuation may vary, and the paired task omits cast shadows.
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
uniform vec3 tint,ambient,head;
uniform float diffuse,worldDiffuse;
uniform int freecam;
in vec3 world;
out vec4 color;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float key=max(0.,dot(n,head))*diffuse;
  vec3 spot=normalize(vec3(0.,-.25,1.25)-world);
  float fill=freecam>0?.55*max(0.,n.z):
      (spot.z>.7071?worldDiffuse*pow(spot.z,10.)*max(0.,dot(n,spot)):0.);
  color=vec4(tint*(ambient+vec3(key+fill)),1.);
}`;

// Unit boxes and cylinders. All meshes use the original compiled triangles.
function box(){
  const v=[],f=[];
  for(let k=0;k<8;k++)v.push(k&1?1:-1,k&2?1:-1,k&4?1:-1);
  for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[1,3,7,5],[0,4,6,2],[0,1,5,4],[2,6,7,3]])
    f.push(a,b,c,a,c,d);
  return {v:new Float32Array(v),f:new Uint32Array(f)};
}
// MuJoCo subdivides each cuboid face into numquads² patches.
// Their projected edges matter when OpenCV calibrates from the desk.
function tiledBox(n){
  const v=[],f=[];
  for(let face=0;face<6;face++){
    const axis=Math.floor(face/2),s=face%2?-1:1;
    for(let j=0;j<=n;j++){
      for(let i=0;i<=n;i++){
        const p=[0,0,0],a=v.length/3,b=a+n+1;
        p[axis]=s;p[(axis+1)%3]=(2*i/n-1)*s;p[(axis+2)%3]=2*j/n-1;
        v.push(...p);
        if(i<n&&j<n)f.push(a,a+1,b+1,a,b+1,b);
      }
    }
  }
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

function sphere(slices,rings,half=0){
  const v=[],f=[];
  for(let row=0;row<=rings+(half?1:0);row++){
    const high=row>rings/2;
    const a=Math.PI*((row-(half&&high?1:0))/rings-.5);
    const r=Math.cos(a),z=Math.sin(a)+(high?half:-half);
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

export function camera({meta:m,data:d,visual},free=false){
  const W=free?1280:320,H=free?840:240;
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
  const u=Object.fromEntries(['origin','scale','eye','object','camera','lens','tint','head','ambient','diffuse','worldDiffuse','freecam'].map(k=>[k,gl.getUniformLocation(pg,k)]));
  const {near,far}=m,samples=free?0:Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  gl.uniform1i(u.freecam,free?1:0);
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
  const cube=geometry(free?tiledBox(4):box()),round=geometry(cylinder(m.width));
  const meshes=Object.fromEntries(Object.entries(visual.meshes).map(([key,mesh])=>[key,geometry(mesh)]));
  const ball=geometry(sphere(m.width,m.rings));
  const shapes=m.shapes.map(({i,color,size,type,mesh})=>{
    const geo=type===7?meshes[mesh]:type===5?round:type===6||type===0?cube:
      type===2||type===4?ball:type===3?geometry(sphere(m.width,m.rings,size[1]/size[0])):null;
    if(!geo)throw Error('Unsupported camera geometry '+type);
    const scale=type===7?[1,1,1]:type===5?[size[0],size[0],size[1]]:
      type===2||type===3?[size[0],size[0],size[0]]:
      type===0?[size[0]||1,size[1]||1,.000001]:size;
    return {i,color,scale,geo,r:geo.radius*Math.max(...scale)};
  });
  const pixels=new Uint8Array(W*H*4),rgb=new Uint8Array(W*H*3);
  const rot=new Float32Array(9);
  function observe(eye,c,fov,light){
    if(gl.isContextLost())throw Error('RGB camera unavailable');
    const pos=d.geom_xpos,rotations=d.geom_xmat;
    const zoom=1/Math.tan(fov*Math.PI/360),fx=H/W*zoom,dx=Math.hypot(1,fx),dy=Math.hypot(1,zoom);
    gl.uniform4f(u.lens,fx,zoom,(far+near)/(far-near),2*near*far/(far-near));
    // Gerald's looks plan scales both lights after initialization as float32.
    const gain=m.look?.m??1;
    const scale=x=>Math.fround(Math.fround(x)*Math.fround(gain));
    if(gain!==1)light=light.map(scale);
    gl.uniform1f(u.worldDiffuse,scale(.045));
    gl.uniform3f(u.ambient,light[0],light[1],light[2]);
    gl.uniform1f(u.diffuse,light[3]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,multisample);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(u.eye,eye[0],eye[1],eye[2]);
    gl.uniform3f(u.head,c[2],c[5],c[8]);
    rot.set(c);gl.uniformMatrix3fv(u.camera,false,rot);
    for(const {i,color,scale,geo,r} of shapes){
      const j=3*i,x=pos[j],y=pos[j+1],z=pos[j+2];
      const a=x-eye[0],b=y-eye[1],h=z-eye[2];
      const depth=-(a*c[2]+b*c[5]+h*c[8]);
      // Reject only bounding spheres entirely outside the camera frustum.
      if(depth+r<near||depth-r>far||Math.abs(a*c[0]+b*c[3]+h*c[6])*fx>depth+r*dx||
         Math.abs(a*c[1]+b*c[4]+h*c[7])*zoom>depth+r*dy)continue;
      gl.uniform3f(u.origin,x,y,z);gl.uniform3fv(u.scale,scale);
      gl.uniform3f(u.tint,color[0],color[1],color[2]);
      rot.set(rotations.subarray(9*i,9*i+9));gl.uniformMatrix3fv(u.object,false,rot);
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
  function fixed(i,light){
    return observe(d.cam_xpos.subarray(i*3,i*3+3),d.cam_xmat.subarray(i*9,i*9+9),m.fov[i],light);
  }
  return {observe,fixed,samples,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
