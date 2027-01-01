// WebGL2 implementation of the lid scene's directional lights, depth map and
// two transparent passes. Only real mjvScene cameras are used by the policy.
const vertex=`#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec2 uv;
uniform mat3 R, V, sun;
uniform vec3 eye, T, scale, normalScale, origin, shine;
uniform vec3 L[3], ambient[3], diffuse[3], specular[3];
uniform vec4 lens, rgba;
uniform vec2 depth, tile;
uniform vec3 shadow;
uniform int shadowSlot;
out vec2 coord;
out vec3 regular, window, lookup;
void main(){
  vec3 pos=R*(p*scale)+T;
  vec3 q=V*(pos-eye);
  gl_Position=vec4(q.xy*lens.xy+q.z*lens.zw,q.z*depth.x+depth.y,-q.z);
  vec3 N=normalize(R*(n*normalScale));
  vec3 E=normalize(eye-pos);
  vec3 base=shine.x*rgba.rgb;
  vec3 add=vec3(0.);
  for(int i=0;i<3;i++){
    float d=dot(N,L[i]);
    vec3 a=ambient[i]*rgba.rgb;
    if(d>0.)a+=d*diffuse[i]*rgba.rgb+specular[i]*shine.y*pow(max(0.,dot(N,normalize(E+L[i]))),shine.z);
    if(i==shadowSlot)add+=a;else base+=a;
  }
  coord=tile.x==0.?uv:p.xy*tile-.5;
  regular=clamp(base,0.,1.);
  window=clamp(add,0.,1.);
  vec3 proj=sun*(pos-origin);
  lookup=vec3(proj.xy*shadow.x,proj.z*shadow.y+shadow.z)*.5+.5;
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 coord;
in vec3 regular, window, lookup;
uniform sampler2D tex;
uniform highp sampler2DShadow map;
uniform vec4 rgba;
out vec4 result;
void main(){
  vec3 rgb=texture(tex,coord).rgb;
  float vis=texture(map,lookup);
  vec3 lit=regular*rgb;
  if(rgba.a>=.995){
    lit=(round(lit*255.)+vis*round(window*rgb*255.))/255.;
  }else lit=clamp(regular+window,0.,1.)*rgb;
  result=vec4(lit,rgba.a);
}`;
const depthVertex=`#version 300 es
layout(location=0) in vec3 p;
uniform mat3 R, sun;
uniform vec3 T, scale, origin, shadow;
void main(){
  vec3 proj=sun*(R*(p*scale)+T-origin);
  gl_Position=vec4(proj.xy*shadow.x,proj.z*shadow.y+shadow.z,1.);
}`;
const depthFragment=`#version 300 es
precision mediump float;
void main(){}`;
const trans=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
const unit=a=>{const k=Math.hypot(...a)||1;return a.map(x=>x/k)};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
function view(dir,up){
  const d=unit(dir),x=unit(cross(d,up)),y=unit(cross(x,d));
  return trans([...x,...y,...d.map(t=>-t)]);
}
function program(gl,vs,fs){
  const p=gl.createProgram();
  function add(type,raw){
    const s=gl.createShader(type);
    gl.shaderSource(s,raw); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p,s); gl.deleteShader(s);
  }
  add(gl.VERTEX_SHADER,vs);add(gl.FRAGMENT_SHADER,fs);
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(p,i);
    u[name.split('[')[0]]=gl.getUniformLocation(p,name);
  }
  return {p,u};
}
export function optics(){
  const canvas=new OffscreenCanvas(1280,720);
  const g=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!g)throw Error('WebGL2 · OffscreenCanvas');
  const main=program(g,vertex,fragment),shadowSloter=program(g,depthVertex,depthFragment);
  const shadow=g.createTexture(),fbo=g.createFramebuffer(),edge=4096;
  if(g.getParameter(g.MAX_TEXTURE_SIZE)<edge)throw Error('4096 px shadow buffer required');
  g.activeTexture(g.TEXTURE1);
  g.bindTexture(g.TEXTURE_2D,shadow);
  g.texStorage2D(g.TEXTURE_2D,1,g.DEPTH_COMPONENT24,edge,edge);
  for(const [k,v] of [[g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE],
    [g.TEXTURE_COMPARE_FUNC,g.LEQUAL],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],
    [g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST]])
    g.texParameteri(g.TEXTURE_2D,k,v);
  g.bindFramebuffer(g.FRAMEBUFFER,fbo);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,shadow,0);
  g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Shadow map incomplete');
  g.bindFramebuffer(g.FRAMEBUFFER,null);
  g.activeTexture(g.TEXTURE0);
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.pixelStorei(g.UNPACK_ALIGNMENT,1);
  g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
  function texture({w,h,data}){
    const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);
    g.texImage2D(g.TEXTURE_2D,0,g.RGB8,w,h,0,g.RGB,g.UNSIGNED_BYTE,data);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.generateMipmap(g.TEXTURE_2D);return t;
  }
  const white=texture({w:1,h:1,data:new Uint8Array([255,255,255])});
  const cache=new Map(),textures=[],opaque=[],clear=[];
  function reset(){
    for(const {vao,b} of cache.values()){g.deleteVertexArray(vao);g.deleteBuffer(b)}
    textures.forEach(t=>g.deleteTexture(t));
    textures.length=opaque.length=clear.length=0;cache.clear();
  }
  function setup({meshData,items,textures:maps}){
    reset();
    for(const [k,v] of Object.entries(meshData)){
      const vao=g.createVertexArray(),b=g.createBuffer();
      g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,v,g.STATIC_DRAW);
      for(let i=0;i<3;i++){
        g.enableVertexAttribArray(i);g.vertexAttribPointer(i,i===2?2:3,g.FLOAT,false,32,12*i);
      }
      cache.set(k,{vao,b,n:v.length/8});
    }
    textures.push(...maps.map(texture));
    for(const it of items)(it.color[3]<.995?clear:opaque).push({...it,...cache.get(it.key),offset:128+it.id*32});
  }
  function draw(a,w,h,proxy){
    if(g.isContextLost())throw Error('Lost WebGL context');
    if(a[1]!==3||a[2]!==1||a[3]!==0||a[7]!==edge)throw Error('Unexpected light setup');
    const lamps=[32,56,80];
    if(lamps.some(i=>a[i+17]!==1))throw Error('Unexpected light type');
    const shadowSlot=lamps.findIndex(i=>a[i+16]),row=lamps[shadowSlot];
    const eye=a.subarray(16,19),dir=a.subarray(row+3,row+6),up=cross(dir,[-1,0,0]);
    const sun=view(dir,Math.hypot(...up)>.1?up:cross(dir,[0,1,0]));
    const origin=a.subarray(row,row+3),near=a[29],far=a[30];
    const depth=[-(far+near)/(far-near),-2*near*far/(far-near)];
    const scale=[1/(a[4]*a[5]),-2/(far-near),depth[0]];
    const half=a[26]||.5*(w/h)*(a[28]-a[27]);
    const lens=[near/half,2*near/(a[28]-a[27]),a[25]/half,(a[28]+a[27])/(a[28]-a[27])];
    if(a[0]!==opaque.length+clear.length)throw Error('Geometry count changed');
    function select({p,u}){
      g.useProgram(p);g.uniformMatrix3fv(u.sun,false,sun);
      g.uniform3fv(u.origin,origin);g.uniform3fv(u.shadow,scale);
    }
    function send(item,u,light){
      const {offset:o}=item;
      g.uniformMatrix3fv(u.R,false,trans(a.subarray(o+14,o+23)));
      g.uniform3fv(u.T,a.subarray(o+11,o+14));
      g.uniform3fv(u.scale,item.scale);
      if(light){
        g.uniform3fv(u.normalScale,item.normalScale);
        g.uniform2fv(u.tile,item.tiling);
        g.uniform4fv(u.rgba,item.color);
        g.uniform3f(u.shine,item.emit,item.spec,item.shine);
        g.bindTexture(g.TEXTURE_2D,textures[item.tex]??white);
      }
      g.bindVertexArray(item.vao);
      g.drawArrays(g.TRIANGLES,0,item.n);
    }
    g.bindFramebuffer(g.FRAMEBUFFER,fbo);
    g.viewport(1,1,edge-2,edge-2);
    g.disable(g.CULL_FACE);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(16,512);
    g.clear(g.DEPTH_BUFFER_BIT);select(shadowSloter);
    for(const item of opaque)send(item,shadowSloter.u,false);
    for(const item of clear)send(item,shadowSloter.u,false);
    g.disable(g.POLYGON_OFFSET_FILL);
    g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,w,h);
    if(a[14])g.enable(g.CULL_FACE);
    g.clear(g.DEPTH_BUFFER_BIT|g.COLOR_BUFFER_BIT);
    select(main);
    const u=main.u;
    g.uniform1i(u.map,1);g.uniform1i(u.tex,0);g.uniform1i(u.shadowSlot,shadowSlot);
    g.uniform3fv(u.eye,eye);g.uniform4fv(u.lens,lens);g.uniform2fv(u.depth,depth);
    g.uniformMatrix3fv(u.V,false,view(a.subarray(19,22),a.subarray(22,25)));
    const block=pos=>lamps.flatMap(o=>Array.from(a.subarray(o+pos,o+pos+3)));
    g.uniform3fv(u.L,block(3).map(v=>-v));g.uniform3fv(u.ambient,block(6));
    g.uniform3fv(u.diffuse,block(9));g.uniform3fv(u.specular,block(12));
    for(const item of opaque)send(item,u,true);
    for(const item of clear){
      const o=item.offset;
      item.distance=Math.hypot(a[o+11]-eye[0],a[o+12]-eye[1],a[o+13]-eye[2])-item.bound;
    }
    clear.sort((a,b)=>a.distance-b.distance||a.id-b.id);
    g.depthMask(false);g.enable(g.BLEND);
    for(const item of clear)send(item,u,true);
    for(let i=clear.length-1;i>=0;i--)send(clear[i],u,true);
    g.depthMask(true);g.disable(g.BLEND);
    const raw=new Uint8Array(w*h*4);
    g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,raw);
    if(g.getError()!==g.NO_ERROR)throw Error('WebGL readback');
    const dst=proxy.getBuffer('u8');
    try{
      const rgb=dst.data;
      for(let j=0,i=0;j<h;j++){
        let s=(h-j-1)*w*4;
        for(let c=0;c<w;c++,s+=4){
          rgb[i++]=raw[s];rgb[i++]=raw[s+1];rgb[i++]=raw[s+2];
        }
      }
    }finally{dst.release()}
  }
  return {draw,setup,reset,samples:g.getParameter(g.SAMPLES)};
}
