import * as T from '../vendor/three.module.min.js';
import {add,pos} from './airframe.js';

// Bounded, reusable GPU buffers. Only completed iterations contribute vertices.
function stream(world,cap,color,opacity=1,size=0,front=false){
  const data=new Float32Array(3*cap),geo=new T.BufferGeometry();
  const attr=new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  const props={color,transparent:true,opacity,depthWrite:false,depthTest:!front};
  const obj=size?new T.Points(geo,new T.PointsMaterial({...props,size,sizeAttenuation:true})):
    new T.LineSegments(geo,new T.LineBasicMaterial(props));
  obj.frustumCulled=false;obj.renderOrder=front?8:2;world.add(obj);
  let i=0;
  function put(x,y,z){
    if(i<data.length){data[i++]=x;data[i++]=z;data[i++]=-y}
  }
  function point(a,k=0){put(a[k],a[k+1],a[k+2])}
  function run(a,start=0,end=a.length,step=3,stride=1){
    for(let j=start;j+step*stride+2<end;j+=step*stride){point(a,j);point(a,j+step*stride)}
  }
  return {put,point,run,end(){
    geo.setDrawRange(0,i/3);
    obj.visible=i>0;
    if(i){
      attr.clearUpdateRanges?.();attr.addUpdateRange?.(0,i);
      attr.needsUpdate=true;
    }
    i=0;
  }};
}

function mark(world,color,r){
  const a=new T.Group();world.add(a);
  const mat=new T.MeshBasicMaterial({color,transparent:true,depthTest:false,opacity:.94});
  const ball=add(a,new T.OctahedronGeometry(.045),mat);
  ball.renderOrder=10;
  for(const tilt of [0,Math.PI/2]){
    const ring=add(a,new T.TorusGeometry(r,.008,5,24),mat);
    ring.rotation.x=tilt;ring.renderOrder=9;
  }
  return a;
}
export function overlays(world){
  const root=new T.Group();world.add(root);
  const leg=stream(root,48010,0x07505f,.96),escape=stream(root,5000,0xe97f13,.86);
  const fan=stream(root,12000,0x0b777f,.21),best=stream(root,120,0xff6f27,1,0,true);
  const points=stream(root,64,0xffb325,1,.079,true),active=stream(root,120,0xfff6cb,1,0,true);
  const route=stream(root,12000,0x00acb7,.92,0,true);
  const rays=stream(root,360,0x1cffe0,.21),scan=stream(root,15000,0x18fcde,.89,.046);
  const centers=stream(root,8192,0x972623,.91,0,true);
  const gaze=stream(root,1000,0xffc84e,.5),cover=stream(root,140000,0x01b8a3,.52,.24);
  const highlight=mark(root,0xff7d20,.18),anchor=mark(root,0x00cfb7,.135);
  function draw(c,enabled){
    const {v,count,leader,pose:p,sensor,tracks,trail}=c;
    highlight.visible=anchor.visible=false;
    const future=c.estimate||c.aim?.value;
    if(enabled&&future){
      anchor.visible=true;anchor.position.copy(pos(future));
    }
    if(enabled){
      leg.run(trail,0,trail.length,6);
      if(c.tracking)escape.run(trail,3,trail.length,6);
      if(trail.length&&!c.complete){
        leg.point(trail,trail.length-6);leg.point(p);
      }
      if(c.route.length)route.run(c.route);
      if(c.rays.length)route.run(c.rays);
      for(let i=0;i<c.sight.length;i+=3)gaze.point(c.sight,i);
      if(c.next){highlight.visible=true;highlight.position.copy(pos(c.next))}
      if(c.tracking){
        gaze.point(p);gaze.point(c.target);
      }
      const pt=v.paths;
      for(let j=0;j<count;j++){
        const from=j?v.cost[5*j-4]*3:0,to=v.cost[5*j+1]*3;
        const line=j===leader?best:j+1===count&&c.e.key==='score'?active:fan;
        line.point(v.before);line.point(pt,from);line.run(pt,from,to);
        if(j===leader){
          highlight.visible=true;highlight.position.copy(pos(pt,to-3));
          for(let k=from;k<to;k+=3)points.point(pt,k);
        }
      }
      if(c.explore){
        for(let i=0;i<c.map.length;i+=3)if(!c.map[i+2])cover.put(c.map[i],c.map[i+1],.02);
      }
      if(sensor?.raw.length&&(c.tracking||c.explore||c.cfg.policy%2===0)){
        const {state:f,raw,scan:hit}=sensor;
        let issued=0;
        const each=Math.max(1,Math.ceil(raw.length/140));
        for(let j=0;j<raw.length;j+=3){
          if(c.explore&&!hit[j/3])continue;
          scan.point(raw,j);
          if(issued++%each===0){rays.point(f);rays.point(raw,j)}
        }
      }
      for(let k=0;k<tracks.length;k+=6){
        const [x,y,z,u,v]=tracks.subarray(k,k+5);
        centers.put(x,y,z);centers.put(x+u*.4,y+v*.4,z);
        if(k>=24*6)continue;
        for(let j=0;j<24;j++)for(const q of [j,j+1])
          centers.put(x+.43*Math.cos(q*Math.PI/12),y+.43*Math.sin(q*Math.PI/12),z);
      }
    }
    for(const line of [leg,escape,fan,best,points,active,route,rays,scan,centers,gaze,cover])line.end();
  }
  return {draw};
}
