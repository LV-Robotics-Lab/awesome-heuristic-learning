// Foreloop Studio's reference panel lighting, two passes and three synchronized
// 320 × 240 views. Only API/version glue changes the pinned GLSL programs.
import {decode} from './world.js';

const W=320,H=240,side=1536,key=[.17,.53,1],N=110;
const unit=v=>v.map(x=>x/Math.hypot(...v));

function light(){
  const [a,b,c]=unit(key),[x,,z]=unit([c,0,-a]);
  return new Float32Array([x/.77,b*z/.77,-.9*a,0,0,(c*x-a*z)/.77,-.9*b,0,
    z/.77,-b*x/.77,-.9*c,0,0,0,0,1]);
}

function projection(x,r,angle){
  const near=.005,far=3,s=1/Math.tan(angle*Math.PI/360),z=-(far+near)/(far-near);
  const out=new Float32Array(16),offset=[0,0,0];
  for(let j=0;j<3;j++){
    const i=3*j;
    for(let k=0;k<3;k++)offset[k]-=r[i+k]*x[j];
    out[j*4]=r[i]*s*H/W;out[j*4+1]=r[i+1]*s;
    out[j*4+2]=z*r[i+2];out[j*4+3]=-r[i+2];
  }
  out[12]=offset[0]*s*H/W;out[13]=offset[1]*s;
  out[14]=z*offset[2]-2*near*far/(far-near);out[15]=-offset[2];
  return out;
}

function es(bytes){
  // GLES has fewer implicit scalar promotions and only guarantees 256 vertex
  // uniform vectors. A std140 block fits all 110 source matrices in 7040 B.
  return decode(bytes).replace('#version 430',
    '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;')
    .replace('uniform mat4 poses[110];','layout(std140) uniform Palette { mat4 poses[110]; };')
    .replace('pow(rough,4)','pow(rough,4.)').replace('(a2-1.),2)','(a2-1.),2.)')
    .replace('.13*k','.13*float(k)').replace('(k+.25)','(float(k)+.25)');
}

