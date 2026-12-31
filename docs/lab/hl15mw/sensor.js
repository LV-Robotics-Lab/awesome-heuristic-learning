// Fixed-camera observations come from the active simulation. We render the
// scene MuJoCo builds, including its visible sites, rather than querying poses
// for the policy. The spectator's orbit camera is independent.
import {uploadMesh} from './normals.js';
import {verified} from '../upstream.js';
import {get} from './model.js';
import {invoke} from '../calls.js';

export async function rasterizer(signal,read=get){
  const bytes=await verified(await read('raster.wasm',signal),'bc1354a18465f39a55343a62bfab2c98397df5a2e70cb4901485ecf61e4ba923');
  const {instance:{exports:r}}=await WebAssembly.instantiate(bytes,{});
  r._initialize();
  return r;
}

const dim=384;
export class Camera {
  constructor(world,r,lens='classic'){
    this.lens=lens;
    const {mj,model:m}=world;
    this.world=world;
    this.r=r;
    this.scene=new mj.MjvScene(m,128);
    this.cam=new mj.MjvCamera();
    this.opt=new mj.MjvOption();
    this.hand=new mj.MjvPerturb();
    mj.mjv_defaultCamera(this.cam);
    mj.mjv_defaultOption(this.opt);
    mj.mjv_defaultPerturb(this.hand);
    this.cam.type=mj.mjtCamera.mjCAMERA_FIXED.value;
    this.vertices=new Float32Array(r.memory.buffer,r.buffer(0),6*104857);
    this.faces=new Uint32Array(r.memory.buffer,r.buffer(1),3*112000);
    this.view=new Float32Array(r.memory.buffer,r.buffer(2),40);
    this.tmp=new Float32Array(r.memory.buffer,r.buffer(3),19);
    this.raw=new Uint8Array(r.memory.buffer,r.buffer(5),dim*dim*3);
    if(m.tex_width[1]!==512||m.tex_nchannel[1]!==3)throw Error('Unexpected wood cube');
    new Uint8Array(r.memory.buffer,r.buffer(4),512*512*3)
      .set(m.tex_data.subarray(Number(m.tex_adr[1]),Number(m.tex_adr[1])+512*512*3));
    r.texture();
    const vis=m.vis,quality=vis.quality,map=vis.map,stat=m.stat;
    this.scale=(quality.shadowsize-2)/(2*stat.extent*map.shadowclip);
    this.n=quality.numslices; this.l=quality.numstacks;
    this.ranges=new Map();this.v=0;this.f=0;
  }
  point(x,y,z,a,b,c){
    this.vertices.set([x,y,z,a,b,c],6*this.v);
    return this.v++;
  }
  face(a,b,c){
    this.faces.set([a,b,c],3*this.f++);
  }
  quad(a,b,c,d){this.face(a,b,c);this.face(a,c,d)}
  box(size,plane){
    for(let d=0;d<3;d++)for(const sign of [1,-1]){
      if(plane&&(d!==2||sign<0))continue;
      const p=[0,0,0],u=(d+1)%3,v=(d+2)%3,N=[0,0,0];
      p[d]=plane?0:size[d]*sign;N[d]=sign;
      const j=this.v;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        p[u]=x*size[u];p[v]=y*size[v]*sign;
        this.point(...p,...N);
      }
      this.quad(j,j+1,j+2,j+3);
    }
  }
  cylinder([r,,h]){
    const {n}=this;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const x=Math.cos(a),y=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
      this.quad(this.point(x*r,y*r,-h,x,y,0),this.point(u*r,v*r,-h,u,v,0),
        this.point(u*r,v*r,h,u,v,0),this.point(x*r,y*r,h,x,y,0));
      for(const sign of [-1,1]){
        const p=this.point(0,0,sign*h,0,0,sign);
        const s=this.point(x*r,y*r,sign*h,0,0,sign);
        const t=this.point(u*r,v*r,sign*h,0,0,sign);
        this.face(p,sign>0?s:t,sign>0?t:s);
      }
    }
  }
  sphere(radius){
    const n=this.n,levels=this.l,start=this.v;
    for(let j=0;j<=levels;j++){
      const el=(j/levels-.5)*Math.PI;
      for(let i=0;i<n;i++){
        const az=i*Math.PI*2/n,x=Math.cos(az)*Math.cos(el),y=Math.sin(az)*Math.cos(el),z=Math.sin(el);
        this.point(radius*x,radius*y,radius*z,x,y,z);
        if(j){
          const a=start+(j-1)*n+i,b=start+(j-1)*n+(i+1)%n;
          this.quad(a,b,b+n,a+n);
        }
      }
    }
  }
  mesh(id){
    const from=3*this.f;
    const {triangles}=uploadMesh(this.world.model,id,
      (x,y,z,nx,ny,nz)=>this.point(x,y,z,nx,ny,nz),
      (corner,index)=>{this.faces[from+corner]=index},this.lens);
    this.f+=triangles;
  }
  range(g){
    const key=g.objtype+'_'+g.objid;
    if(this.ranges.has(key))return this.ranges.get(key);
    const v=this.v,f=this.f;
    switch(g.type){
      case 0:this.box(g.size,true);break;
      case 2:this.sphere(g.size[0]);break;
      case 5:this.cylinder(g.size);break;
      case 6:this.box(g.size,false);break;
      case 7:this.mesh(this.world.model.geom_dataid[g.objid]);break;
      default:throw Error('Unsupported sensor geometry '+g.type);
    }
    if(this.f*3>this.faces.length)throw Error('Mesh index limit');
    const part=[v,this.v,f,this.f];
    this.ranges.set(key,part);return part;
  }
  capture(camera=0){
    const {mj,model:m,data:d}=this.world,{r,scene:s}=this;
    if(!Number.isInteger(camera)||camera<0||camera>=m.ncam)throw Error('Invalid fixed camera '+camera);
    this.cam.fixedcamid=camera;
    invoke('mjv_updateScene',()=>mj.mjv_updateScene(m,d,this.opt,this.hand,this.cam,mj.mjtCatBit.mjCAT_ALL.value,s));
    const eyes=s.camera,lights=s.lights,geoms=s.geoms,a=eyes.get(0),b=eyes.get(1);
    try{
      const centre=a.pos.map((x,i)=>(x+b.pos[i])/2);
      this.view.set([...centre,...a.up,...a.forward,dim*a.frustum_near/(a.frustum_top-a.frustum_bottom),a.frustum_near,this.scale]);
      if(s.nlight!==4)throw Error('Unexpected sensor lighting');
      for(let i=0;i<s.nlight;i++){
        const l=lights.get(i);
        this.view.set([...l.dir,l.ambient[0],l.diffuse[0],l.specular[0],+l.castshadow],12+7*i);
        l.delete();
      }
      r.begin();
      const parts=[];
      for(let i=0;i<s.ngeom;i++){
        const g=geoms.get(i);
        try{
          const range=this.range(g),wood=g.texid===1?(g.type===6?1:2):0;
          this.tmp.set([...g.pos,...g.mat,...g.rgba.subarray(0,3),g.emission,g.specular,g.shininess*128,wood]);
          r.project(...range);parts.push([range[2],range[3],wood]);
        }finally{g.delete()}
      }
      return invoke('rasterize',()=>{
        for(const part of parts)r.render(...part);
        r.resolve();
        return this.raw.slice();
      });
    }finally{
      a.delete();b.delete();eyes.delete();lights.delete();geoms.delete();
    }
  }
  close(){this.scene.delete();this.cam.delete();this.opt.delete();this.hand.delete()}
}
