// Render the two live inputs. Reconstruct the fixed-function, per-vertex
// lighting and 2D texture mapping used by MuJoCo 3.3.1, in WebGL2.
// Rasterization, interpolated normals and mipmap selection can differ.
const vs='#version 300 es\n'+String.raw`
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform mat3 R, view;
uniform vec3 T, eye, rgb, lens;
uniform float shiny, spec;
uniform vec3 ambient, key, shine;
uniform vec3 lamps[2], axes[2], diffuse[2], reflectance[2];
uniform float cutoff[2], exponent[2];
out vec2 st;
out vec3 color;
vec3 illuminate(vec3 N,vec3 V,vec3 L,vec3 D,vec3 S){
  float a=dot(N,L);
  if(a<=0.)return vec3(0.);
  return D*rgb*a+spec*S*pow(max(0.,dot(N,normalize(V+L))),shiny);
}
void main(){
  vec3 p=R*vertex+T;
  vec3 q=view*(p-eye);
  gl_Position=vec4(q.xy*lens.x,q.z*lens.y+lens.z,-q.z);
  vec3 N=normalize(R*normal);
  vec3 V=normalize(eye-p);
  vec3 sun=transpose(view)[2];
  vec3 light=ambient*rgb+illuminate(N,V,sun,key,shine);
  for(int i=0;i<2;++i){
    vec3 L=normalize(lamps[i]-p);
    float a=dot(-L,axes[i]);
    if(a>=cutoff[i])light+=pow(a,exponent[i])*illuminate(N,V,L,diffuse[i],reflectance[i]);
  }
  color=clamp(light,0.,1.);
  st=uv;
}
`;
const fs='#version 300 es\n'+String.raw`
precision highp float;
in vec2 st;
in vec3 color;
uniform sampler2D tex;
out vec4 outColor;
void main(){outColor=vec4(color*texture(tex,st).rgb,1.);}
`;

const unit=x=>{const d=Math.hypot(...x)||1;return x.map(v=>v/d)};
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const turn=([w,x,y,z])=>[
  1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
  2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
  2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
const transpose=r=>[r[0],r[3],r[6],r[1],r[4],r[7],r[2],r[5],r[8]];
// All simulation matrices use row-major order. Only transpose on upload.
function pose({p,r},g){
  const n=g.body*9,b=g.body*3,q=g.orig||turn(g.quat),T=[],R=[];
  for(let i=0;i<3;i++){
    const a=r[n+i*3],c=r[n+i*3+1],d=r[n+i*3+2];
    T.push(p[b+i]+a*g.xyz[0]+c*g.xyz[1]+d*g.xyz[2]);
    for(let j=0;j<3;j++)R.push(a*q[j]+c*q[j+3]+d*q[j+6]);
  }
  return {T,R};
}

function mesh(b,scale){
  const [n,nr,nu,nf]=new Int32Array(b.buffer,b.byteOffset,4);
  if(n!==nr||n!==nu||!n||b.byteLength!==16+32*n+12*nf)throw Error('LIBERO MSH');
  const v=new Float32Array(b.buffer,b.byteOffset+16,n*3).slice();
  const r=new Float32Array(b.buffer,b.byteOffset+16+n*12,n*3);
  const uv=new Float32Array(b.buffer,b.byteOffset+16+n*24,n*2);
  const f=new Uint32Array(b.buffer,b.byteOffset+16+n*32,nf*3);
  for(let i=0;i<v.length;i++)v[i]*=scale[i%3];
  return {v,r,uv,f};
}

function panel(g){
  // Finite plane spacing is twice size.z. Boxes in this cell are room walls.
  const floor=g.type===0,n=floor?Math.round(g.size[0]/g.size[2]):4;
  const [a,b,c]=g.size, [u,w]=g.repeat;
  const v=[],r=[],uv=[],f=[];
  const sides=floor? [0]:[-1,1];
  for(const side of sides){
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
      const k=v.length/3,x=-a+i*(2*a/n),y=-b+j*(2*b/n);
      v.push(x,y,side*c);r.push(0,0,side||1);
      uv.push(.5*x*u-.5,-.5*y*w-.5);
      if(i&&j){
        const e=k-1,d=k-n-2,h=k-n-1;
        if(side<0)f.push(d,k,e,d,h,k);
        else f.push(d,e,k,d,k,h);
      }
    }
  }
  return {v:new Float32Array(v),r:new Float32Array(r),uv:new Float32Array(uv),f:new Uint32Array(f)};
}