export function camera(sim,{geometry,remote}){
  const {m,d,mj,views}=sim,width=W*views.length;
  const gl=new OffscreenCanvas(width,H).getContext('webgl2',{alpha:false,antialias:false,stencil:false});
  if(!gl)throw Error('The letters camera needs WebGL 2');
  const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  if(!samples)throw Error('The letters camera needs multisampling');
  const poses=new Float32Array(N*16),p=new Float32Array(3*(m.ngeom+4)),r=new Float32Array(9*(m.ngeom+4));
  const gpu=gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER,gpu);
  gl.bufferData(gl.UNIFORM_BUFFER,poses.byteLength,gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER,0,gpu);
  const vertices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bufferData(gl.ARRAY_BUFFER,geometry.drawing,gl.STATIC_DRAW);
  function program(fragment){
    const pg=gl.createProgram();
    for(const [type,file] of [[gl.VERTEX_SHADER,'render.vert'],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,es(remote['simulation/shaders/'+file]));gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(file+' '+gl.getShaderInfoLog(shader));
      gl.attachShader(pg,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(pg);
    if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pg));
    const u={};
    for(const k of ['proj','lightspace','eye','key','white','params','worktop','wall',
      'leftTip','rightTip','simpleMode','paintSwap','groundMode','layers','shadow'])
      u[k]=gl.getUniformLocation(pg,k);
    gl.uniformBlockBinding(pg,gl.getUniformBlockIndex(pg,'Palette'),0);
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    for(const [key,n,i] of [['point',3,0],['normal',3,3],['index0',1,6],['matid',1,7],['base',3,8]]){
      const id=gl.getAttribLocation(pg,key);
      if(id<0)continue;
      gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,44,4*i);
    }
    return {u,activate(){gl.useProgram(pg);gl.bindVertexArray(vao)}};
  }
  const lamp=program('shadow.frag'),color=program('render.frag');
  lamp.activate();gl.uniformMatrix4fv(lamp.u.proj,false,light());
  color.activate();
  const u=color.u;
  gl.uniformMatrix4fv(u.lightspace,false,light());
  gl.uniform3fv(u.key,key);gl.uniform3f(u.white,1,1,1);gl.uniform4f(u.params,.839,2.2,.4,1);
  gl.uniform3f(u.worktop,.938,.930,.922);gl.uniform3f(u.wall,.606,.61,.59);
  gl.uniform1i(u.shadow,0);gl.uniform1i(u.layers,1);
  for(const k of ['simpleMode','paintSwap','groundMode'])gl.uniform1i(u[k],0);
  function framebuffer(){
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    return fb;
  }
  function validate(){
    const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Letters camera framebuffer '+status);
  }
  function target(n){
    const fb=framebuffer();
    function attach(slot,kind){
      const buf=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,buf);
      if(n)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,kind,width,H);
      else gl.renderbufferStorage(gl.RENDERBUFFER,kind,width,H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buf);
    }
    attach(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(n)attach(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    validate();return fb;
  }
  function texture(depth){
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texStorage2D(gl.TEXTURE_2D,depth?1:9,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,side,side);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,depth?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,depth?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,depth?0:8);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    return tex;
  }
  const high=target(samples),flat=target(0),shadow=framebuffer();
  const depth=texture(true),layers=texture(false);
  validate();
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  const bytes=new Uint8Array(width*H*4),rgb=new Uint8Array(width*H*3);
  const count=geometry.drawing.length/11;
  for(let i=0;i<N;i++)for(let j=0;j<4;j++)poses[i*16+5*j]=1;
  function draw(){
    if(gl.isContextLost())throw Error('Lost RGB camera context');
    // The official pipeline calls forward before observing. It matters to
    // warm starts and the wrist position used by the next intervention.
    mj.mj_forward(m,d);
    sim.positions(d,p,r);
    for(let i=0;i<m.ngeom+4;i++){
      const a=i*16;
      for(let j=0;j<3;j++){
        poses[a+12+j]=p[3*i+j];
        for(let k=0;k<3;k++)poses[a+4*j+k]=r[9*i+3*k+j];
      }
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER,gpu);gl.bufferSubData(gl.UNIFORM_BUFFER,0,poses);
    lamp.activate();gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);
    gl.viewport(0,0,side,side);
    gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,108,count-108);
    gl.bindFramebuffer(gl.FRAMEBUFFER,high);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,layers);gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,depth);
    color.activate();
    const sites=d.site_xpos;
    gl.uniform3f(u.leftTip,sites[0],sites[1],sites[2]);gl.uniform3f(u.rightTip,sites[3],sites[4],sites[5]);
    gl.clearColor(.62,.618,.602,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const [j,id] of views.entries()){
      const x=d.cam_xpos.subarray(id*3,id*3+3),a=d.cam_xmat.subarray(id*9,id*9+9);
      gl.uniform3f(u.eye,x[0],x[1],x[2]);gl.uniformMatrix4fv(u.proj,false,projection(x,a,m.cam_fovy[id]));
      gl.viewport(j*W,0,W,H);gl.drawArrays(gl.TRIANGLES,0,count);
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,flat);
    gl.blitFramebuffer(0,0,width,H,0,0,width,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,flat);
    gl.readPixels(0,0,width,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    const error=gl.getError();if(error)throw Error('Camera readback '+error);
    let k=0;
    for(let j=0;j<views.length;j++)for(let y=H-1;y>=0;y--){
      for(let i=4*(y*width+j*W),end=i+4*W;i<end;i+=4){
        rgb[k++]=bytes[i];rgb[k++]=bytes[i+1];rgb[k++]=bytes[i+2];
      }
    }
    return rgb;
  }
  return {draw,samples,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
