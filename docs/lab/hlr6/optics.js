// The six downward-facing 384² views from camera.py. Both the hidden
// predictor and the evaluation world use this renderer with their own data.
// No Three.js meshes, decals, shadows, targets or viewer transforms enter it.
// Vertex lighting and primitive tessellation follow MuJoCo 4.2 classic.
// Color interpolation, multisampling and rasterization depend on WebGL 2.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform vec3 origin,scale,eye,tint;
uniform mat3 object;
uniform vec3 lens,ambient,diffuse,specular;
out vec3 shade;
void main(){
  vec3 world=origin+(position*scale)*object;
  vec3 q=world-eye;
  gl_Position=vec4(q.xy*lens.x,lens.z+q.z*lens.y,-q.z);
  vec3 n=normalize((normal/scale)*object);
  shade=tint*(ambient+diffuse*max(n.z,0.));
  if(n.z>0.){
    vec3 halfVector=normalize(vec3(0.,0.,1.)-normalize(q));
    shade+=.5*specular*pow(max(0.,dot(n,halfVector)),64.);
  }
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 shade;
out vec4 color;
void main(){color=vec4(shade,1.);}`;

const f32=Math.fround;
function geometry(){
  const v=[],norm=[],f=[];
  function surface(columns,rows,point){
    const start=v.length/3;
    for(let y=0;y<=rows;y++){
      for(let x=0;x<=columns;x++){
        const [p,n]=point(x/columns,y/rows);
        v.push(...p);
        norm.push(...n);
        if(x<columns&&y<rows){
          const i=start+x+y*(columns+1),j=i+columns+1;
          // Desktop GL_QUADS on the comparison machine splits the quad
          // across vertices 1 and 3. Lighting is per vertex.
          f.push(i,i+1,j,i+1,j+1,j);
        }
      }
    }
  }
  return {surface,arrays:()=>[new Float32Array(v),new Float32Array(norm),new Uint16Array(f)]};
}
function boxes(n){
  const g=geometry();
  for(let axis=0;axis<3;axis++){
    for(const sign of [-1,1]){
      g.surface(n,n,(x,y)=>{
        const p=[0,0,0],normal=[0,0,0];
        normal[axis]=p[axis]=sign;
        p[(axis+1)%3]=2*x-1;
        p[(axis+2)%3]=sign*(2*y-1);
        return [p,normal];
      });
    }
  }
  return g.arrays();
}
function curved(type,slices,stacks,half=0){
  const g=geometry();
  const radial=t=>[Math.cos(f32(2*Math.PI*t)),Math.sin(f32(2*Math.PI*t))];
  if(type===3||type===5){
    g.surface(slices,stacks,(a,r)=>{
      const [x,y]=radial(a);
      return [[x,y,(2*r-1)*(type===3?half:1)],[x,y,0]];
    });
  }
  for(const sign of [-1,1]){
    if(type===5){
      g.surface(slices,stacks/2,(a,r)=>{
        const [x,y]=radial(a),d=sign<0?r:1-r;
        return [[x*d,y*d,sign],[0,0,sign]];
      });
    }else{
      g.surface(slices,stacks/2,(a,r)=>{
        const [x,y]=radial(a);
        const angle=f32((sign<0?r-1:r)*Math.PI/2),s=Math.cos(angle),z=Math.sin(angle);
        return [[x*s,y*s,z+sign*half],[x*s,y*s,z]];
      });
    }
  }
  return g.arrays();
}
const W=384,H=384;
export function optics(){
  const canvas=new OffscreenCanvas(W,H);
  const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:false,stencil:false});
  if(!gl)throw Error('R6 · WebGL 2 required');
  const pg=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(pg,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(pg);
  if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const u=Object.fromEntries(['origin','scale','eye','object','lens','tint','ambient','diffuse','specular']
    .map(k=>[k,gl.getUniformLocation(pg,k)]));
  const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  function framebuffer(antialias){
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    function add(slot,format){
      const b=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,b);
      if(antialias&&samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,W,H);
      else gl.renderbufferStorage(gl.RENDERBUFFER,format,W,H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,b);
    }
    add(gl.COLOR_ATTACHMENT0,gl.RGBA8);
    if(antialias)add(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('RGB target');
    return fb;
  }
  const primary=framebuffer(true),resolved=framebuffer(false);
  gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.disable(gl.DITHER);
  gl.depthFunc(gl.GEQUAL);gl.clearDepth(0);
  const assets=new Map();
  function primitive(type,half){
    const key=type+':'+half;
    if(assets.has(key))return assets.get(key);
    const [v,n,f]=type===6?boxes(4):curved(type,28,16,half);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    for(const [i,arr] of [v,n].entries()){
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(i);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,f,gl.STATIC_DRAW);
    const result={vao,n:f.length};
    assets.set(key,result);
    return result;
  }
  const rgba=new Uint8Array(W*H*4),mat=new Float32Array(9);
  function prepare(m){
    const q=m.vis.quality,g=m.vis.global,head=m.vis.headlight;
    if(m.nlight||q.numslices!==28||q.numstacks!==16||q.numquads!==4||q.offsamples!==4||
       g.fovy!==45)throw Error('Unexpected optics');
    const near=f32(m.vis.map.znear*m.stat.extent),far=f32(m.vis.map.zfar*m.stat.extent);
    const fx=near/f32(near*Math.tan(Math.PI/8));
    const shapes=[],size=m.geom_size,color=m.geom_rgba;
    for(let i=0;i<m.ngeom;i++){
      const type=m.geom_type[i],s=Array.from(size.subarray(3*i,3*i+3));
      if(![2,3,4,5,6].includes(type)||m.geom_matid[i]!==-1||color[4*i+3]!==1)
        throw Error('Unexpected sensor geometry '+i);
      const scale=type<=3?[s[0],s[0],s[0]]:type===5?[s[0],s[0],s[1]]:s;
      shapes.push({...primitive(type,type===3?s[1]/s[0]:0),i,scale,color:color.slice(4*i,4*i+3)});
    }
    const lighting=[head.ambient.slice(),head.diffuse.slice(),head.specular.slice()];
    function shoot(data,x,y,z){
      if(gl.isContextLost())throw Error('R6 · Camera context lost');
      const p=data.geom_xpos,r=data.geom_xmat;
      gl.bindFramebuffer(gl.FRAMEBUFFER,primary);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(u.ambient,lighting[0]);gl.uniform3fv(u.diffuse,lighting[1]);gl.uniform3fv(u.specular,lighting[2]);
      gl.uniform3f(u.eye,x,y,z);
      gl.uniform3f(u.lens,fx,(far+near)/(far-near),2*near*far/(far-near));
      for(const {i,scale,color,vao,n} of shapes){
        gl.uniform3fv(u.scale,scale);
        gl.uniform3fv(u.tint,color);
        gl.uniform3f(u.origin,p[3*i],p[3*i+1],p[3*i+2]);
        mat.set(r.subarray(9*i,9*i+9));
        gl.uniformMatrix3fv(u.object,false,mat);
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_SHORT,0);
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolved);
      gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,resolved);
      gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Camera readback');
      const rgb=new Uint8Array(W*H*3);
      for(let row=0;row<H;row++){
        let i=3*W*row;
        for(let a=(H-1-row)*4*W,b=a+4*W;a<b;a+=4){
          rgb[i++]=rgba[a];rgb[i++]=rgba[a+1];rgb[i++]=rgba[a+2];
        }
      }
      return rgb;
    }
    return shoot;
  }
  return {prepare,samples,dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