function panda(header,bytes,normals){
  const a=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2);
  let h=0,m=0;
  const result={};
  for(const [key,{n,f:count,lo,step}] of Object.entries(header)){
    const v=new Float32Array(n*3),f=new Uint32Array(count*3);
    for(let j=0;j<3;j++){
      let x=0;
      for(let i=0;i<n;i++){x=(x+a[h++])&65535;v[i*3+j]=lo[j]+x*step[j]}
    }
    let x=0;
    for(let i=0;i<f.length;i++){x=(x+a[h++])&65535;f[i]=x}
    if(!key.startsWith('robot0_')&&!key.startsWith('gripper0_'))continue;
    const r=new Float32Array(f.length*3),verts=new Float32Array(r.length);
    for(let i=0;i<f.length;i++){
      const j=f[i]*3;
      for(let a=0;a<3;a++){
        r[i*3+a]=(normals[m++]<<24>>24)/127;
        verts[i*3+a]=v[j+a];
      }
      f[i]=i;
    }
    result[key]={v:verts,r,f,uv:null};
  }
  if(m!==normals.length)throw Error('Panda corner normals');
  if(h!==a.length)throw Error('Panda visual archive');
  return result;
}

export async function optics(visual,files,arm,{canvas=new OffscreenCanvas(256,256)}={}){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,desynchronized:false,
    powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!gl)throw Error('WebGL 2 and OffscreenCanvas are required for live RGB');
  function shader(type,code){
    const obj=gl.createShader(type);
    gl.shaderSource(obj,code);gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const unis={};
  const loc=k=>unis[k]??(unis[k]=gl.getUniformLocation(program,k));
  const scalar=(k,s)=>gl.uniform1f(loc(k),s);
  const vec=(k,v)=>gl.uniform3fv(loc(k),v);
  const mat=(k,m)=>gl.uniformMatrix3fv(loc(k),false,m);
  const {head,lights}=visual;
  vec('ambient',head.ambient);vec('key',head.diffuse);vec('shine',head.specular);
  for(const [k,p] of [['lamps','pos'],['axes','dir'],['diffuse','diffuse'],['reflectance','specular']])
    vec(k,lights.flatMap(x=>x[p]));
  gl.uniform1fv(loc('cutoff'),lights.map(x=>Math.cos(x.cutoff*Math.PI/180)));
  gl.uniform1fv(loc('exponent'),lights.map(x=>x.exponent));
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.disable(gl.DITHER);
  gl.clearColor(0,0,0,1);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  const textures=new Map();
  async function texture(key){
    if(textures.has(key))return textures.get(key);
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    if(key){
      const bitmap=await createImageBitmap(new Blob([files[key]],{type:'image/png'}),
        {colorSpaceConversion:'none',premultiplyAlpha:'none'});
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,bitmap);
      bitmap.close();
    }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if(gl.getError())throw Error('Cannot upload texture '+key);
    textures.set(key,t);
    return t;
  }
  const bodies=panda(...arm),list=[];
  function vertex(data,slot,size){
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(slot);
  }
  for(const original of visual.shapes){
    const {v,r,uv,f}=original.arm?bodies[original.arm]:
        original.mesh?mesh(files[original.mesh],original.scale):panel(original);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    vertex(v,0,3);vertex(r,1,3);if(uv)vertex(uv,2,2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    const tex=await texture(original.texture);
    list.push({...original,orig:turn(original.quat),tex,vao,count:f.length});
  }
  const rgba=new Uint8Array(256*256*4);
  function capture(position,index=0,orbit){
    if(gl.isContextLost())throw Error('LIBERO WebGL context lost');
    let camera=visual.cameras[index],{R,T}=pose(position,camera),fov=camera.fov;
    if(orbit){
      // Inspection only. This eye can never be selected by the policy.
      const target=orbit.center;
      const {yaw:a,pitch:b,distance:d}=orbit;
      const z=[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
      const x=unit(cross([0,0,1],z)),y=cross(z,x);
      R=transpose([...x,...y,...z]);T=target.map((v,i)=>v+d*z[i]);fov=43;
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const n=visual.near,f=visual.far;
    vec('eye',T);mat('view',R);vec('lens',[1/Math.tan(fov*Math.PI/360),(f+n)/(n-f),2*f*n/(n-f)]);
    for(const g of list){
      const body=pose(position,g);
      mat('R',transpose(body.R));vec('T',body.T);
      vec('rgb',g.rgba.slice(0,3));
      scalar('shiny',128*g.gloss);scalar('spec',g.spec);
      gl.bindTexture(gl.TEXTURE_2D,g.tex);
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_INT,0);
    }
    gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    const rgb=new Uint8Array(256*256*3);
    for(let i=0,k=0;i<256;i++)for(let j=(255-i)*1024,stop=j+1024;j<stop;j+=4){
      rgb[k++]=rgba[j];rgb[k++]=rgba[j+1];rgb[k++]=rgba[j+2];
    }
    return rgb;
  }
  return {capture,samples:gl.getParameter(gl.SAMPLES)};
}
