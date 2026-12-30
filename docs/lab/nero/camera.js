// Depth port, in the simulation worker. The visible orbit camera has no
// influence on this camera. The fourth channel is private to the scorer.
const W=960,H=540;
function primitive(m,i,spec){
  const kind=m.geom_type[i],a=3*i,[x,y,z]=m.geom_size.subarray(a,a+3);
  if(kind===7){
    const ref=m.geom_dataid[i],v=m.mesh_vertadr[ref],f=m.mesh_faceadr[ref];
    return [m.mesh_vert.subarray(3*v,3*(v+m.mesh_vertnum[ref])),
      new Uint32Array(m.mesh_face.subarray(3*f,3*(f+m.mesh_facenum[ref])))];
  }
  const pts=[],idx=[];
  if(kind===6){
    for(let k=0;k<8;k++)pts.push(k&1?x:-x,k&2?y:-y,k&4?z:-z);
    for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])
      idx.push(a,b,c,a,c,d);
  }else if([2,3,4,5].includes(kind)){
    const n=spec.slices,st=spec.stacks,tau=2*Math.PI;
    const hoop=(rx,ry,h)=>{
      const base=pts.length/3;
      for(let j=0;j<n;j++){
        const a=tau*j/n;
        pts.push(rx*Math.cos(a),ry*Math.sin(a),h);
        if(base){
          const l=base+j,r=base+(j+1)%n;
          idx.push(l-n,r-n,l,l,r-n,r);
        }
      }
    };
    if(kind===5){
      hoop(0,0,-y);hoop(x,x,-y);hoop(x,x,y);hoop(0,0,y);
    }else{
      for(let j=0;j<=st;j++){
        const a=(j/st-.5)*Math.PI,r=Math.cos(a),h=Math.sin(a)*(kind===4?z:x);
        hoop(x*r,(kind===4?y:x)*r,h+(kind===3?(j<st/2?-y:y):0));
      }
    }
  }else throw Error('Unknown depth geometry '+kind);
  return [Float32Array.from(pts),Uint32Array.from(idx)];
}
const vertex=`#version 300 es
  layout(location=0) in vec3 p;
  uniform mat3 view, basis;
  uniform vec3 eye, origin;
  uniform vec4 lens;
  out highp float distance_z;
  void main(){
    vec3 v=view*(basis*p+(origin-eye));
    distance_z=-v.z;
    gl_Position=vec4(lens.xy*v.xy,lens.z*v.z+lens.w,-v.z);
  }`;
const fragment=`#version 300 es
  precision highp float;
  precision highp int;
  in float distance_z;
  uniform uint audit;
  out uvec4 result;
  void main(){
    uint z=uint(round(distance_z*1e6));
    result=uvec4(z&255u,(z>>8u)&255u,(z>>16u)&255u,audit);
  }`;

export function camera(m,d,spec){
  const canvas=new OffscreenCanvas(W,H),gl=canvas.getContext('webgl2',{antialias:false});
  if(!gl)throw Error('WebGL 2 is required to render wrist depth');
  const program=gl.createProgram();
  for(const [stage,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(stage);gl.shaderSource(shader,text);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u=key=>gl.getUniformLocation(program,key);
  const view=u('view'),eye=u('eye'),basis=u('basis'),origin=u('origin'),audit=u('audit');
  const {near:n,far:f,focal}=spec;
  gl.uniform4f(u('lens'),2*focal/W,2*focal/H,(f+n)/(f-n),2*n*f/(f-n));
  const framebuffer=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  for(const [fmt,where] of [[gl.RGBA8UI,gl.COLOR_ATTACHMENT0],[gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
    const buf=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,buf);
    gl.renderbufferStorage(gl.RENDERBUFFER,fmt,W,H);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,where,gl.RENDERBUFFER,buf);
  }
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Wrist depth buffer');
  const parts=[];
  function upload(pts,idx,i,label,flex){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,pts,flex?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
    parts.push({vao,buffer,count:idx.length,i,label,flex});
  }
  for(let i=0;i<m.ngeom;i++){
    if([2,3].includes(m.geom_group[i])||m.geom_rgba[4*i+3]===0)continue;
    const label=spec.objects.findIndex(o=>o.body===m.geom_bodyid[i])+1;
    upload(...primitive(m,i,spec),i,label);
  }
  for(const [index,obj] of spec.objects.entries())if(obj.flex!==undefined){
    const i=obj.flex,b=m.flex_elemdataadr[i],n=3*m.flex_elemnum[i];
    if(m.flex_dim[i]!==2)throw Error('Expected a sheet');
    upload(new Float32Array(3*obj.n),Uint32Array.from(m.flex_elem.subarray(b,b+n)),0,index+1,obj);
  }
  const bytes=new Uint8Array(W*H*4),depth=new Float32Array(W*H),labels=new Uint8Array(W*H);
  const id=new Float32Array([1,0,0,0,1,0,0,0,1]),rot=new Float32Array(9);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.GREATER);
  gl.enable(gl.CULL_FACE);
  const clear=new Uint32Array(4),z=new Float32Array(1);
  function render(pos,mat){
    if(gl.isContextLost())throw Error('Wrist camera unavailable');
    gl.clearBufferuiv(gl.COLOR,0,clear);gl.clearBufferfv(gl.DEPTH,0,z);
    gl.uniformMatrix3fv(view,false,mat);gl.uniform3fv(eye,pos);
    const p=d.geom_xpos,matrix=d.geom_xmat;
    for(const {vao,buffer,count,i,label,flex} of parts){
      gl.bindVertexArray(vao);
      gl.uniform1ui(audit,label);
      if(flex){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(d.flexvert_xpos.subarray(flex.begin*3,(flex.begin+flex.n)*3)));
        gl.uniformMatrix3fv(basis,false,id);gl.uniform3f(origin,0,0,0);gl.disable(gl.CULL_FACE);
      }else{
        for(let row=0;row<3;row++)for(let col=0;col<3;col++)rot[3*col+row]=matrix[9*i+3*row+col];
        gl.uniformMatrix3fv(basis,false,rot);gl.uniform3f(origin,p[3*i],p[3*i+1],p[3*i+2]);
      }
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
      if(flex)gl.enable(gl.CULL_FACE);
    }
    gl.readPixels(0,0,W,H,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,bytes);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Could not read wrist camera');
    for(let y=0;y<H;y++)for(let x=0,j=4*W*(H-1-y),k=W*y;x<W;x++,j+=4,k++){
      const value=bytes[j]+256*bytes[j+1]+65536*bytes[j+2];
      depth[k]=value?value/1e6:f;
      labels[k]=bytes[j+3];
    }
    return depth;
  }
  return {render,labels,destroy(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
